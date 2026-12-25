//! Fensterlose Vorschau der Zeichenbefehle aus labels/design.ts. Texte werden
//! direkt aus den Schriften des Editors gezeichnet, nur Pfaddaten werden geparst.
use anyhow::{bail, ensure, Context, Result};
use serde::Deserialize;
use serde_json::Value;
use std::{collections::HashMap, sync::LazyLock};
use svgtypes::{SimplePathSegment, SimplifyingPathParser};
use tiny_skia::{Color, FillRule, Paint, Path, PathBuilder, Pixmap, Stroke, Transform};
use ttf_parser::{Face, GlyphId, OutlineBuilder};

static FONTS: LazyLock<HashMap<&str, Face<'static>>> = LazyLock::new(|| {
    macro_rules! font {
        ($name:literal) => {
            Face::parse(
                include_bytes!(concat!("../../node_modules/", $name, ".ttf")),
                0,
            )
            .expect("Bundled label font")
        };
    }
    HashMap::from([
        ("Sans", font!("dejavu-fonts-ttf/ttf/DejaVuSans")),
        ("SansBold", font!("dejavu-fonts-ttf/ttf/DejaVuSans-Bold")),
        (
            "Condensed",
            font!("dejavu-fonts-ttf/ttf/DejaVuSansCondensed"),
        ),
        (
            "CondensedBold",
            font!("dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold"),
        ),
        ("Serif", font!("dejavu-fonts-ttf/ttf/DejaVuSerif")),
        ("SerifBold", font!("dejavu-fonts-ttf/ttf/DejaVuSerif-Bold")),
        ("Mono", font!("dejavu-fonts-ttf/ttf/DejaVuSansMono")),
        (
            "MonoBold",
            font!("dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold"),
        ),
        (
            "Tinos",
            font!("@expo-google-fonts/tinos/400Regular/Tinos_400Regular"),
        ),
        (
            "TinosBold",
            font!("@expo-google-fonts/tinos/700Bold/Tinos_700Bold"),
        ),
    ])
});

// Wie in labels/fonts.ts die Einzelbreiten ohne Kerning addieren.
fn glyph(font: &Face, c: char) -> (GlyphId, u16) {
    let id = font.glyph_index(c).unwrap_or(GlyphId(0));
    (id, font.glyph_hor_advance(id).unwrap_or_default())
}

pub(crate) fn measure(face: String, text: String) -> f64 {
    let Some(font) = FONTS.get(face.as_str()) else {
        return 0.;
    };
    text.chars()
        .map(|c| f64::from(glyph(font, c).1))
        .sum::<f64>()
        / f64::from(font.units_per_em())
}

struct Outline(PathBuilder);

impl OutlineBuilder for Outline {
    fn move_to(&mut self, x: f32, y: f32) {
        self.0.move_to(x, y);
    }
    fn line_to(&mut self, x: f32, y: f32) {
        self.0.line_to(x, y);
    }
    fn quad_to(&mut self, x1: f32, y1: f32, x: f32, y: f32) {
        self.0.quad_to(x1, y1, x, y);
    }
    fn curve_to(&mut self, x1: f32, y1: f32, x2: f32, y2: f32, x: f32, y: f32) {
        self.0.cubic_to(x1, y1, x2, y2, x, y);
    }
    fn close(&mut self) {
        self.0.close();
    }
}

fn path(data: &str) -> Result<Path> {
    let mut path = PathBuilder::new();
    for segment in SimplifyingPathParser::from(data) {
        match segment? {
            SimplePathSegment::MoveTo { x, y } => path.move_to(x as f32, y as f32),
            SimplePathSegment::LineTo { x, y } => path.line_to(x as f32, y as f32),
            SimplePathSegment::ClosePath => path.close(),
            _ => bail!("Unexpected curve in label path."),
        }
    }
    path.finish().context("Invalid label path.")
}

fn color(value: &str) -> Result<Color> {
    let rgb = value
        .strip_prefix('#')
        .filter(|s| s.len() == 6 && s.bytes().all(|b| b.is_ascii_hexdigit()))
        .context("Invalid label color.")?;
    let [_, r, g, b] = u32::from_str_radix(rgb, 16)?.to_be_bytes();
    Ok(Color::from_rgba8(r, g, b, 255))
}

#[derive(Deserialize)]
struct Mark<'a> {
    x: f32,
    y: f32,
    color: &'a str,
    #[serde(flatten, borrow)]
    shape: Shape<'a>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Shape<'a> {
    Text {
        face: &'a str,
        text: &'a str,
        size: f32,
    },
    Path {
        d: &'a str,
        scale: f32,
        stroke: Option<f32>,
        #[serde(default)]
        qr: bool,
    },
}

