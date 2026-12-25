use crate::Language;
use anyhow::{Context, Result};
use serde::Deserialize;
use tauri::Url;

const NEW_ISSUE: &str = "https://github.com/RaffaelSchaefer/mineralDB/issues/new";
const FAILED: &str = "GitHub konnte nicht im Standardbrowser geöffnet werden.";

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Bug,
    Feature,
}

fn body(markdown: &str) -> Result<String> {
    let normalized = markdown.replace("\r\n", "\n");
    let (_, text) = normalized
        .strip_prefix("---\n")
        .and_then(|rest| rest.split_once("\n---\n"))
        .context(FAILED)?;
    Ok(text.trim().to_owned())
}

fn issue_url(kind: Kind, lang: Language, use_template: bool) -> Result<Url> {
    let (title, filename, markdown) = match kind {
        Kind::Bug => (
            "[Bug]",
            lang.t("bug-de.md", "bug-en.md"),
            lang.t(
                include_str!("../../../.github/ISSUE_TEMPLATE/bug-de.md"),
                include_str!("../../../.github/ISSUE_TEMPLATE/bug-en.md"),
            ),
        ),
        Kind::Feature => (
            "[Feature]",
            lang.t("feature-de.md", "feature-en.md"),
            lang.t(
                include_str!("../../../.github/ISSUE_TEMPLATE/feature-de.md"),
                include_str!("../../../.github/ISSUE_TEMPLATE/feature-en.md"),
            ),
        ),
    };
    let mut text = body(markdown)?;
    if matches!(kind, Kind::Bug) {
        text.push_str(concat!("\n\nCrystal journey ", env!("CARGO_PKG_VERSION")));
    }
    let mut url = Url::parse(NEW_ISSUE)?;
    if use_template {
        url.query_pairs_mut().append_pair("template", filename);
    }
    url.query_pairs_mut()
        .append_pair("title", title)
        .append_pair("body", &text);
    Ok(url)
}

pub fn open(kind: Kind, lang: Language) -> Result<()> {
    // GitHub kennt die Vorlagen erst nach dem Merge in den Standardbranch.
    let url = issue_url(kind, lang, !cfg!(debug_assertions))?;
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).context(FAILED)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Request;
    use serde_json::json;
    use std::collections::HashMap;

    #[test]
    fn feedback_urls_use_only_the_localized_template_and_bug_version() -> Result<()> {
        for (kind, lang, filename, title, prompt) in [
            (
                Kind::Bug,
                Language::De,
                "bug-de.md",
                "[Bug]",
                "Was ist passiert?",
            ),
            (
                Kind::Bug,
                Language::En,
                "bug-en.md",
                "[Bug]",
                "What happened?",
            ),
            (
                Kind::Feature,
                Language::De,
                "feature-de.md",
                "[Feature]",
                "Was möchtest du",
            ),
            (
                Kind::Feature,
                Language::En,
                "feature-en.md",
                "[Feature]",
                "What would you like",
            ),
        ] {
            for release in [false, true] {
                let url = issue_url(kind, lang, release)?;
                assert_eq!(url.as_str().split_once('?').unwrap().0, NEW_ISSUE);
                assert!(url.fragment().is_none());
                let params: HashMap<_, _> = url.query_pairs().collect();
                assert_eq!(params.len(), if release { 3 } else { 2 });
                assert_eq!(
                    params.get("template").map(|v| v.as_ref()),
                    release.then_some(filename)
                );
                assert_eq!(params["title"], title);
                let text = &params["body"];
                assert!(text.contains(prompt));
                assert!(!text.contains("labels:") && !text.contains("{{VERSION}}"));
                assert_eq!(
                    text.ends_with(concat!("Crystal journey ", env!("CARGO_PKG_VERSION"))),
                    matches!(kind, Kind::Bug)
                );
            }
        }
        Ok(())
    }

    #[test]
    fn feedback_strips_windows_frontmatter_but_keeps_markdown_rules() -> Result<()> {
        assert_eq!(
            body("---\r\nlabels: bug\r\n---\r\n\r\nA\r\n---\r\nB\r\n")?,
            "A\n---\nB"
        );
        Ok(())
    }

    #[test]
    fn feedback_request_accepts_only_known_kinds() {
        let parse = |kind| {
            serde_json::from_value::<Request>(json!({"action": "openFeedback", "kind": kind}))
        };
        assert!(matches!(
            parse("bug"),
            Ok(Request::OpenFeedback { kind: Kind::Bug })
        ));
        assert!(matches!(
            parse("feature"),
            Ok(Request::OpenFeedback {
                kind: Kind::Feature
            })
        ));
        assert!(parse("https://example.com/").is_err());
    }
}
