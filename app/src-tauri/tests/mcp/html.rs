use super::*;
use base64::{prelude::BASE64_STANDARD, Engine};

const GRANT: &str = "KI-HTML-Ordner.json";

// Im Test den vom nativen Ordnerdialog bestätigten Pfad nachbilden.
fn grant(root: &Path, target: &Path) -> Result<()> {
    fs::write(
        root.join(GRANT),
        serde_json::to_vec(&target.canonicalize()?)?,
    )?;
    Ok(())
}

#[test]
fn writing_requires_a_separate_folder_grant_and_respects_revocation() -> Result<()> {
    let (home, mut store) = collection()?;
    let root = folder(home.path());
    let target = tempdir()?;
    let mut client = Client::start(home.path())?;
    let input = json!({"specimen_ids":[2,1], "photos":"none"});
    let preview = client.call("preview_html_export", input.clone())?;
    assert_eq!(preview["can_export"], false);
    assert_eq!(preview["photos"], 0);
    assert!(preview["relative_path"].is_null());
    assert!(preview["sample"].to_string().contains("Formel"));
    assert!(client.call("export_html", input.clone()).is_err());
    allow(&mut store, "suggest", false)?;
    assert!(client.call("export_html", input.clone()).is_err());

    for change in [
        json!({"action":"mcpHtmlFolder","clear":true}),
        json!({"action":"allowMcp","access":"read"}),
        json!({"action":"allowMcp","access":"off"}),
    ] {
        grant(&root, target.path())?;
        let meta = store.execute(Request::Meta)?;
        assert_eq!(
            meta["mcp"]["htmlExportFolder"],
            json!(target.path().canonicalize()?)
        );
        ask(&mut store, change)?;
        assert!(!root.join(GRANT).exists());
        allow(&mut store, "suggest", false)?;
        assert!(client.call("export_html", input.clone()).is_err());
    }

    // Ein gleichnamiger Link darf die Freigabe nicht auf ein anderes Ziel umlenken.
    let chosen = home.path().join("Ziel");
    fs::create_dir(&chosen)?;
    grant(&root, &chosen)?;
    fs::remove_dir(&chosen)?;
    std::os::unix::fs::symlink(target.path(), &chosen)?;
    let error = client.call("export_html", input).unwrap_err().to_string();
    assert!(!error.contains("Ziel") && !error.contains(target.path().to_str().unwrap()));
    assert_eq!(fs::read_dir(target.path())?.count(), 0);

    grant(&root, target.path())?;
    let (other, _other_store) = collection()?;
    let mut db = open(&root.join("Mineralien.sqlite"))?;
    let source = folder(other.path()).join("Mineralien.sqlite");
    crystal_journey::files::restore(&mut db, &source, &root)?;
    assert!(!root.join(GRANT).exists());
    Ok(())
}

