//! Spricht mit dem fertigen Programm wie ein KI-Assistent, über stdin und stdout.
// Nur hier lenkt die Umgebung den Datenordner um. Windows prüft scripts/test-mcp.mjs in der CI.
#![cfg(unix)]
use anyhow::{bail, Context, Result};
use crystal_journey::{catalog::*, trash, Request, Store};
use serde_json::{json, Value};
use std::{
    collections::HashSet,
    fs,
    io::{BufRead, BufReader, Lines, Write},
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use tempfile::{tempdir, TempDir};

#[path = "mcp/custom.rs"]
mod custom;
#[path = "mcp/html.rs"]
mod html;
#[path = "mcp/localities.rs"]
mod localities;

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

/// Schickt dieselben Anfragen wie die Oberfläche.
fn ask(store: &mut Store, request: Value) -> Result<Value> {
    store.execute(serde_json::from_value(request)?)
}

fn allow(store: &mut Store, access: &str, acquisition: bool) -> Result<()> {
    ask(
        store,
        json!({"action": "allowMcp", "access": access, "acquisition": acquisition}),
    )?;
    Ok(())
}

/// Offene Vorschläge und ihre Namen.
fn proposals(store: &mut Store) -> Result<(Value, Value)> {
    Ok((
        ask(store, json!({"action": "proposals"}))?,
        ask(store, json!({"action": "proposalNames"}))?,
    ))
}

fn accept(store: &mut Store, names: &Value, confirmed: bool) -> Result<Value> {
    ask(
        store,
        json!({"action": "acceptProposals", "names": names, "confirmed": confirmed}),
    )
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
    allow(&mut store, "read", false)?;
    Ok((home, store))
}

#[test]
fn the_switch_applies_immediately_and_never_creates_a_collection() -> Result<()> {
    let home = tempdir()?;
    let mut client = Client::start(home.path())?;
    let tools = client.request("tools/list", json!({}))?;
    let tools = tools["tools"].as_array().unwrap();
    assert_eq!(tools.len(), 16);
    for tool in tools {
        let name = tool["name"].as_str().unwrap();
        let hints = &tool["annotations"];
        assert_eq!(
            hints["readOnlyHint"],
            !matches!(
                name,
                "suggest_changes"
                    | "suggest_locality_change"
                    | "prepare_design"
                    | "layout_print"
                    | "export_html"
            ),
            "{tool}"
        );
        assert_ne!(hints["destructiveHint"], true, "{tool}");
        // Nicht jedes Programm löst Verweise auf oder versteht Typlisten mit „null“.
        for unsupported in ["$ref", "\"null\"", "nullable"] {
            assert!(!tool.to_string().contains(unsupported), "{tool}");
        }
        let arguments = match name {
            "list_values" => json!({"field": "mineral"}),
            "get_specimen" | "get_locality" => json!({"id": 1}),
            "suggest_locality_change" => {
                json!({"id":1, "expected_name":"Ort", "coordinates":{"lat":0,"lon":0}})
            }
            "get_photo" => json!({"photo_id": 1}),
            "preview_html_export" | "export_html" => json!({"specimen_ids": [1]}),
            "prepare_design" => json!({"name": "Fluorit"}),
            "suggest_changes" => json!({"changes": [{"mineral": "Gold"}]}),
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

    let mut store = Store::new(folder.clone())?;
    assert_eq!(store.execute(Request::Meta)?["mcp"]["access"], "off");
    for access in ["suggest", "read"] {
        allow(&mut store, access, false)?;
        let meta = store.execute(Request::Meta)?;
        assert_eq!(meta["mcp"]["access"], access);
        assert_eq!(meta["mcp"]["acquisition"], false);
    }
    assert_eq!(
        client.call("collection_overview", json!({}))?["specimens"],
        0
    );
    // Eine einzelne Freigabe lässt die andere stehen.
    allow(&mut store, "read", true)?;
    ask(
        &mut store,
        json!({"action": "allowMcp", "access": "suggest"}),
    )?;
    assert_eq!(store.execute(Request::Meta)?["mcp"]["acquisition"], true);
    ask(
        &mut store,
        json!({"action": "allowMcp", "acquisition": false}),
    )?;
    assert_eq!(store.execute(Request::Meta)?["mcp"]["access"], "suggest");
    allow(&mut store, "off", true)?;
    assert!(client.call("collection_overview", json!({})).is_err());
    // Eine halbe Änderung schaltet den Zugriff nicht ein.
    fs::create_dir(folder.join("KI-Vorschlag.erlaubt"))?;
    assert!(allow(&mut store, "suggest", true).is_err());
    assert_eq!(store.execute(Request::Meta)?["mcp"]["access"], "off");
    assert!(client.call("collection_overview", json!({})).is_err());
    Ok(())
}

#[test]
fn suggestions_change_nothing_until_the_user_accepts_them() -> Result<()> {
    let (home, mut store) = collection()?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    let mut client = Client::start(home.path())?;
    let changes = json!({"changes": [
        {"id": 1, "form": " Würfel, 4 cm\ngelb ", "companions": ""},
        {"id": 2, "mineral": "Fluorit", "form": null},
        {"mineral": "Azurit", "code": "N1", "locality": "Tsumeb, Namibia", "acquisition": "Kauf",
            "source": "Börse München", "year": "2024", "price": "20 €", "value": 25.5},
    ]});
    let before = fs::read(&path)?;
    let error = client.call("suggest_changes", changes.clone()).unwrap_err();
    assert!(error.to_string().contains("reading only"), "{error}");
    assert_eq!(proposals(&mut store)?, (json!([]), json!([])));

    allow(&mut store, "suggest", false)?;
    let answer = client.call("suggest_changes", changes)?;
    for (key, value) in [("suggested", 2), ("unchanged", 1), ("waiting", 2)] {
        assert_eq!(answer[key], value, "{key}");
    }
    assert_eq!(fs::read(&path)?, before);
    let (list, names) = proposals(&mut store)?;
    assert_eq!(names.as_array().unwrap().len(), 2);
    assert_eq!(list[0]["id"], 1);
    assert_eq!(list[0]["before"]["companions"], "Quarz");
    assert_eq!(list[0]["after"]["companions"], "");
    assert_eq!(list[0]["after"]["form"], "Würfel, 4 cm\ngelb");
    assert_eq!(list[1]["id"], Value::Null);
    assert_eq!(list[1]["name"], names[1]);

    // Was der Nutzer inzwischen an anderen Feldern geändert hat, bleibt erhalten.
    let mut fields = list[0]["before"].clone();
    fields["place"] = json!("Grube Clara, Oberwolfach, Deutschland");
    ask(
        &mut store,
        json!({"action": "save", "id": 1, "fields": fields, "confirmed": false, "paths": []}),
    )?;
    assert_eq!(
        accept(&mut store, &names, false)?,
        json!({"accepted": 2, "left": 0})
    );
    fields["companions"] = json!("");
    fields["form"] = json!("Würfel, 4 cm\ngelb");
    let saved = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(saved["fields"], fields);
    let new = store.execute(Request::Detail { id: 4 })?;
    assert_eq!(new["country"], "Namibia");
    assert_eq!(
        new["fields"],
        json!({"code": "N1", "mineral": "Azurit", "place": "Tsumeb, Namibia", "form": "",
            "companions": "", "kind": "Kauf", "source": "Börse München", "year": "2024",
            "price": "20 €", "cents": 2550, "currency": "EUR"})
    );
    // Ein Doppelklick legt die Stufe nicht zweimal an.
    assert_eq!(
        accept(&mut store, &names, true)?,
        json!({"accepted": 0, "left": 0})
    );
    assert_eq!(store.execute(Request::Meta)?["count"], 4);
    Ok(())
}

#[test]
fn a_failed_acceptance_can_be_repeated_without_a_second_specimen() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    client.call("suggest_changes", json!({"changes": [{"mineral": "Gold"}]}))?;
    let names = proposals(&mut store)?.1;
    let inbox = folder(home.path()).join("KI-Eingang");
    fs::set_permissions(&inbox, fs::Permissions::from_mode(0o500))?;
    assert!(accept(&mut store, &names, false).is_err());
    assert_eq!(store.execute(Request::Meta)?["count"], 3);
    fs::set_permissions(&inbox, fs::Permissions::from_mode(0o700))?;
    assert_eq!(
        accept(&mut store, &names, false)?,
        json!({"accepted": 1, "left": 0})
    );
    assert_eq!(store.execute(Request::Meta)?["count"], 4);
    assert_eq!(fs::read_dir(&inbox)?.count(), 0);
    Ok(())
}

#[test]
fn doubtful_suggestions_need_their_own_confirmation() -> Result<()> {
    let (home, mut store) = collection()?;
    let folder = folder(home.path());
    allow(&mut store, "suggest", false)?;
    Client::start(home.path())?.call(
        "suggest_changes",
        json!({"changes": [
            {"mineral": "Gold", "code": "a2"},
            {"id": 1, "form": "Würfel"},
            {"id": 2, "form": "Oktaeder"},
            {"id": 3, "form": "Kristall"},
        ]}),
    )?;
    // Die Nummer ist vergeben, eine Stufe trägt inzwischen dieses Feld, eine ein anderes Mineral.
    let db = open(&folder.join("Mineralien.sqlite"))?;
    db.execute_batch(
        "UPDATE specimen SET form='Zwilling' WHERE id=1;
         UPDATE specimen SET mineral='Baryt' WHERE id=2;",
    )?;
    store.execute(Request::MoveToTrash { id: 3 })?;
    // Fremde Dateien, die erst beim Speichern scheitern würden.
    let before = store.execute(Request::Detail { id: 1 })?["fields"].clone();
    for (name, field, value) in [("9-9-98", "currency", "DM"), ("9-9-99", "mineral", " ")] {
        let mut after = before.clone();
        after[field] = json!(value);
        fs::write(
            folder.join(format!("KI-Eingang/{name}.json")),
            json!({"id": 1, "before": before, "after": after}).to_string(),
        )?;
    }
    fs::write(folder.join("KI-Eingang/Notiz.json"), "{}")?;
    fs::write(folder.join("Notiz.json"), "{}")?;

    let (list, names) = proposals(&mut store)?;
    assert_eq!(names.as_array().unwrap().len(), 6);
    let warnings: Vec<_> = list
        .as_array()
        .unwrap()
        .iter()
        .map(|entry| {
            (
                entry["duplicate"].as_str(),
                entry["stale"].as_bool(),
                entry["error"].as_str(),
            )
        })
        .collect();
    assert_eq!(
        warnings,
        [
            (
                Some("Baryt, Clara, Oberwolfach, Deutschland"),
                Some(false),
                None
            ),
            (None, Some(true), None),
            (None, Some(true), None),
            (
                None,
                None,
                Some("Diese Stufe ist nicht mehr in deiner Sammlung.")
            ),
            (None, None, Some("Dieser Vorschlag ist nicht lesbar.")),
            (None, None, Some("Dieser Vorschlag ist nicht lesbar.")),
        ]
    );
    // Der Vergleich zeigt, was das Übernehmen heute überschreibt.
    assert_eq!(list[1]["before"]["form"], "Zwilling");
    assert_eq!(
        accept(&mut store, &names, false)?,
        json!({"accepted": 0, "left": 6})
    );
    // Es zählen nur die genannten Vorschläge, nicht alle offenen.
    assert_eq!(
        accept(&mut store, &json!([names[0]]), true)?,
        json!({"accepted": 1, "left": 0})
    );
    assert_eq!(
        accept(&mut store, &names, true)?,
        json!({"accepted": 2, "left": 3})
    );
    assert_eq!(
        store.execute(Request::Detail { id: 2 })?["fields"]["mineral"],
        "Baryt"
    );

    // Verwerfen löscht nur genannte Vorschläge und keine fremden Dateien.
    for (discarded, left) in [
        (
            json!([names[3], names[4], "Notiz", "../Notiz"]),
            json!([names[5]]),
        ),
        (json!([names[5]]), json!([])),
    ] {
        ask(
            &mut store,
            json!({"action": "discardProposals", "names": discarded}),
        )?;
        assert_eq!(proposals(&mut store)?.1, left);
    }
    assert!(folder.join("KI-Eingang/Notiz.json").is_file());
    assert!(folder.join("Notiz.json").is_file());
    Ok(())
}

#[test]
fn one_invalid_change_rejects_the_whole_call() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    for (invalid, reason) in [
        (json!({}), "mineral name"),
        (json!({"id": 1, "mineral": " "}), "mineral name"),
        (json!({"id": 99, "form": "Würfel"}), "no specimen"),
        (json!({"id": 1, "form": "a\u{1f}b"}), "control character"),
        (json!({"id": 1, "code": "A\nB"}), "line break"),
        (json!({"id": 1, "form": "x".repeat(2001)}), "2000"),
        (json!({"mineral": "Gold", "year": "24"}), "four-digit"),
        (
            json!({"mineral": "Gold", "acquisition": "Geschenk"}),
            "acquisition type",
        ),
        (json!({"mineral": "Gold", "value": -1}), "value"),
        (json!({"mineral": "Gold", "value": 1e300}), "value"),
        (
            json!({"mineral": "Gold", "place": "Clara"}),
            "unknown field",
        ),
        // Der Erwerb einer vorhandenen Stufe ist nicht freigegeben.
        (json!({"id": 1, "price": "30 €"}), "does not share"),
        (json!({"id": 1, "value": 12.5}), "does not share"),
    ] {
        let changes = json!({"changes": [{"id": 1, "form": "Würfel"}, invalid]});
        let error = client.call("suggest_changes", changes).unwrap_err();
        let error = error.to_string();
        assert!(error.contains(reason), "{reason}: {error}");
        for secret in ["20.-", "Müller", "12.5"] {
            assert!(!error.contains(secret), "{error}");
        }
    }
    for amount in [0, 51] {
        let changes = vec![json!({"mineral": "Gold"}); amount];
        assert!(client
            .call("suggest_changes", json!({"changes": changes}))
            .is_err());
    }
    assert_eq!(proposals(&mut store)?.1, json!([]));
    Ok(())
}

#[test]
fn accepting_changes_only_the_suggested_fields() -> Result<()> {
    let (home, mut store) = collection()?;
    // Alte Sammlungen stehen in DM. Ein neuer Wert bleibt in der Währung der Stufe, wie im Editor.
    open(&folder(home.path()).join("Mineralien.sqlite"))?
        .execute("UPDATE specimen SET currency='DM'", [])?;
    allow(&mut store, "suggest", true)?;
    let mut details = vec![
        store.execute(Request::Detail { id: 1 })?,
        store.execute(Request::Detail { id: 2 })?,
    ];
    Client::start(home.path())?.call(
        "suggest_changes",
        json!({"changes": [
            {"id": 1, "price": "30 €", "value": 0.29},
            {"id": 2, "form": "Oktaeder"},
        ]}),
    )?;
    let names = proposals(&mut store)?.1;
    assert_eq!(
        accept(&mut store, &names, false)?,
        json!({"accepted": 2, "left": 0})
    );
    details[0]["fields"]["price"] = json!("30 €");
    details[0]["fields"]["cents"] = json!(29);
    details[1]["fields"]["form"] = json!("Oktaeder");
    // Der Vergleich umfasst auch Währung, Foto und Originalzeile.
    assert_eq!(details[1]["photos"].as_array().unwrap().len(), 1);
    assert_eq!(details[1]["original"]["Wert DM"], "geheim");
    for (id, detail) in (1..).zip(details) {
        assert_eq!(store.execute(Request::Detail { id })?, detail);
    }
    Ok(())
}

#[test]
fn the_inbox_is_limited_and_never_reveals_its_folder() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let changes = json!({"changes": vec![json!({"mineral": "Gold"}); 50]});
    let inbox = folder(home.path()).join("KI-Eingang");
    fs::create_dir(&inbox)?;
    let mode = |mode| fs::set_permissions(&inbox, fs::Permissions::from_mode(mode));
    mode(0o500)?;
    let error = client.call("suggest_changes", changes.clone()).unwrap_err();
    assert!(error.to_string().contains("could not be stored"), "{error}");
    assert!(!error.to_string().contains("KI-Eingang"), "{error}");
    mode(0o700)?;
    for call in 1..=10 {
        let answer = client.call("suggest_changes", changes.clone())?;
        assert_eq!(answer["waiting"], call * 50);
    }
    let error = client.call("suggest_changes", changes).unwrap_err();
    assert!(error.to_string().contains("still waiting"), "{error}");
    assert_eq!(fs::read_dir(&inbox)?.count(), 500);
    // Aufrufe in derselben Millisekunde unterscheidet nur die letzte Zahl im Namen.
    let names = proposals(&mut store)?.1;
    let numbers: HashSet<_> = names
        .as_array()
        .unwrap()
        .iter()
        .map(|name| name.as_str().unwrap().rsplit('-').next())
        .collect();
    assert_eq!(numbers.len(), 500);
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
            place: format!("Teststätte {n:03}, Bayern"),
            currency: "EUR".into(),
            ..Default::default()
        };
        write(&tx, None, &fields, false, None)?;
    }
    tx.commit()?;
    db.execute(
        "INSERT INTO label_queue(specimen_id) SELECT id FROM specimen",
        [],
    )?;
    let mut client = Client::start(home.path())?;
    for (limit, expected) in [(json!({}), 25), (json!({"limit": 5000}), 100)] {
        for tool in ["search_specimens", "label_list"] {
            let found = client.call(tool, limit.clone())?;
            assert_eq!(found["total"], 253, "{tool}");
            assert_eq!(found["specimens"].as_array().unwrap().len(), expected);
        }
        let found = client.call("search_localities", limit)?;
        assert_eq!(found["total"], 253);
        assert_eq!(found["localities"].as_array().unwrap().len(), expected);
    }
    for (offset, size) in [(0, 100), (100, 100), (200, 50), (250, 0)] {
        let found = client.call(
            "search_localities",
            json!({"query":"STÄTTE","coordinates":"missing","limit":100,"offset":offset}),
        )?;
        assert_eq!(found["total"], 250);
        assert_eq!(found["offset"], offset);
        let page = found["localities"].as_array().unwrap();
        assert_eq!(page.len(), size);
        for (n, item) in (offset..).zip(page) {
            assert_eq!(item["name"], format!("Teststätte {n:03}, Bayern"));
            assert_eq!(item["country"], "Deutschland");
            assert!(item["coordinates"].is_null());
        }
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

    allow(&mut store, "read", true)?;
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
fn a_separator_in_the_source_keeps_the_acquisition_hidden() -> Result<()> {
    let (home, _store) = collection()?;
    let mut db = open(&folder(home.path()).join("Mineralien.sqlite"))?;
    save(
        &mut db,
        None,
        Fields {
            code: "C1".into(),
            mineral: "Gold".into(),
            source: "Händler\u{1f}Notiz".into(),
            currency: "EUR".into(),
            ..Default::default()
        },
        false,
        &[],
    )?;
    let mut client = Client::start(home.path())?;
    assert_eq!(client.codes(json!({"query": "Gold"}))?, ["C1"]);
    assert!(client.codes(json!({"query": "Händler"}))?.is_empty());
    Ok(())
}

#[test]
fn labels_are_readable_and_the_previous_owner_needs_the_acquisition_switch() -> Result<()> {
    let (home, mut store) = collection()?;
    let size = json!({"width": 40.5, "height": 30.0});
    ask(
        &mut store,
        json!({"action": "assignLabelSize", "ids": [1, 3], "size": size}),
    )?;
    ask(
        &mut store,
        json!({"action": "changeLabelQueue", "ids": [3, 1, 2], "remove": false}),
    )?;
    open(&folder(home.path()).join("Mineralien.sqlite"))?.execute(
        "UPDATE specimen_label SET provenance='ex. coll. Muster' WHERE specimen_id=1",
        [],
    )?;
    let mut client = Client::start(home.path())?;
    assert_eq!(
        client.call("label_list", json!({}))?,
        json!({"total": 3, "offset": 0, "specimens": [
            {"id": 3, "code": "B1", "mineral": "Quarz", "box_size_mm": size},
            {"id": 1, "code": "A10", "mineral": "Fluorit", "box_size_mm": size},
            {"id": 2, "code": "A2", "mineral": "Fluorit"},
        ]})
    );
    let page = client.call("label_list", json!({"limit": 1, "offset": 2}))?;
    assert_eq!(
        page["specimens"],
        json!([{"id": 2, "code": "A2", "mineral": "Fluorit"}])
    );
    let specimen = client.call("get_specimen", json!({"id": 1}))?;
    assert_eq!(specimen["box_size_mm"], size);
    assert!(!specimen.to_string().contains("Muster"), "{specimen}");
    let plain = client.call("get_specimen", json!({"id": 2}))?;
    assert!(plain.get("box_size_mm").is_none(), "{plain}");

    allow(&mut store, "read", true)?;
    let shared = client.call("get_specimen", json!({"id": 1}))?;
    assert_eq!(shared["previous_owner"], "ex. coll. Muster");
    let plain = client.call("get_specimen", json!({"id": 3}))?;
    assert!(plain.get("previous_owner").is_none(), "{plain}");

    ask(&mut store, json!({"action": "moveToTrash", "id": 3}))?;
    assert_eq!(client.call("label_list", json!({}))?["total"], 2);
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

fn label_png(client: &mut Client, arguments: Value) -> Result<Vec<u8>> {
    use base64::{prelude::BASE64_STANDARD, Engine};
    let image = client.content("show_design", arguments)?;
    assert_eq!(image["type"], "image");
    assert_eq!(image["mimeType"], "image/png");
    Ok(BASE64_STANDARD.decode(image["data"].as_str().context("missing preview")?)?)
}

#[test]
fn label_design_and_print_job_are_independent_suggestions() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    let mut client = Client::start(home.path())?;
    let old = client.call(
        "prepare_design",
        json!({"name":"Dosen","preset":"Kabinett"}),
    )?;
    store.execute_in(
        Request::AcceptProposals {
            names: vec![old["design_id"].as_str().unwrap().into()],
            confirmed: true,
        },
        crystal_journey::Language::En,
    )?;
    let mut library = store.execute(Request::LabelLibrary)?;
    let items = library["templates"][0]["design"]["items"]
        .as_array()
        .unwrap();
    assert!(items
        .iter()
        .any(|i| i["field"] == "caption" && i["text"] == "Mineral collection"));
    library["favorite"] = json!("saved:Dosen");
    library["unreadable"] = json!(["Alt"]);
    store.execute(Request::StoreLabelLibrary {
        document: library.clone(),
        migrate: false,
    })?;
    ask(
        &mut store,
        json!({"action":"assignLabelSize","ids":[3],"size":{"width":50,"height":30}}),
    )?;
    ask(
        &mut store,
        json!({"action":"changeLabelQueue","ids":[3,1],"remove":false}),
    )?;
    let queue = store.execute(Request::LabelQueue)?;
    let before = fs::read(&path)?;
    let draft = client.call("prepare_design", json!({
        "name":" Dosen ", "preset":"Leere Fläche", "specimen_id":3, "paper":"#fff7dd",
        "items":[{"field":"mineral","font":"Serif","bold":true,"box":{"x":5,"y":5,"w":90,"h":50}},
                 {"field":"text","text":"Nr. {Nummer}"},{"field":"qr"}]
    }))?;
    let id = &draft["design_id"];
    let png = label_png(&mut client, json!({"design_id":id}))?;
    let image = image::load_from_memory(&png)?.into_rgb8();
    assert_eq!(image.dimensions(), (800, 480));
    assert_eq!(image.get_pixel(0, 0).0, [255, 247, 221]);
    assert!(image.pixels().any(|p| p.0 == [0; 3]));

    let plan = client.call(
        "layout_print",
        json!({
            "design_id":id, "box_size_mm":{"width":40,"height":30}, "copies":2,
            "format":"A5","mode":"paper","marks":false,"margin_mm":8,"gap_mm":1
        }),
    )?;
    assert_eq!(plan["labels"], 4);
    assert_eq!(plan["pages"], 1);
    let slots = plan["first_page"].as_array().unwrap();
    assert_eq!(slots.len(), 4);
    for (slot, (specimen, width)) in slots.iter().zip([(3, 50), (3, 50), (1, 40), (1, 40)]) {
        assert_eq!(slot["specimen_id"], specimen);
        assert_eq!(slot["width"], width);
        assert_eq!(slot["height"], 30);
    }
    let (entries, names) = proposals(&mut store)?;
    assert_eq!(names, json!([id, plan["job_id"]]));
    let job = &entries[1]["print"];
    assert_eq!(job["rows"], queue);
    assert_eq!(job["layout"]["items"], entries[0]["design"]["items"]);
    assert_eq!(job["sheet"]["gapX"], 1);
    assert_eq!(job["sheet"]["left"], 8);
    assert_eq!(job["sheet"]["copies"], 2);
    assert_eq!(job["mode"], "paper");
    assert_eq!(job["marks"], false);
    for confirmed in [false, true] {
        assert_eq!(
            accept(&mut store, &names, confirmed)?,
            json!({"accepted":0,"left":2})
        );
    }
    assert_eq!(accept(&mut store, &json!([id]), false)?["accepted"], 0);
    assert_eq!(fs::read(&path)?, before);
    assert_eq!(accept(&mut store, &json!([id]), true)?["accepted"], 1);
    let saved = store.execute(Request::LabelLibrary)?;
    assert_eq!(saved["favorite"], library["favorite"]);
    assert_eq!(saved["unreadable"], library["unreadable"]);
    assert_eq!(saved["templates"][1], library["templates"][0]);
    let new = &saved["templates"][0];
    assert_eq!(new["name"], "Dosen 2");
    assert_eq!(new["sheet"]["width"], 50);
    assert_eq!(new["design"]["items"][1]["text"], "Nr. {Nummer}");
    assert!(!new.to_string().contains("specimen_id"));
    assert_eq!(
        accept(&mut store, &json!([plan["job_id"]]), true)?["accepted"],
        0
    );
    assert_eq!(proposals(&mut store)?.0, json!([entries[1]]));
    assert_eq!(store.execute(Request::LabelQueue)?, queue);
    Ok(())
}

#[test]
fn label_preview_filters_private_fields_before_expanding_placeholders() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let draft = client.call(
        "prepare_design",
        json!({
            "name":"Vorbesitz","specimen_id":1,
            "items":[{"field":"code"},{"field":"year"},{"field":"provenance"},
                     {"field":"text","text":"Sammlung {Previous owner}"}]
        }),
    )?;
    let show = json!({"design_id":draft["design_id"]});
    let baseline = label_png(&mut client, show.clone())?;
    let db = open(&folder(home.path()).join("Mineralien.sqlite"))?;
    db.execute("UPDATE specimen SET year='1994' WHERE id=1", [])?;
    allow(&mut store, "read", true)?;
    let year = label_png(&mut client, show.clone())?;
    assert!(year != baseline);
    db.execute(
        "INSERT INTO specimen_label(specimen_id,provenance) VALUES(1,'ex. coll. Muster')",
        [],
    )?;
    assert!(label_png(&mut client, show.clone())? != year);
    allow(&mut store, "read", false)?;
    assert!(label_png(&mut client, show.clone())? == baseline);
    assert!(!proposals(&mut store)?.0.to_string().contains("Muster"));
    store.execute(Request::MoveToTrash { id: 1 })?;
    let error = client.content("show_design", show).unwrap_err();
    assert!(
        error.to_string().contains("Specimen unavailable"),
        "{error}"
    );
    label_png(
        &mut client,
        json!({"design_id":draft["design_id"],"specimen_id":2}),
    )?;
    allow(&mut store, "off", false)?;
    assert!(client.content("show_design", json!({})).is_err());
    Ok(())
}