pub(crate) fn render(width: f64, height: f64, paper: &str, marks: &Value) -> Result<Vec<u8>> {
    let factor = 800. / width.max(height);
    ensure!(
        width > 0. && height > 0. && factor > 0. && (factor as f32).is_finite(),
        "Invalid label dimensions."
    );
    let pixels = |mm: f64| (mm * factor).round().max(1.) as u32;
    let mut image = Pixmap::new(pixels(width), pixels(height)).context("Invalid preview size.")?;
    image.fill(color(paper)?);
    let mm = Transform::from_scale(factor as f32, factor as f32);
    // Wiederholte Platzhalter können auch kurze Vorlagen stark vergrößern.
    let mut remaining = 20_000usize;
    for value in marks.as_array().context("Missing label marks.")? {
        let mark = Mark::deserialize(value)?;
        let mut paint = Paint::default();
        paint.set_color(color(mark.color)?);
        let origin = mm.pre_translate(mark.x, mark.y);
        match mark.shape {
            Shape::Text { face, text, size } => {
                remaining = remaining
                    .checked_sub(text.chars().count())
                    .context("Too much text for one label preview.")?;
                let font = FONTS.get(face).context("Unknown label font.")?;
                let scale = size / f32::from(font.units_per_em());
                // Die Grundlinie ist in mm von oben gemessen, die Schrift wächst nach oben.
                let mut pen = origin.pre_scale(scale, -scale);
                for c in text.chars() {
                    let (id, advance) = glyph(font, c);
                    let mut outline = Outline(PathBuilder::new());
                    font.outline_glyph(id, &mut outline);
                    if let Some(path) = outline.0.finish() {
                        image.fill_path(&path, &paint, FillRule::Winding, pen, None);
                    }
                    pen = pen.pre_translate(f32::from(advance), 0.);
                }
            }
            Shape::Path {
                d,
                scale,
                stroke,
                qr,
            } => {
                let path = path(d)?;
                let position = origin.pre_scale(scale, scale);
                paint.anti_alias = !qr;
                if let Some(width) = stroke {
                    let line = Stroke {
                        width,
                        ..Default::default()
                    };
                    image.stroke_path(&path, &paint, &line, position, None);
                } else {
                    image.fill_path(&path, &paint, FillRule::Winding, position, None);
                }
            }
        }
    }
    Ok(image.encode_png()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn advance_matches_fontkit_in_the_editor() {
        for (face, text, width) in [
            ("Sans", "Ätzfiguren · 40 × 30 mm", 25391.),
            ("Mono", "Fluorit", 8631.),
            ("TinosBold", "AV", 2958.),
        ] {
            assert_eq!(measure(face.into(), text.into()), width / 2048.);
        }
    }

    #[test]
    fn preview_uses_millimetres_and_the_text_baseline() -> Result<()> {
        let marks = json!([
            {"kind":"path","x":1,"y":1,"d":"M0 0H18V38H0Z","stroke":0.2,"scale":1,"color":"#000000"},
            {"kind":"path","x":3,"y":7,"d":"M1 1h2v1h-2Z","scale":2,"qr":true,"color":"#123456"},
            {"kind":"text","x":2,"y":25,"text":"AV","face":"SerifBold","size":5,"color":"#cc0000"}
        ]);
        let png = render(20., 40., "#fffdee", &marks)?;
        let image = image::load_from_memory(&png)?.into_rgb8();
        assert_eq!(image.dimensions(), (400, 800));
        assert_eq!(image.get_pixel(0, 0).0, [255, 253, 238]);
        assert_eq!(image.get_pixel(20, 200).0, [0; 3]);
        assert_eq!(image.get_pixel(120, 200).0, [18, 52, 86]);
        let mut count = 0;
        for (x, y, pixel) in image.enumerate_pixels() {
            if pixel.0 == [204, 0, 0] {
                assert!((35..210).contains(&x) && (420..501).contains(&y));
                count += 1;
            }
        }
        assert!(count > 500);
        Ok(())
    }

    #[test]
    fn preview_rejects_external_resources() {
        for mark in [
            json!({"kind":"logo","box":{}}),
            json!({"kind":"path","x":0,"y":0,"scale":1,"d":"<image/>","color":"#000000"}),
            json!({"kind":"path","x":0,"y":0,"scale":1,"d":"M0 0H2","color":"url(file:///test)"}),
        ] {
            assert!(render(60., 30., "#ffffff", &json!([mark])).is_err());
        }
    }
}