#[test]
fn exported_galleries_match_preview_and_move_without_the_originals() -> Result<()> {
    let (home, mut store) = collection()?;
    let root = folder(home.path());
    let target = tempdir()?;
    allow(&mut store, "suggest", true)?;
    ask(&mut store, json!({"action":"allowMcp","customFields":true}))?;
    store.execute(Request::ShowHidden { show: true })?;
    grant(&root, target.path())?;
    ask(
        &mut store,
        json!({
            "action":"saveMineralEdit","key":"Q102151","name":"Fluorit",
            "values":{"formula":"SiO₂"},"note":"Private Quelle"
        }),
    )?;
    let path = root.join("Mineralien.sqlite");
    let db = open(&path)?;
    db.execute_batch(
        "INSERT INTO specimen_label(specimen_id,provenance) VALUES(1,'Privatbesitz');
         INSERT INTO custom_field(name,kind,visible) VALUES('Schrank','text',1);
         INSERT INTO custom_value VALUES(1,1,'Hinterhaus');
         UPDATE specimen SET form='Würfel <script> & Glas' WHERE id=2;",
    )?;
    let hidden = root.join("privat.png");
    image::RgbImage::new(10, 10).save(&hidden)?;
    db.execute(
        "INSERT INTO photo(specimen_id,path,hidden,favorite) VALUES(2,?,1,1),(1,?,0,0)",
        [hidden.to_str(), root.join("missing.png").to_str()],
    )?;
    let before = fs::read(&path)?;
    let mut client = Client::start(home.path())?;
    let mut input = json!({
        "specimen_ids":[2,1], "title":"Schau <b>", "description":"Beispiel\nfile:///privat/verzeichnis",
        "language":"en", "style":"plain", "photos":"visible", "resolution":480, "quality":80,
        "fields":["code","mineral","place","form","formula","composition"]
    });
    let preview = client.call("preview_html_export", input.clone())?;
    assert_eq!(preview["can_export"], true);
    assert_eq!(preview["specimens"], 2);
    assert_eq!(preview["photos"], 1);
    assert_eq!(preview["missing"], 1);
    assert_eq!(preview["without"], 1);
    assert_eq!(preview["redacted"], true);
    assert_eq!(preview["sample"][0]["id"], 2);
    assert_eq!(preview["sample"][1]["id"], 1);
    assert!(preview["sample"][0]["details"].to_string().contains("CaF₂"));
    assert_eq!(fs::read_dir(target.path())?.count(), 0);
    let embedded = client.call("export_html", input.clone())?;
    input["embedded"] = json!(false);
    let linked = client.call("export_html", input)?;
    assert_ne!(embedded["relative_path"], linked["relative_path"]);
    assert_eq!(fs::read_dir(target.path())?.count(), 2);
    assert_eq!(fs::read(&path)?, before);

    fs::remove_file(root.join("A2 Fluorit.png"))?;
    fs::remove_file(hidden)?;
    let moved = home.path().join("Verschoben");
    fs::create_dir(&moved)?;
    let mut photos = Vec::new();
    for (result, key) in [(&embedded, "embedded_bytes"), (&linked, "linked_bytes")] {
        assert_eq!(preview[key], result["bytes"]);
        let relative = Path::new(result["relative_path"].as_str().unwrap());
        assert_eq!(relative.components().count(), 2);
        assert!(relative.ends_with("index.html"));
        let subdir = relative.parent().unwrap();
        assert!(subdir.to_str().unwrap().starts_with("Galerie-"));
        fs::rename(target.path().join(subdir), moved.join(subdir))?;
        let html = fs::read_to_string(moved.join(relative))?;
        for text in [preview.to_string(), result.to_string(), html.clone()] {
            for private in [
                "Müller",
                "20.-",
                "Privatbesitz",
                "Hinterhaus",
                "geheim",
                "SiO₂",
                "Private Quelle",
                "48.38",
                "A2 Fluorit.png",
                "privat/",
                "missing.png",
                "de.mineraldb.sammlung",
                target.path().file_name().unwrap().to_str().unwrap(),
            ] {
                assert!(!text.contains(private), "{private}");
            }
        }
        assert!(!result.to_string().contains("/9j/") && !preview.to_string().contains("/9j/"));
        assert!(!html.contains("<style") && !html.contains("<script"));
        for expected in [
            "<table",
            "Schau &lt;b&gt;",
            "Würfel &lt;script&gt; &amp; Glas",
            "Formula",
            "CaF₂",
            "Composition (mass fraction)",
        ] {
            assert!(html.contains(expected), "{expected}");
        }
        let src = html
            .split_once("<img src=\"")
            .unwrap()
            .1
            .split('"')
            .next()
            .unwrap();
        let mut bytes = html.len();
        let photo = if key == "embedded_bytes" {
            BASE64_STANDARD.decode(src.strip_prefix("data:image/jpeg;base64,").unwrap())?
        } else {
            assert!(src.starts_with("images-") && src.ends_with("/000001.jpg"));
            let jpeg = fs::read(moved.join(subdir).join(src))?;
            bytes += jpeg.len();
            jpeg
        };
        assert_eq!(result["bytes"], bytes);
        assert_eq!(image::load_from_memory(&photo)?.width(), 480);
        photos.push(photo);
    }
    assert_eq!(photos[0], photos[1]);
    Ok(())
}