#[test]
fn label_defaults_work_in_read_mode_but_jobs_require_permission() -> Result<()> {
    let (home, mut store) = collection()?;
    let mut client = Client::start(home.path())?;
    let png = label_png(&mut client, json!({}))?;
    assert_eq!(
        image::load_from_memory(&png)?.into_rgb8().dimensions(),
        (800, 600)
    );
    for (tool, args) in [
        ("prepare_design", json!({"name":"Neu"})),
        ("layout_print", json!({"specimen_ids":[2]})),
    ] {
        let error = client.call(tool, args).unwrap_err();
        assert!(error.to_string().contains("reading only"), "{error}");
    }
    assert_eq!(proposals(&mut store)?.1, json!([]));
    allow(&mut store, "suggest", false)?;
    let job = client.call(
        "layout_print",
        json!({
            "specimen_ids":[2,1], "copies":2, "format":"A6", "box_size_mm":{"width":80,"height":120}
        }),
    )?;
    assert_eq!(job["pages"], 4);
    assert_eq!(job["first_page"].as_array().unwrap().len(), 1);
    assert_eq!(job["first_page"][0]["specimen_id"], 2);
    let job = &proposals(&mut store)?.0[0]["print"];
    assert_eq!(job["layout"]["design"]["preset"], "Sammlungsdose");
    assert_eq!(job["rows"][1]["id"], 1);
    assert_eq!(job["marks"], true);
    assert_eq!(store.execute(Request::LabelQueue)?, json!([]));
    Ok(())
}

