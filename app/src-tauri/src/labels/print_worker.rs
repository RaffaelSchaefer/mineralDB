// Ein nativer Fehler im PDF-Renderer, Druckdialog oder Treiber kann den ganzen
// Prozess beenden. Deshalb führt eine zweite Instanz nur den Druckauftrag aus.
use anyhow::{ensure, Result};
use crystal_journey::Language;
use serde::{Deserialize, Serialize};
use std::{
    io::{Read, Write},
    process::{Command, Stdio},
};

#[cfg(target_os = "windows")]
const FLAG: &str = "--print-labels";

#[derive(Debug, Serialize, Deserialize)]
pub(super) enum Reply {
    Printed,
    Cancelled,
    Unavailable,
    Failed(String),
}

#[cfg(target_os = "windows")]
pub(super) fn print(
    app: &tauri::AppHandle,
    bytes: &[u8],
    lang: Language,
) -> Result<Option<&'static str>> {
    use tauri::Manager;
    let window = app.get_webview_window("main");
    let owner = window
        .as_ref()
        .and_then(|w| w.hwnd().ok())
        .unwrap_or_default();
    let mut command = Command::new(std::env::current_exe()?);
    command
        .arg(FLAG)
        .arg((owner.0 as isize).to_string())
        .arg(lang.t("de", "en"));
    let reply = exchange(&mut command, bytes);
    if reply.is_err() {
        // Ein abgestürzter modaler Dialog kann das Hauptfenster gesperrt lassen.
        if let Some(window) = window {
            let _ = window.set_enabled(true);
        }
    }
    outcome(reply, lang)
}

// PDF nur per Pipe übertragen. Auch nach einem Schreibfehler den Prozess
// abwarten, damit der Dialog beim Rücksprung zur App sicher beendet ist.
fn exchange(command: &mut Command, bytes: &[u8]) -> Result<Reply> {
    let Ok(mut child) = command.stdin(Stdio::piped()).stdout(Stdio::piped()).spawn() else {
        return Ok(Reply::Unavailable);
    };
    let sent = child.stdin.take().unwrap().write_all(bytes);
    let output = child.wait_with_output()?;
    sent?;
    ensure!(output.status.success(), "{}", output.status);
    Ok(serde_json::from_slice(&output.stdout)?)
}

fn outcome(reply: Result<Reply>, lang: Language) -> Result<Option<&'static str>> {
    match reply {
        Ok(Reply::Printed) => Ok(Some("printed")),
        Ok(Reply::Cancelled) => Ok(Some("cancelled")),
        Ok(Reply::Unavailable) => Ok(None),
        Ok(Reply::Failed(message)) => anyhow::bail!(message),
        // Ohne Antwort kann der Auftrag bereits beim Drucker liegen.
        Err(_) => anyhow::bail!(lang.t(
            "Der Windows-Druck wurde unterbrochen. Prüfe zuerst die Druckwarteschlange. Falls der Auftrag fehlt, wähle „PDF speichern“ und drucke das PDF mit 100 %.",
            "Windows printing was interrupted. Check the print queue first. If the job is missing, choose “Save PDF” and print it at 100%.",
        )),
    }
}

fn receive(mut input: impl Read, print: impl FnOnce(&[u8]) -> Result<Reply>) -> Result<Reply> {
    let mut bytes = Vec::new();
    input.read_to_end(&mut bytes)?;
    super::validate_pdf(&bytes)?;
    print(&bytes)
}

#[cfg(target_os = "windows")]
pub(crate) fn run_if_requested() -> bool {
    use windows::Win32::Foundation::HWND;
    let mut args = std::env::args_os().skip(1);
    if args.next().as_deref() != Some(std::ffi::OsStr::new(FLAG)) {
        return false;
    }
    let reply = receive(std::io::stdin().lock(), |bytes| {
        let handle = args
            .next()
            .and_then(|a| a.to_str()?.parse::<isize>().ok())
            .ok_or_else(|| anyhow::anyhow!("Ungültiges Druckfenster."))?;
        let lang = Language::from_code(args.next().as_deref().and_then(|a| a.to_str()));
        super::windows::print(HWND(handle as _), bytes, lang)
    })
    .unwrap_or_else(|error| Reply::Failed(format!("{error:#}")));
    let _ = serde_json::to_writer(std::io::stdout().lock(), &reply);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_complete_pdf_reaches_the_dialog() -> Result<()> {
        let pdf = b"%PDF-1.7\n\x00\xff\n%%EOF\n";
        assert!(receive(&pdf[..12], |_| panic!("unexpected dialog")).is_err());
        let reply = receive(&pdf[..], |bytes| {
            assert_eq!(bytes, pdf);
            Ok(Reply::Cancelled)
        })?;
        assert_eq!(outcome(Ok(reply), Language::De)?, Some("cancelled"));
        Ok(())
    }

    #[test]
    fn only_unavailable_printing_opens_the_pdf_viewer() -> Result<()> {
        let result = |reply| outcome(Ok(reply), Language::En);
        assert_eq!(result(Reply::Unavailable)?, None);
        assert_eq!(result(Reply::Printed)?, Some("printed"));
        assert_eq!(result(Reply::Cancelled)?, Some("cancelled"));
        let error = result(Reply::Failed("Check paper size".into())).unwrap_err();
        assert_eq!(error.to_string(), "Check paper size");
        Ok(())
    }

    #[test]
    fn interrupted_worker_never_reports_success_or_retries() -> Result<()> {
        // Ein echter Kindprozess ohne Fenster oder Drucker. Mehr Daten als
        // in einen Pipe-Puffer passen, einschließlich binärer PDF-Bytes.
        let mut pdf = b"%PDF-1.7\n".to_vec();
        pdf.resize(600_000, 0xff);
        pdf.extend_from_slice(b"%%EOF");
        let run = |script: &str, lang| {
            let mut command = Command::new("node");
            command.args(["-e", script]);
            outcome(exchange(&mut command, &pdf), lang)
        };
        let interrupted = run(
            r#"const fs = require('fs'); fs.readFileSync(0); fs.writeSync(1, '"Printed"'); process.exit(15)"#,
            Language::De,
        );
        let message = interrupted.unwrap_err().to_string();
        assert!(message.contains("Druckwarteschlange") && message.contains("PDF speichern"));
        let missing = run("require('fs').readFileSync(0)", Language::En);
        assert!(missing.unwrap_err().to_string().contains("print queue"));
        let success = run(
            r#"if (require('fs').readFileSync(0).length === 600005) console.log('"Printed"')"#,
            Language::En,
        );
        assert_eq!(success?, Some("printed"));
        Ok(())
    }
}