#[test]
fn invalid_options_never_write_files_or_expand_the_selection() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", true)?;
    let target = tempdir()?;
    grant(&folder(home.path()), target.path())?;
    store.execute(Request::MoveToTrash { id: 3 })?;
    let mut client = Client::start(home.path())?;
    for invalid in [
        json!({"specimen_ids":[]}),
        json!({"specimen_ids":[0]}),
        json!({"specimen_ids":[1,1]}),
        json!({"specimen_ids":[1,3]}),
        json!({"specimen_ids":[1,99]}),
        json!({"fields":[]}),
        json!({"fields":["code","code"]}),
        json!({"fields":["price"]}),
        json!({"fields":["coordinates"]}),
        json!({"fields":["custom:1"]}),
        json!({"fields":["provenance"]}),
        json!({"path":"../index.html"}),
        json!({"resolution":319}),
        json!({"quality":101}),
        json!({"photos":"hidden"}),
        json!({"style":"custom"}),
        json!({"style":"custom","css":"p{background:url(photo.jpg)}"}),
        json!({"style":"custom","css":"</style><script>"}),
        json!({"style":"plain","css":"p{}"}),
    ] {
        let mut input = json!({"specimen_ids":[1]});
        input
            .as_object_mut()
            .unwrap()
            .extend(invalid.as_object().unwrap().clone());
        for tool in ["preview_html_export", "export_html"] {
            assert!(
                client.content(tool, input.clone()).is_err(),
                "{tool}: {input}"
            );
        }
    }
    assert_eq!(fs::read_dir(target.path())?.count(), 0);
    let input = json!({"specimen_ids":[2],"fields":["code"],"style":"custom","css":"p{color:red}","photos":"favorites"});
    let saved = client.call("export_html", input.clone())?;
    let path = target.path().join(saved["relative_path"].as_str().unwrap());
    let html = fs::read_to_string(&path)?;
    assert!(html.contains("<style>p{color:red}</style>") && html.contains("A2"));
    assert!(!html.contains("Fluorit") && !html.contains("Clara") && !html.contains("<img"));
    fs::write(&path, "Eigene Änderungen")?;
    let again = client.call("export_html", input)?;
    assert_ne!(again["relative_path"], saved["relative_path"]);
    assert_eq!(fs::read_to_string(&path)?, "Eigene Änderungen");
    Ok(())
}

#[test]
fn fluent_gallery_keeps_the_order_of_a_full_search_page() -> Result<()> {
    let (home, mut store) = collection()?;
    let root = folder(home.path());
    let target = tempdir()?;
    allow(&mut store, "suggest", false)?;
    grant(&root, target.path())?;
    let mut db = open(&root.join("Mineralien.sqlite"))?;
    let tx = db.transaction()?;
    for n in 1..=100 {
        let fields = Fields {
            code: format!("P{n:03}"),
            mineral: "Pyrit".into(),
            currency: "EUR".into(),
            ..Default::default()
        };
        write(&tx, None, &fields, false, None)?;
    }
    tx.commit()?;
    let mut client = Client::start(home.path())?;
    let found = client.call(
        "search_specimens",
        json!({
            "mineral":"Pyrit", "limit":100, "sort":"code", "descending":true
        }),
    )?;
    let mut ids: Vec<_> = found["specimens"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| r["id"].clone())
        .collect();
    assert_eq!(ids.len(), 100);
    let list = client.request("tools/list", json!({}))?;
    let schema = list["tools"]
        .as_array()
        .unwrap()
        .iter()
        .find(|t| t["name"] == "export_html")
        .unwrap();
    let fields = &schema["inputSchema"]["properties"]["fields"]["items"]["enum"];
    assert_eq!(fields.as_array().unwrap().len(), 27);
    let saved = client.call("export_html", json!({"specimen_ids": ids, "fields":fields}))?;
    assert_eq!(saved["specimens"], 100);
    assert_eq!(saved["sample"].as_array().unwrap().len(), 3);
    assert_eq!(saved["sample"][0]["subtitle"], "P100");
    let html = fs::read_to_string(target.path().join(saved["relative_path"].as_str().unwrap()))?;
    assert_eq!(html.matches("<article>").count(), 100);
    assert!(html.contains("Ausstellung") && html.contains("Mineralienkabinett"));
    assert!(html.contains("Fe 46,55") && html.contains("FeS₂"));
    assert!(html.find("P100").unwrap() < html.find("P001").unwrap());
    ids.push(json!(1));
    assert!(client
        .call("export_html", json!({"specimen_ids":ids}))
        .is_err());
    assert_eq!(fs::read_dir(target.path())?.count(), 1);
    Ok(())
}