#[test]
fn invalid_label_requests_leave_the_inbox_and_database_untouched() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    store.execute(Request::MoveToTrash { id: 3 })?;
    let root = folder(home.path());
    let path = root.join("Mineralien.sqlite");
    let before = fs::read(&path)?;
    let mut client = Client::start(home.path())?;
    let invalid = json!({
        "prepare_design": [
            {}, {"name":"  "}, {"name":"A","specimen_id":3},
            {"name":"B","logo":"file:///tmp/test"},
            {"name":"C","box_size_mm":{"width":0,"height":10}},
            {"name":"D","ink":"red"},
            {"name":"E","items":[{"field":"code"},{"field":"code"}]},
            {"name":"F","items":[{"field":"text"}]},
            {"name":"G","items":[{"field":"code","box":{"x":99,"y":1,"w":8,"h":10}}]},
            {"name":"H","items":[{"field":"source"}]}
        ],
        "layout_print": [
            {}, {"specimen_ids":[2,2]}, {"specimen_ids":[3]},
            {"specimen_ids":[1],"copies":101}, {"specimen_ids":[1],"margin_mm":200},
            {"specimen_ids":[2],"print":true}, {"specimen_ids":[2],"design_id":"../1"}
        ],
        "show_design": [{"specimen_id":3}, {"specimen_id":99}, {"path":"/tmp/test"}]
    });
    for (tool, cases) in invalid.as_object().unwrap() {
        for args in cases.as_array().unwrap() {
            assert!(
                client.content(tool, args.clone()).is_err(),
                "{tool}: {args}"
            );
        }
    }
    assert_eq!(proposals(&mut store)?.1, json!([]));

    // Selbst ein gültiger Entwurf darf nur aus dem Eingang gelesen werden.
    let draft = client.call("prepare_design", json!({"name":"Archiv"}))?;
    let id = draft["design_id"].as_str().unwrap();
    let inbox = root.join("KI-Eingang");
    fs::rename(inbox.join(format!("{id}.json")), root.join("1.json"))?;
    for n in 1..=500 {
        fs::write(inbox.join(format!("{n}.json")), b"{}")?;
    }
    std::os::unix::fs::symlink(root.join("1.json"), inbox.join("502.json"))?;
    for id in ["../1", "1", "501", "502"] {
        let error = client
            .content("show_design", json!({"design_id":id}))
            .unwrap_err();
        assert!(!error.to_string().contains("KI-Eingang"), "{error}");
    }
    for (tool, args) in [
        ("prepare_design", json!({"name":"Neu"})),
        ("layout_print", json!({"specimen_ids":[2]})),
    ] {
        let error = client.call(tool, args).unwrap_err();
        assert!(error.to_string().contains("still waiting"), "{error}");
    }
    assert_eq!(fs::read_dir(inbox)?.count(), 501);
    assert_eq!(fs::read(&path)?, before);
    Ok(())
}

