use super::has_path;
use crate::Language;
use anyhow::{ensure, Result};
use cssparser::{ParseError, Parser, Token};
use serde::Deserialize;

#[derive(Default, Deserialize)]
#[serde(tag = "kind", content = "css", rename_all = "camelCase")]
pub(super) enum Style {
    #[default]
    Fluent,
    Custom(String),
    Plain,
}

pub(super) fn check_css(css: &str, lang: Language) -> Result<()> {
    ensure!(
        !css.trim().is_empty(),
        lang.t("Bitte CSS eingeben.", "Please enter CSS.")
    );
    // In HTML beendet ein schließendes Style-Tag auch in CSS-Kommentaren
    // und Zeichenketten den Rohtext. HTML-Escaping würde das CSS verändern.
    let lower = css.to_ascii_lowercase();
    ensure!(
        !lower.contains("</style") && !lower.contains("<style") && !css.contains('\0'),
        lang.t(
            "Gib nur CSS ohne <style>-Tags ein.",
            "Enter CSS without <style> tags."
        )
    );
    ensure!(
        !css.replace("/*", " ").lines().any(has_path),
        lang.t(
            "Entferne lokale Dateipfade aus dem CSS, auch in Kommentaren.",
            "Remove local file paths from the CSS, including comments."
        )
    );
    let mut parser = Parser::new(css);
    ensure!(
        check_tokens(&mut parser, 0).is_ok() && parser.current_source_map_url().is_none(),
        lang.t(
            "Prüfe die CSS-Syntax und entferne Importe, Bildverweise und andere Ressourcen.",
            "Check the CSS syntax and remove imports, image references and other resources."
        )
    );
    Ok(())
}

// Der Tokenizer löst CSS-Escapes auch in Funktionsnamen auf. Verschachtelte
// Blöcke und Variablen genauso prüfen wie direkte Angaben im Stylesheet.
fn check_tokens(input: &mut Parser, depth: usize) -> Result<(), ParseError<()>> {
    if depth > 32 {
        return Err(ParseError::unexpected_token());
    }
    while let Ok(token) = input.next() {
        match token {
            Token::UnquotedUrl(_) => return Err(ParseError::unexpected_token()),
            Token::AtKeyword(name) if name.eq_ignore_ascii_case("import") => {
                return Err(ParseError::unexpected_token())
            }
            Token::Function(name)
                if ["url", "src", "image", "image-set", "-webkit-image-set"]
                    .iter()
                    .any(|f| name.eq_ignore_ascii_case(f)) =>
            {
                return Err(ParseError::unexpected_token())
            }
            Token::Function(_)
            | Token::ParenthesisBlock
            | Token::SquareBracketBlock
            | Token::CurlyBracketBlock => {
                input.parse_nested_block(|nested| check_tokens(nested, depth + 1))?;
            }
            Token::QuotedString(text) if has_path(text) => {
                return Err(ParseError::unexpected_token())
            }
            t if t.is_parse_error() => return Err(ParseError::unexpected_token()),
            _ => {}
        }
    }
    Ok(())
}
