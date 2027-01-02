use super::*;
use base64::Engine;
use calamine::{open_workbook, Reader, Xlsx};
use image::{
    codecs::jpeg::{JpegDecoder, JpegEncoder},
    ImageDecoder, ImageEncoder, Rgb, RgbImage,
};
use std::io::Cursor;

fn collection() -> Result<Connection> {
    let db = crate::catalog::open(Path::new(":memory:"))?;
    db.execute_batch(
        "UPDATE photo_preferences SET show_hidden=1;
         INSERT INTO place(id,name,country,lat,lon) VALUES(1,'Test','DE',51.123456,7.654321);
         WITH RECURSIVE seq(id) AS (VALUES(1) UNION ALL SELECT id+1 FROM seq WHERE id<20)
         INSERT INTO specimen(id,code,sort_key,mineral,place_id,form,companions,kind,source,year,price,cents,currency,photo_ref,original)
         SELECT id,printf('A%02d',id),printf('%02d',id),'Quarz',1,'','','private-kind','private-source',
                '1984','private-price',123456,'DM',0,'private-original' FROM seq;
         INSERT INTO specimen_label(specimen_id,provenance) VALUES(1,'private-owner');
         INSERT INTO custom_field(name,kind,visible) VALUES('One','text',1),('Two','text',0);
         INSERT INTO custom_value VALUES(1,1,'private-one'),(1,2,'private-two');",
    )?;
    Ok(db)
}

#[test]
fn three_checked_or_twenty_matches_keep_excel_order_and_require_private_opt_in() -> Result<()> {
    let db = collection()?;
    let dir = tempfile::tempdir()?;
    for ids in [vec![19, 7, 1], (1..=20).rev().collect()] {
        let path = dir.path().join(format!("{}.xlsx", ids.len()));
        files::export(&db, &path, &ids)?;
        let mut book: Xlsx<_> = open_workbook(path)?;
        let sheet = book.worksheet_range("Mineralien")?;
        let data = rows(&db, &ids, &[], Language::De)?;
        let list = data.as_array().unwrap();
        assert_eq!(list.len(), ids.len());
        assert_eq!(sheet.height(), list.len() + 1);
        for (index, row) in list.iter().enumerate() {
            assert_eq!(row["code"], sheet[(index + 1, 0)].to_string());
            assert_eq!(row["customValues"], json!({}));
            assert_eq!(row["cents"], Value::Null);
            assert_eq!(row["year"], "");
            assert!(row.get("lat").is_none() && row.get("lon").is_none());
        }
        assert!(!data.to_string().contains("private-"));
    }
    let fields = ["custom:2", "value", "provenance"].map(String::from);
    let data = rows(&db, &[1], &fields, Language::De)?;
    assert_eq!(data[0]["customValues"], json!({"2":"private-two"}));
    assert_eq!(data[0]["provenance"], "private-owner");
    assert_eq!(data[0]["cents"], 123456);
    assert_eq!(data[0]["currency"], "DM");
    assert_eq!(data[0]["source"], "");
    assert!(rows(&db, &[1, 99], &[], Language::De).is_err());
    Ok(())
}

fn prepared(style: Style) -> Result<Export> {
    let db = collection()?;
    let originals = tempfile::tempdir()?;
    let path = originals.path().join("private-original.jpg");
    let hidden = originals.path().join("private-hidden.png");
    let missing = originals.path().join("private-missing.png");
    let mut original = Vec::new();
    let mut encoder = JpegEncoder::new(&mut original);
    encoder.set_exif_metadata(b"private-metadata".to_vec())?;
    encoder.encode_image(&RgbImage::from_pixel(800, 400, Rgb([0, 0, 255])))?;
    fs::write(&path, &original)?;
    RgbImage::from_pixel(50, 50, Rgb([255, 0, 0])).save(&hidden)?;
    db.execute(
        "INSERT INTO photo(specimen_id,path,hidden,favorite) VALUES(1,?,1,1),(1,?,0,0),(2,?,0,0)",
        params![hidden.to_str(), path.to_str(), missing.to_str()],
    )?;
    let mut job = Export::new(
        Options {
            title: "<script>alert(1) & 'Test'".into(),
            description: "Grüße\nfile:///private-folder/image.jpg".into(),
            facts: true,
            style,
            mode: photos::Mode::Visible,
            resolution: 320,
            quality: 80,
            count: 2,
        },
        Language::En,
    )?;
    job.append(
        &db,
        vec![
            Card {
                id: 2,
                title: "Calcite".into(),
                subtitle: "/Users/private-person/Pictures".into(),
                place: String::new(),
                details: vec![],
            },
            Card {
                id: 1,
                title: "Quartz\" onerror=\"bad".into(),
                subtitle: "A01".into(),
                place: "Mount <East> & Hill\nfile:///private-place".into(),
                details: vec![
                    (
                        "Formula".into(),
                        r"Nd₀.₃₃₃[(UO₂)(SiO₃OH)](H₂O)\\sim₂.₅".into(),
                    ),
                    (
                        "<b>".into(),
                        "Blue & <img onerror=bad>\nSecond line\nC:\\private-path\\my photo.jpg"
                            .into(),
                    ),
                    ("private-label".into(), r"\\private-share\image.png".into()),
                ],
            },
        ],
    )?;
    assert_eq!(fs::read(path)?, original);
    originals.close()?;
    Ok(job)
}