#[test]
fn custom_fields_remain_private_even_when_acquisition_is_shared() -> Result<()> {
    let (home, mut store) = collection()?;
    let mut client = Client::start(home.path())?;
    let fields = ask(&mut store, json!({"action":"detail","id":1}))?["fields"].clone();
    ask(
        &mut store,
        json!({"action":"saveCustomField","name":"Tresorfach","kind":"text"}),
    )?;
    ask(
        &mut store,
        json!({
            "action":"save","fields":fields,"id":1,"paths":[],"confirmed":false,
            "customValues":{"1":"Hinterhaus Z9"}
        }),
    )?;
    let local =
        |store: &mut Store| ask(store, json!({"action":"find","filter":{"q":"Hinterhaus"}}));
    assert_eq!(local(&mut store)?, json!([1]));
    for access in [false, true] {
        allow(&mut store, "suggest", access)?;
        for q in ["Hinterhaus", "Z9", "Fluorit Hinterhaus"] {
            assert!(client.codes(json!({"query":q}))?.is_empty());
        }
        for response in [
            client.call("get_specimen", json!({"id":1}))?,
            client.call("search_specimens", json!({"query":"Fluorit"}))?,
        ] {
            for secret in ["Tresorfach", "Hinterhaus", "customValues"] {
                assert!(!response.to_string().contains(secret));
            }
        }
        assert!(client
            .codes(json!({"rules":[{"field":"custom:1","value":"Z9"}]}))
            .is_err());
    }
    client.call(
        "suggest_changes",
        json!({"changes":[{"id":1,"form":"Oktaeder"}]}),
    )?;
    let (list, names) = proposals(&mut store)?;
    assert!(!list.to_string().contains("Hinterhaus"));
    accept(&mut store, &names, false)?;
    assert_eq!(local(&mut store)?, json!([1]));
    let detail = ask(&mut store, json!({"action":"detail","id":1}))?;
    assert_eq!(detail["customValues"]["1"], "Hinterhaus Z9");
    assert_eq!(detail["fields"]["form"], "Oktaeder");
    Ok(())
}
