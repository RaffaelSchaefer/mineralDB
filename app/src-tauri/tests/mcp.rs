//! Spricht mit dem fertigen Programm wie ein KI-Assistent, über stdin und stdout.
// Nur hier lenkt die Umgebung den Datenordner um. Windows prüft scripts/test-mcp.mjs in der CI.
#![cfg(unix)]
use anyhow::{bail, Context, Result};
use crystal_journey::{catalog::*, trash, Request, Store};
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Lines, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use tempfile::{tempdir, TempDir};

struct Client {
    child: Child,
    stdin: ChildStdin,
    stdout: Lines<BufReader<ChildStdout>>,
    id: i64,
}

impl Client {
    fn start(home: &Path) -> Result<Self> {
        let mut child = Command::new(env!("CARGO_BIN_EXE_crystal-journey"))
            .arg("--mcp")
            .env("HOME", home)
            .env("XDG_DATA_HOME", home)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let mut client = Self {
            stdin: child.stdin.take().unwrap(),
            stdout: BufReader::new(child.stdout.take().unwrap()).lines(),
            child,
            id: 0,
        };
        client.request(
            "initialize",
            json!({"protocolVersion": "2025-06-18", "capabilities": {},
                "clientInfo": {"name": "test", "version": "1"}}),
        )?;
        writeln!(
            client.stdin,
            r#"{{"jsonrpc":"2.0","method":"notifications/initialized"}}"#
        )?;
        Ok(client)
    }

    fn request(&mut self, method: &str, params: Value) -> Result<Value> {
        self.id += 1;
        let request = json!({"jsonrpc": "2.0", "id": self.id, "method": method, "params": params});
        writeln!(self.stdin, "{request}")?;
        let line = self.stdout.next().context("stdout ist geschlossen")??;
        let mut answer: Value = serde_json::from_str(&line)?;
        assert_eq!(answer["id"], self.id);
        if !answer["error"].is_null() {
            bail!("{}", answer["error"]["message"]);
        }
        Ok(answer["result"].take())
    }

    fn content(&mut self, tool: &str, arguments: Value) -> Result<Value> {
        let mut result =
            self.request("tools/call", json!({"name": tool, "arguments": arguments}))?;
        if result["isError"] == true {
            bail!("{}", result["content"][0]["text"]);
        }
        Ok(result["content"][0].take())
    }

    fn call(&mut self, tool: &str, arguments: Value) -> Result<Value> {
        let content = self.content(tool, arguments)?;
        Ok(serde_json::from_str(content["text"].as_str().unwrap())?)
    }

    fn codes(&mut self, arguments: Value) -> Result<Vec<String>> {
        let found = self.call("search_specimens", arguments)?;
        let codes: Vec<_> = found["specimens"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| row["code"].as_str().unwrap().to_owned())
            .collect();
        assert_eq!(found["total"], codes.len());
        Ok(codes)
    }
}

