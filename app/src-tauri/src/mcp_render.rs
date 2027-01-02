//! Nur die beim Build gebündelten Programme ausführen. Felder, Texte und
//! Stufendaten sind Argumente. Der Kontext hat weder Dateizugriff noch Netzwerk.
use crate::label_png;
use anyhow::{anyhow, Result};
use rquickjs::{CatchResultExt, Function, Object, Runtime};
use serde_json::Value;
use std::time::{Duration, Instant};

pub(crate) fn editor(action: &str, input: Value) -> Result<Value> {
    let labels = include_str!(concat!(env!("OUT_DIR"), "/labels.js"));
    render(labels, action, input).map_err(|error| {
        eprintln!("Label {action}: {error:#}");
        anyhow!("Could not process the label design.")
    })
}

pub(crate) fn html_cards(input: Value) -> Result<Value> {
    let gallery = include_str!(concat!(env!("OUT_DIR"), "/gallery.js"));
    render(gallery, "htmlCards", input).map_err(|_| anyhow!("Could not prepare the gallery cards."))
}

fn render(script: &str, action: &str, input: Value) -> Result<Value> {
    let runtime = Runtime::new()?;
    runtime.set_memory_limit(64 * 1024 * 1024);
    let deadline = Instant::now() + Duration::from_secs(5);
    runtime.set_interrupt_handler(Some(Box::new(move || Instant::now() >= deadline)));
    let context = rquickjs::Context::full(&runtime)?;
    let result = context.with(|ctx| -> Result<String> {
        // Für die Prüfung der UTF-8-Länge von QR-Codes.
        ctx.globals().set(
            "utf8",
            Function::new(ctx.clone(), |text: String| text.into_bytes())?,
        )?;
        ctx.eval::<(), _>("globalThis.TextEncoder = class { encode(s) { return utf8(s) } }")?;
        ctx.eval::<(), _>(script)
            .catch(&ctx)
            .map_err(|e| anyhow!("{e}"))?;
        let renderer: Object = ctx.globals().get("renderer")?;
        let function: Function = renderer.get(action)?;
        let measure = Function::new(ctx.clone(), label_png::measure)?;
        function
            .call((input.to_string(), measure))
            .catch(&ctx)
            .map_err(|e| anyhow!("{e}"))
    })?;
    Ok(serde_json::from_str(&result)?)
}