fn check_content(html: &str, style: &Style) {
    assert!(!html.contains("private-"));
    assert!(!html.contains("<script") && !html.contains("<img onerror"));
    assert!(html.contains("&lt;script&gt;") && html.contains("Grüße"));
    assert!(html.contains("Quartz&quot; onerror=&quot;bad"));
    assert!(html.contains("Mount &lt;East&gt; &amp; Hill"));
    assert_eq!(html.matches("class=\"place\"").count(), 1);
    assert!(html.contains("<h1>") && html.contains("<h2>"));
    assert_eq!(html.matches("<article>").count(), 2);
    assert!(html.contains("Locality") && html.contains("Wikidata"));
    let details = [
        ("Formula", r"Nd₀.₃₃₃[(UO₂)(SiO₃OH)](H₂O)\\sim₂.₅"),
        (
            "&lt;b&gt;",
            "Blue &amp; &lt;img onerror=bad&gt;\nSecond line",
        ),
    ];
    if matches!(style, Style::Plain) {
        assert!(!html.contains("<dl>"));
        assert_eq!(html.matches("<table").count(), 1);
        let (before, rest) = html.split_once("<table").unwrap();
        assert!(before.contains(r#"<p class="place">"#));
        let table = rest.split_once("</table>").unwrap().0;
        assert_eq!(table.matches("<tr").count(), details.len());
        assert_eq!(table.matches("<td").count(), details.len());
        for (row, (label, value)) in table.split("<tr").skip(1).zip(details) {
            let (key, cell) = row.split_once("</th>").unwrap();
            assert!(key.contains("<th ") && key.contains(r#"scope="row""#) && key.contains(label));
            assert!(cell.contains("<td") && cell.contains(&value.replace('\n', "<br>")));
        }
    } else {
        assert!(html.contains("<dl>") && !html.contains("<table"));
        for (label, value) in details {
            assert!(html.contains(&format!("<dt>{label}</dt><dd>{value}</dd>")));
        }
    }
    if matches!(style, Style::Fluent) {
        assert!(html.contains("Exhibition") && html.contains("Grid"));
    } else {
        for absent in [
            "<fieldset",
            "<button",
            "popover",
            "<svg",
            " style=",
            "stylesheet",
        ] {
            assert!(!html.contains(absent), "Unexpected {absent}");
        }
        if let Style::Custom(css) = style {
            assert_eq!(html.matches("<style").count(), 1);
            assert!(html.contains(&format!("<style>{css}</style>")));
        } else {
            assert!(!html.contains("<style"));
        }
    }
    let header = html.split_once("</header>").unwrap().0;
    assert!(header.contains("2 specimens"));
    assert!(!header.contains("data:image/"));
    assert!(html.find("Calcite").unwrap() < html.find("Quartz").unwrap());
}

#[test]
fn photo_controls_use_only_the_export_position_and_keep_each_source_once() -> Result<()> {
    let card = Card {
        id: 98765,
        title: "Fluorit".into(),
        subtitle: "A20".into(),
        place: String::new(),
        details: vec![],
    };
    let render = |style: &Style| -> Result<String> {
        let mut html = Vec::new();
        for (number, photos) in [(7, 2), (8, 0), (9, 1)] {
            gallery::card(
                &mut html,
                Language::De,
                &card,
                number,
                photos,
                style,
                |out, i| {
                    write!(out, "images/{number}-{i}.jpg")?;
                    Ok(None)
                },
            )?;
        }
        Ok(String::from_utf8(html)?)
    };
    let html = render(&Style::Fluent)?;
    assert!(!html.contains("98765") && !html.contains("photo-8"));
    assert!(html.contains("2 Fotos") && html.contains("Schließen"));
    for number in [7, 9] {
        assert!(html.contains(&format!("id=\"photo-{number}\"")));
        assert!(html.contains(&format!("popovertarget=\"photo-{number}\"")));
    }
    let plain = render(&Style::Plain)?;
    assert!(!plain.contains("<table"));
    assert_eq!(
        plain,
        render(&Style::Custom("img { max-width: 100% }".into()))?
    );
    assert!(!plain.contains("popover") && !plain.contains("hidden"));
    for output in [html, plain] {
        for image in ["7-0", "7-1", "9-0"] {
            assert_eq!(output.matches(&format!("images/{image}.jpg")).count(), 1);
        }
    }
    Ok(())
}

#[test]
fn both_variants_survive_relocation_without_cache_or_originals() -> Result<()> {
    check_relocation(Style::Fluent)
}

#[test]
fn plain_html_has_no_css_in_preview_or_moved_exports() -> Result<()> {
    check_relocation(Style::Plain)
}

#[test]
fn custom_html_includes_only_the_authored_css_in_preview_and_moved_exports() -> Result<()> {
    check_relocation(Style::Custom(
        "article > figure img { max-width: 100%; }\n.place { color: teal; }".into(),
    ))
}

fn check_relocation(style: Style) -> Result<()> {
    let job = prepared(style)?;
    let summary = job.summary()?;
    assert_eq!(summary["photos"], 1);
    assert_eq!(summary["missing"], 1);
    assert_eq!(summary["without"], 1);
    assert_eq!(summary["redacted"], true);
    let preview = job.preview(0, false)?;
    check_content(&preview, &job.options.style);
    if !matches!(job.options.style, Style::Fluent) {
        assert_eq!(job.preview(0, true)?, preview);
        assert!(preview.contains(r#" width="320""#));
    }

    let dir = tempfile::tempdir()?;
    for (name, embedded) in [("embedded", true), ("linked", false)] {
        let target = dir.path().join(name);
        fs::create_dir(&target)?;
        job.save(&target.join("index.html"), embedded)?;
    }
    let style = job.options.style;
    drop(job.cache);
    let relative_photo = regex::Regex::new(r"^images-[a-zA-Z0-9]+/000001\.jpg$")?;
    for name in ["embedded", "linked"] {
        let moved = dir.path().join(format!("Moved – {name}"));
        fs::rename(dir.path().join(name), &moved)?;
        let html = fs::read_to_string(moved.join("index.html"))?;
        check_content(&html, &style);
        assert!(!html.contains(r#" width="320""#));
        let mut sources = html.split("<img src=\"").skip(1);
        let src = sources.next().unwrap().split('"').next().unwrap();
        assert!(sources.next().is_none());
        let mut size = html.len() as u64;
        let bytes = if name == "embedded" {
            assert_eq!(fs::read_dir(&moved)?.count(), 1);
            BASE64_STANDARD.decode(src.strip_prefix(DATA_URL).unwrap())?
        } else {
            assert!(relative_photo.is_match(src));
            let path = moved.join(src);
            assert_eq!(fs::read_dir(&moved)?.count(), 2);
            assert_eq!(fs::read_dir(path.parent().unwrap())?.count(), 1);
            let bytes = fs::read(path)?;
            size += bytes.len() as u64;
            bytes
        };
        assert_eq!(summary[name], size);
        let mut decoder = JpegDecoder::new(Cursor::new(&bytes))?;
        assert!(decoder.exif_metadata()?.is_none());
        let photo = image::DynamicImage::from_decoder(decoder)?.into_rgb8();
        assert_eq!(photo.dimensions(), (320, 160));
        assert!(photo.get_pixel(0, 0)[2] > 245);
    }
    Ok(())
}

#[test]
fn save_preserves_existing_targets_and_cleans_up_after_copy_failure() -> Result<()> {
    let job = prepared(Style::Fluent)?;
    let dir = tempfile::tempdir()?;
    let file = dir.path().join("existing.html");
    let folder = dir.path().join("folder.html");
    fs::write(&file, "existing")?;
    fs::create_dir(&folder)?;
    assert!(job.save(&file, true).is_err());
    assert!(job.save(&folder, false).is_err());
    fs::remove_file(job.cache.path().join(image_name(0)))?;
    assert!(job.save(&dir.path().join("new.html"), false).is_err());
    assert_eq!(fs::read_dir(dir.path())?.count(), 2);
    assert_eq!(fs::read_to_string(file)?, "existing");
    assert!(folder.is_dir());
    Ok(())
}

#[test]
fn preview_requires_a_complete_current_job_and_discards_its_files() -> Result<()> {
    let dir = tempfile::tempdir()?;
    let mut store = crate::Store::new(dir.path().into())?;
    let begin = || {
        serde_json::from_value::<crate::Request>(json!({
            "action":"htmlExport", "step":"begin",
            "options":{"count":7,"mode":"none","facts":false,"quality":85,"resolution":1600,
                "title":"Test","description":""}
        }))
    };
    let old = store.execute(begin()?)?;
    let old_cache = store.html.as_ref().unwrap().cache.path().to_owned();
    let token = store.execute(begin()?)?;
    assert!(!old_cache.exists());
    let cache = store.html.as_ref().unwrap().cache.path().to_owned();
    let preview = |offset| {
        serde_json::from_value::<crate::Request>(json!({
            "action":"htmlExport","step":"preview","token":token,"offset":offset,"dark":true
        }))
    };
    let discard = |key| {
        serde_json::from_value::<crate::Request>(json!({
            "action":"htmlExport","step":"discard","token":key
        }))
    };
    store.execute(discard(old.clone())?)?;
    let append = |key: &Value, ids: Range<usize>| {
        let cards: Vec<_> = ids
            .map(|id| json!({"id":id,"title":"","subtitle":"","place":"","details":[]}))
            .collect();
        serde_json::from_value::<crate::Request>(json!({
            "action":"htmlExport","step":"append","token":key,"cards":cards
        }))
    };
    assert!(store.execute(append(&old, 1..2)?).is_err());
    assert_eq!(store.execute(append(&token, 1..7)?)?, Value::Null);
    assert!(store.execute(preview(0)?).is_err());
    let done = store.execute(append(&token, 7..8)?)?;
    assert_eq!(done["photos"], 0);
    assert_eq!(done["embedded"], done["linked"]);
    let page = store.execute(preview(6)?)?;
    let html = page.as_str().unwrap();
    assert!(html.contains("Stufe 7") && !html.contains("Stufe 6"));
    assert!(!html.contains("<img") && !html.contains("Wikidata"));
    assert!(html.contains("media=\"all\""));
    store.execute(discard(token.clone())?)?;
    assert!(!cache.exists());
    assert!(store.execute(preview(0)?).is_err());
    Ok(())
}

#[test]
fn free_text_retains_markup_as_text_but_drops_path_lines() {
    let mut text = r#"Quarz / Pyrit, Kristalle < 1 mm, 2,7 g/cm³
<span>Text</span> & "Anführungszeichen"
https://example.test/a/b
C:\Users\name\Foto 1.jpg
file:///Users/name/file.png
Bild: /home/name/privat.jpg
[/Users/name/privat.jpg]
{/home/name/privat.jpg}
</Users/name/privat.jpg>
„/Users/name/privat.jpg“
‘/home/name/privat.jpg’
«//server/privat/test.png»
\\server\privat\test.png
Bild: \\server\private Bilder\Foto 1.jpg
Quelle="\\server\share"
//server/privat/test.png
../Fotos/privat.jpg
~/Bilder/Foto.jpg"#
        .to_owned();
    let mut redacted = false;
    scrub(&mut text, &mut redacted);
    assert!(redacted);
    assert_eq!(text, "Quarz / Pyrit, Kristalle < 1 mm, 2,7 g/cm³\n<span>Text</span> & \"Anführungszeichen\"\nhttps://example.test/a/b");
}

#[test]
fn custom_css_checks_escaped_and_nested_resources_before_creating_a_job() -> Result<()> {
    let db = collection()?;
    let mut state = None;
    let check = |css: &str| Action::CheckCss { css: css.into() };
    let valid = r#"/* Grün & Gold */
@media (width < 700px) {
  article > h2 { color: var(--color, rgb(20 30 40 / 80%)); }
  .place::before { content: "◇ "; }
}"#;
    assert_eq!(check(valid).execute(&db, &mut state, Language::De)?, true);
    for css in [
        "   ",
        "/* </StYlE ><script>alert(1)</script> */",
        r#"h1::before { content: "</style>" }"#,
        r#"@import "theme.css";"#,
        r#"@\69mport "theme.css";"#,
        r#"@media screen { article { --img: u\72l("external.jpg") } }"#,
        ".place { background: URL(example.jpg) }",
        r#"figure { background: -webkit-image-set("example.jpg" 2x) }"#,
        r#"img { content: image-set("example.jpg" 1x) }"#,
        r#"@font-face { src: src("font.woff2") }"#,
        "/* /Users/private-person/Pictures */",
        r#"/* C:\private-folder\theme.css */"#,
        r#"/* \\server\share\theme.css */"#,
        r#"body { --folder: "../private-folder" }"#,
        "/*# sourceMappingURL=gallery.css.map */",
        &"(".repeat(256),
    ] {
        assert!(
            check(css).execute(&db, &mut state, Language::En).is_err(),
            "{css}"
        );
        let begin: Action = serde_json::from_value(json!({
            "step":"begin","options":{
                "style":{"kind":"custom","css":css},"mode":"none","facts":false,
                "count":1,"quality":85,"resolution":1600,"title":"Test","description":""
            }
        }))?;
        assert!(
            begin.execute(&db, &mut state, Language::De).is_err(),
            "{css}"
        );
        assert!(state.is_none());
    }
    Ok(())
}