impl Drop for Client {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

fn folder(home: &Path) -> PathBuf {
    let data = if cfg!(target_os = "macos") {
        home.join("Library/Application Support")
    } else {
        home.to_path_buf()
    };
    data.join("de.mineraldb.sammlung")
}

/// Schaltet wie die Einstellungen.
fn allow(store: &mut Store, enabled: bool, acquisition: bool) -> Result<()> {
    let request = json!({"action": "allowMcp", "enabled": enabled, "acquisition": acquisition});
    store.execute(serde_json::from_value(request)?)?;
    Ok(())
}

/// Drei Stufen, die zweite mit einem Foto.
fn collection() -> Result<(TempDir, Store)> {
    let home = tempdir()?;
    let folder = folder(home.path());
    let mut store = Store::new(folder.clone())?;
    let photo = folder.join("A2 Fluorit.png");
    image::RgbImage::new(1200, 600).save(&photo)?;
    let mut db = open(&folder.join("Mineralien.sqlite"))?;
    for (code, mineral, place, companions, source, cents, photos) in [
        (
            "A10",
            "Fluorit",
            "Grube Clara, Schwarzwald, Deutschland",
            "Quarz",
            "Müller",
            Some(1250),
            vec![],
        ),
        (
            "A2",
            "Fluorit",
            "Clara, Oberwolfach, Deutschland",
            "Baryt",
            "",
            Some(90000),
            vec![photo.to_string_lossy().into_owned()],
        ),
        ("B1", "Quarz", "Zermatt, Schweiz", "", "Börse", None, vec![]),
    ] {
        save(
            &mut db,
            None,
            Fields {
                code: code.into(),
                mineral: mineral.into(),
                place: place.into(),
                companions: companions.into(),
                kind: "Kauf".into(),
                source: source.into(),
                price: "20.-".into(),
                cents,
                currency: "EUR".into(),
                ..Default::default()
            },
            false,
            &photos,
        )?;
    }
    db.execute_batch(
        r#"UPDATE place SET lat=48.38,lon=8.24,atlas_url='https://www.mineralienatlas.de/?l=1'
           WHERE name LIKE 'Clara%';
           UPDATE specimen SET original='{"Wert DM":"geheim"}';"#,
    )?;
    allow(&mut store, true, false)?;
    Ok((home, store))
}

#[test]
fn the_switch_applies_immediately_and_never_creates_a_collection() -> Result<()> {
    let home = tempdir()?;
    let mut client = Client::start(home.path())?;
    let tools = client.request("tools/list", json!({}))?;
    let tools = tools["tools"].as_array().unwrap();
    assert_eq!(tools.len(), 5);
    for tool in tools {
        assert_eq!(tool["annotations"]["readOnlyHint"], true, "{tool}");
        let name = tool["name"].as_str().unwrap();
        let arguments = match name {
            "list_values" => json!({"field": "mineral"}),
            "get_specimen" => json!({"id": 1}),
            "get_photo" => json!({"photo_id": 1}),
            _ => json!({}),
        };
        let error = client.content(name, arguments).unwrap_err();
        assert!(error.to_string().contains("turned off"), "{name}: {error}");
    }
    let folder = folder(home.path());
    assert!(!folder.exists());

    // Freigabe ohne lesbare Datenbank. Der Pfad mit dem Benutzernamen bleibt im Programm.
    fs::create_dir_all(&folder)?;
    fs::write(folder.join("KI-Zugriff.erlaubt"), [])?;
    let error = client.call("collection_overview", json!({})).unwrap_err();
    let error = error.to_string();
    assert!(error.contains("start Crystal journey once"), "{error}");
    assert!(!error.contains("de.mineraldb.sammlung"), "{error}");
    assert!(!folder.join("Mineralien.sqlite").exists());
    fs::remove_file(folder.join("KI-Zugriff.erlaubt"))?;

    let mut store = Store::new(folder)?;
    assert_eq!(store.execute(Request::Meta)?["mcp"]["enabled"], false);
    allow(&mut store, true, false)?;
    let meta = store.execute(Request::Meta)?;
    assert_eq!(meta["mcp"]["enabled"], true);
    assert_eq!(meta["mcp"]["acquisition"], false);
    assert_eq!(
        client.call("collection_overview", json!({}))?["specimens"],
        0
    );
    allow(&mut store, false, true)?;
    assert!(client.call("collection_overview", json!({})).is_err());
    Ok(())
}

#[test]
fn searches_combine_filters_and_page_through_all_matches() -> Result<()> {
    let (home, _store) = collection()?;
    let mut client = Client::start(home.path())?;
    let all = client.call("collection_overview", json!({}))?;
    for (key, value) in [
        ("specimens", 3),
        ("specimens_with_photos", 1),
        ("minerals", 2),
        ("countries", 2),
        ("localities", 3),
    ] {
        assert_eq!(all[key], value, "{key}");
    }
    assert_eq!(
        all["most_common_minerals"][0],
        json!({"name": "Fluorit", "specimens": 2})
    );
    assert_eq!(client.codes(json!({}))?, ["A2", "A10", "B1"]);
    assert_eq!(
        client.codes(json!({"query": "fluor clara"}))?,
        ["A2", "A10"]
    );
    assert_eq!(client.codes(json!({"locality": "GRUBE clara"}))?, ["A10"]);
    assert_eq!(
        client.codes(
            json!({"mineral": "Fluorit", "companions": "baryt", "country": "Deutschland"})
        )?,
        ["A2"]
    );
    assert_eq!(client.codes(json!({"with_photo": true}))?, ["A2"]);
    assert!(client
        .codes(json!({"locality": "Clara", "mineral": "Quarz"}))?
        .is_empty());
    assert_eq!(
        client.codes(json!({"sort": "code", "descending": true}))?,
        ["B1", "A10", "A2"]
    );
    let page = client.call("search_specimens", json!({"limit": 1, "offset": 1}))?;
    assert_eq!(page["total"], 3);
    assert_eq!(page["specimens"].as_array().unwrap().len(), 1);
    assert_eq!(page["specimens"][0]["code"], "A10");
    // Ein unbekannter Filter darf nicht still alle Stufen liefern.
    assert!(client.codes(json!({"place": "Clara"})).is_err());
    let names = client.call(
        "list_values",
        json!({"field": "locality", "contains": "clara", "limit": 1}),
    )?;
    assert_eq!(names["total"], 2);
    assert_eq!(names["values"].as_array().unwrap().len(), 1);
    Ok(())
}

#[test]
fn results_are_capped() -> Result<()> {
    let (home, _store) = collection()?;
    let mut db = open(&folder(home.path()).join("Mineralien.sqlite"))?;
    let tx = db.transaction()?;
    for n in 0..250 {
        let fields = Fields {
            code: format!("C{n}"),
            mineral: format!("Mineral {n}"),
            currency: "EUR".into(),
            ..Default::default()
        };
        write(&tx, None, &fields, false, None)?;
    }
    tx.commit()?;
    let mut client = Client::start(home.path())?;
    for (limit, expected) in [(json!({}), 25), (json!({"limit": 5000}), 100)] {
        let found = client.call("search_specimens", limit)?;
        assert_eq!(found["total"], 253);
        assert_eq!(found["specimens"].as_array().unwrap().len(), expected);
    }
    let names = client.call("list_values", json!({"field": "mineral", "limit": 5000}))?;
    assert_eq!(names["total"], 252);
    assert_eq!(names["values"].as_array().unwrap().len(), 200);
    Ok(())
}

#[test]
fn acquisition_and_value_need_their_own_switch() -> Result<()> {
    let (home, mut store) = collection()?;
    let mut client = Client::start(home.path())?;
    for id in 1..=3 {
        let text = client.call("get_specimen", json!({"id": id}))?.to_string();
        for secret in ["Kauf", "Müller", "Börse", "20.-", "value", "EUR", "geheim"] {
            assert!(!text.contains(secret), "{secret}: {text}");
        }
    }
    let list = client.call("search_specimens", json!({}))?.to_string();
    assert!(!list.contains("Kauf") && !list.contains("value"), "{list}");
    // Auch der Treffer selbst oder die Reihenfolge dürften den Erwerb nicht verraten.
    assert!(client.codes(json!({"query": "Müller"}))?.is_empty());
    assert!(client.codes(json!({"query": "Fluorit kauf"}))?.is_empty());
    assert!(client
        .codes(json!({"query": "Fluorit -Müller"}))?
        .is_empty());
    assert!(client.codes(json!({"sort": "value"})).is_err());

    allow(&mut store, true, true)?;
    assert_eq!(client.codes(json!({"query": "Müller"}))?, ["A10"]);
    assert_eq!(
        client.codes(json!({"sort": "value", "descending": true}))?,
        ["A2", "A10", "B1"]
    );
    let shared = client.call("get_specimen", json!({"id": 1}))?;
    for (key, value) in [
        ("acquisition", json!("Kauf")),
        ("source", json!("Müller")),
        ("price", json!("20.-")),
        ("value", json!(12.5)),
        ("currency", json!("EUR")),
    ] {
        assert_eq!(shared[key], value, "{key}");
    }
    assert!(!shared.to_string().contains("geheim"));
    Ok(())
}

#[test]
fn photos_never_reveal_their_folder_and_respect_hidden_and_trash() -> Result<()> {
    let (home, mut store) = collection()?;
    let mut client = Client::start(home.path())?;
    let specimen = client.call("get_specimen", json!({"id": 2}))?;
    assert_eq!(specimen["coordinates"], json!({"lat": 48.38, "lon": 8.24}));
    assert_eq!(
        specimen["mineralienatlas_url"],
        "https://www.mineralienatlas.de/?l=1"
    );
    assert_eq!(specimen["photos"][0]["file_name"], "A2 Fluorit.png");
    assert!(!specimen.to_string().contains("de.mineraldb.sammlung"));
    let photo = json!({"photo_id": specimen["photos"][0]["photo_id"]});
    let image = client.content("get_photo", photo.clone())?;
    assert_eq!(image["type"], "image");
    assert_eq!(image["mimeType"], "image/jpeg");
    // „/9j/“ ist der Anfang jeder JPEG-Datei in Base64.
    assert!(image["data"].as_str().unwrap().starts_with("/9j/"));

    let hide = |hidden| Request::SetPhoto {
        id: 1,
        favorite: None,
        hidden: Some(hidden),
    };
    store.execute(hide(true))?;
    store.execute(Request::ShowHidden { show: true })?;
    assert!(client.content("get_photo", photo.clone()).is_err());
    assert!(client.codes(json!({"with_photo": true}))?.is_empty());
    let hidden = client.call("get_specimen", json!({"id": 2}))?;
    assert!(hidden["photos"].is_null() && hidden["photo_id"].is_null());

    store.execute(hide(false))?;
    store.execute(Request::MoveToTrash { id: 2 })?;
    assert!(client.content("get_photo", photo).is_err());
    assert!(client.call("get_specimen", json!({"id": 2})).is_err());
    assert_eq!(client.codes(json!({"query": "fluorit"}))?, ["A10"]);
    Ok(())
}

#[test]
fn reading_leaves_the_database_untouched() -> Result<()> {
    let (home, _store) = collection()?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    let live = open(&path)?;
    trash::move_to_trash(&live, 3)?;
    live.execute("UPDATE trash SET expires_at=1", [])?;
    let before = fs::read(&path)?;
    let db = open_read_only(&path)?;
    assert_eq!(find(&db, Filter::default())?, [2, 1]);
    assert!(db.execute("DELETE FROM specimen", []).is_err());
    assert_eq!(fs::read(&path)?, before);
    // Eine ältere Datenbank aktualisiert nur die App selbst.
    live.execute_batch("PRAGMA user_version=5")?;
    let mut client = Client::start(home.path())?;
    let error = client.call("collection_overview", json!({})).unwrap_err();
    assert!(error.to_string().contains("start Crystal journey once"));
    let version: i64 = live.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    assert_eq!(version, 5);
    assert!(open_read_only(&home.path().join("missing.sqlite")).is_err());
    assert!(!home.path().join("missing.sqlite").exists());
    Ok(())
}

#[test]
fn saving_waits_for_a_running_query() -> Result<()> {
    let (home, _store) = collection()?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    let reader = open_read_only(&path)?;
    let mut app = open(&path)?;
    reader.execute_batch("BEGIN; SELECT count(*) FROM specimen;")?;
    let query = thread::spawn(move || {
        thread::sleep(Duration::from_millis(300));
        reader.execute_batch("COMMIT")
    });
    let start = Instant::now();
    let fields = Fields {
        code: "N1".into(),
        mineral: "Gold".into(),
        currency: "EUR".into(),
        ..Default::default()
    };
    save(&mut app, None, fields, false, &[])?;
    assert!(start.elapsed() >= Duration::from_millis(200));
    query.join().unwrap()?;
    Ok(())
}
