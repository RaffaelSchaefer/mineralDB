use super::*;

const CLARA: &str = "Grube Clara, Schwarzwald, Deutschland";
const ATLAS: &str = "https://www.mineralienatlas.de/?l=123";

#[test]
fn shared_locality_is_reviewed_once_and_reread_through_mcp() -> Result<()> {
    let (home, mut store) = collection()?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    let mut db = open(&path)?;
    // Zwei aktive Stufen am selben Fundort und eine dritte im Papierkorb.
    for code in ["A3", "Papierkorb"] {
        save(
            &mut db,
            None,
            Fields {
                code: code.into(),
                mineral: "Quarz".into(),
                place: CLARA.into(),
                currency: "EUR".into(),
                ..Default::default()
            },
            false,
            &[],
        )?;
    }
    store.execute(Request::MoveToTrash { id: 5 })?;
    let before = fs::read(&path)?;
    let mut client = Client::start(home.path())?;
    let missing = client.call(
        "search_localities",
        json!({"query":" CLARA ", "coordinates":"missing"}),
    )?;
    assert_eq!(missing["total"], 1);
    let place = &missing["localities"][0];
    assert_eq!(
        place,
        &json!({"id":1, "name":CLARA, "country":"Deutschland", "specimens":2,
        "coordinates":null, "position_source":null, "mineralienatlas_url":null})
    );
    let id = &place["id"];
    let get = json!({"id":id});
    assert_eq!(client.call("get_locality", get.clone())?, *place);
    assert_eq!(client.codes(json!({"locality_id":id}))?, ["A3", "A10"]);
    let found = client.call(
        "search_specimens",
        json!({"locality_id":id,"mineral":"Quarz"}),
    )?;
    assert_eq!(found["specimens"][0]["locality_id"], *id);
    assert_eq!(found["total"], 1);
    let present = client.call("search_localities", json!({"coordinates":"present"}))?;
    assert_eq!(present["total"], 1);
    let other = &present["localities"][0];
    assert_eq!(other["id"], 2);
    assert_eq!(
        other["mineralienatlas_url"],
        "https://www.mineralienatlas.de/?l=1"
    );
    assert_eq!(other["coordinates"], json!({"lat":48.38,"lon":8.24}));

    // Synthetische Testwerte, auch Null ist eine gültige Breite.
    let pair = json!({"lat":0.0,"lon":-123.45678901234567});
    let change = json!({"id":id,"expected_name":CLARA,"coordinates":pair});
    let error = client
        .call("suggest_locality_change", change.clone())
        .unwrap_err();
    assert!(error.to_string().contains("reading only"), "{error}");
    assert_eq!(proposals(&mut store)?.1, json!([]));
    allow(&mut store, "suggest", false)?;
    let response = client.call("suggest_locality_change", change.clone())?;
    assert_eq!(response["specimens"], 2);
    assert_eq!(response["suggested"], 1);
    let (list, names) = proposals(&mut store)?;
    assert_eq!(list.as_array().unwrap().len(), 1);
    let review = &list[0]["locality"];
    assert_eq!(review["before"], *place);
    assert_eq!(review["after"]["coordinates"], pair);
    assert_eq!(review["stale"], false);
    assert_eq!(client.call("get_locality", get.clone())?, *place);
    ask(
        &mut store,
        json!({"action":"discardProposals","names":names}),
    )?;
    assert_eq!(proposals(&mut store)?.1, json!([]));
    assert_eq!(fs::read(&path)?, before);

    client.call("suggest_locality_change", change)?;
    let names = proposals(&mut store)?.1;
    assert_eq!(
        accept(&mut store, &names, false)?,
        json!({"accepted":0,"left":1})
    );
    assert_eq!(fs::read(&path)?, before);
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 1);
    assert_eq!(proposals(&mut store)?.1, json!([]));
    assert_eq!(client.call("get_locality", get.clone())?, review["after"]);
    let meta = store.execute(Request::Meta)?;
    assert_eq!(meta["places"][0]["count"], 2);
    assert_eq!(meta["places"][0]["lon"], pair["lon"]);
    assert_eq!(
        client.call(
            "search_localities",
            json!({"query":"Clara","coordinates":"missing"})
        )?["total"],
        0
    );

    let corrected = json!({"lat":-90.0,"lon":180.0});
    client.call("suggest_locality_change",json!({"id":id,"expected_name":CLARA,
        "previous_coordinates":pair,"coordinates":corrected,"mineralienatlas_url":" https://mineralienatlas.de/?l=123 "}))?;
    let (list, names) = proposals(&mut store)?;
    assert_eq!(list[0]["locality"]["before"]["coordinates"], pair);
    assert_eq!(list[0]["locality"]["after"]["mineralienatlas_url"], ATLAS);
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 1);
    for specimen in [1, 4] {
        let detail = client.call("get_specimen", json!({"id":specimen}))?;
        assert_eq!(detail["locality_id"], *id);
        assert_eq!(detail["coordinates"], corrected);
        assert_eq!(detail["mineralienatlas_url"], ATLAS);
        assert!(detail.get("source").is_none());
    }
    assert_eq!(client.call("get_locality", json!({"id":2}))?, *other);
    // Die bisherige Stufenänderung ordnet weiterhin nur eine Stufe neu zu.
    client.call(
        "suggest_changes",
        json!({"changes":[{"id":4,"locality":other["name"]}]}),
    )?;
    let names = proposals(&mut store)?.1;
    assert_eq!(accept(&mut store, &names, false)?["accepted"], 1);
    assert_eq!(client.call("get_locality", get.clone())?["specimens"], 1);
    assert_eq!(client.codes(json!({"locality_id":2}))?, ["A2", "A3"]);
    assert_eq!(
        client.call("get_specimen", json!({"id":4}))?["coordinates"],
        other["coordinates"]
    );
    Ok(())
}

#[test]
fn localities_respect_access_trash_and_input_validation() -> Result<()> {
    let (home, mut store) = collection()?;
    let root = folder(home.path());
    let path = root.join("Mineralien.sqlite");
    let db = open(&path)?;
    db.execute("INSERT INTO place(name,country) VALUES('Verwaist','')", [])?;
    store.execute(Request::MoveToTrash { id: 3 })?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let before = fs::read(&path)?;
    let all = client.call("search_localities", json!({}))?;
    assert_eq!(all["total"], 2);
    for hidden in [
        "Müller",
        "20.-",
        "geheim",
        "Zermatt",
        "Verwaist",
        "de.mineraldb",
    ] {
        assert!(!all.to_string().contains(hidden), "{hidden}");
    }
    for (id, name) in [(3, "Zermatt, Schweiz"), (4, "Verwaist"), (99, "Unbekannt")] {
        assert!(client.call("get_locality", json!({"id":id})).is_err());
        assert!(client
            .call(
                "suggest_locality_change",
                json!({"id":id,"expected_name":name,
            "coordinates":{"lat":1,"lon":2}})
            )
            .is_err());
    }
    let invalid = json!([
        {}, {"coordinates":{"lat":1}}, {"coordinates":{"lon":1}},
        {"coordinates":{"lat":null,"lon":1}}, {"coordinates":{"lat":91,"lon":0}},
        {"coordinates":{"lat":-90.1,"lon":0}}, {"coordinates":{"lat":0,"lon":-181}},
        {"coordinates":{"lat":0,"lon":180.1}}, {"coordinates":{"lat":1,"lon":2,"other":0}},
        {"coordinates":{"lat":1,"lon":2},"clear_coordinates":true},
        {"coordinates":{"lat":1,"lon":2},"expected_name":"Clara"},
        {"coordinates":{"lat":1,"lon":2},"source":"https://www.geonames.org/123"},
        {"coordinates":{"lat":1,"lon":2},"previous_coordinates":{"lat":1,"lon":2}},
        {"coordinates":{"lat":1,"lon":2},"mineralienatlas_url":"file:///tmp/privat"},
        {"clear_mineralienatlas_url":true,"mineralienatlas_url":ATLAS},
        {"clear_coordinates":true}, {"mineralienatlas_url":""},
        {"id":2,"expected_name":"Clara, Oberwolfach, Deutschland","coordinates":{"lat":1,"lon":2}},
    ]);
    for args in invalid.as_array().unwrap() {
        let mut input = json!({"id":1,"expected_name":CLARA});
        input
            .as_object_mut()
            .unwrap()
            .extend(args.as_object().unwrap().clone());
        assert!(
            client.call("suggest_locality_change", input).is_err(),
            "{args}"
        );
    }
    assert!(client
        .call("search_localities", json!({"coordinates":"unknown"}))
        .is_err());
    assert_eq!(proposals(&mut store)?.1, json!([]));

    let valid = json!({"id":1,"expected_name":CLARA,"coordinates":{"lat":1,"lon":2}});
    client.call("suggest_locality_change", valid.clone())?;
    let names = proposals(&mut store)?.1;
    let file = root
        .join("KI-Eingang")
        .join(format!("{}.json", names[0].as_str().unwrap()));
    let mut entry: Value = serde_json::from_slice(&fs::read(&file)?)?;
    entry["locality"]["change"]["coordinates"]["lat"] = json!(91);
    fs::write(file, serde_json::to_vec(&entry)?)?;
    assert!(proposals(&mut store)?.0[0]["error"].is_string());
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 0);
    allow(&mut store, "off", false)?;
    for (tool, input) in [
        ("search_localities", json!({})),
        ("get_locality", json!({"id":1})),
        ("suggest_locality_change", valid),
    ] {
        let error = client.call(tool, input).unwrap_err();
        assert!(error.to_string().contains("turned off"), "{error}");
    }
    assert_eq!(fs::read(&path)?, before);
    Ok(())
}

#[test]
fn stale_locality_suggestions_cannot_override_manual_edits_or_reused_ids() -> Result<()> {
    let (home, mut store) = collection()?;
    let db = open(&folder(home.path()).join("Mineralien.sqlite"))?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let change = json!({"id":1,"expected_name":CLARA,
        "coordinates":{"lat":1,"lon":2},"mineralienatlas_url":ATLAS});
    client.call("suggest_locality_change", change.clone())?;
    let (list, names) = proposals(&mut store)?;
    assert_eq!(list[0]["locality"]["stale"], false);
    // Nach der Vorschau, aber vor dem Klick wurde die Position manuell gesetzt.
    ask(
        &mut store,
        json!({"action":"locate","id":1,"lat":3,"lon":4}),
    )?;
    let blocked = json!({"accepted":0,"left":1});
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    let review = &proposals(&mut store)?.0[0]["locality"];
    assert_eq!(review["stale"], true);
    assert_eq!(
        review["before"]["coordinates"],
        json!({"lat":3.0,"lon":4.0})
    );
    assert_eq!(review["after"]["coordinates"], json!({"lat":1.0,"lon":2.0}));
    assert!(client.call("get_locality", json!({"id":1}))?["mineralienatlas_url"].is_null());
    assert!(client.call("suggest_locality_change", change).is_err());
    // Dasselbe bei einem inzwischen bearbeiteten Link. Kein Teil darf durchrutschen.
    ask(
        &mut store,
        json!({"action":"locate","id":1,"lat":null,"lon":null}),
    )?;
    ask(
        &mut store,
        json!({"action":"setAtlasUrl","id":1,"url":"https://mineralienatlas.de/?l=77"}),
    )?;
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    let today = client.call("get_locality", json!({"id":1}))?;
    assert!(today["coordinates"].is_null());
    assert_eq!(
        today["mineralienatlas_url"],
        "https://www.mineralienatlas.de/?l=77"
    );
    ask(
        &mut store,
        json!({"action":"setAtlasUrl","id":1,"url":null}),
    )?;
    // Auch nach Wiederherstellung einer anderen Sammlung reicht die ID alleine nicht aus.
    db.execute("UPDATE place SET name='Anderer Ort' WHERE id=1", [])?;
    assert!(proposals(&mut store)?.0[0]["error"].is_string());
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    db.execute("UPDATE place SET name=? WHERE id=1", [CLARA])?;
    db.execute("UPDATE specimen SET place_id=1 WHERE id=3", [])?;
    assert_eq!(proposals(&mut store)?.0[0]["locality"]["stale"], true);
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    for id in [1, 3] {
        store.execute(Request::MoveToTrash { id })?;
    }
    assert!(proposals(&mut store)?.0[0]["error"].is_string());
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    assert_eq!(proposals(&mut store)?.1, names);
    assert!(client.call("get_locality", json!({"id":1})).is_err());
    Ok(())
}

#[test]
fn exchanging_specimens_blocks_a_shared_change_even_when_the_count_is_unchanged() -> Result<()> {
    let (home, mut store) = collection()?;
    let move_to = |store: &mut Store, id, place: &str| -> Result<()> {
        let mut fields = store.execute(Request::Detail { id })?["fields"].clone();
        fields["place"] = json!(place);
        ask(
            store,
            json!({"action":"save","id":id,"fields":fields,"confirmed":false,"paths":[]}),
        )?;
        Ok(())
    };
    move_to(&mut store, 3, CLARA)?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let change = json!({"id":1,"expected_name":CLARA,
        "coordinates":{"lat":1,"lon":2},"mineralienatlas_url":ATLAS});
    let before = client.call("get_locality", json!({"id":1}))?;
    assert_eq!(before["specimens"], 2);
    client.call("suggest_locality_change", change.clone())?;
    let (list, names) = proposals(&mut store)?;
    assert_eq!(list[0]["locality"]["stale"], false);
    assert_eq!(client.codes(json!({"locality_id":1}))?, ["A10", "B1"]);

    // Nach der Vorschau gehört A2 statt B1 zum Fundort. Der Zähler bleibt bei zwei.
    move_to(&mut store, 3, "Zermatt, Schweiz")?;
    move_to(&mut store, 2, CLARA)?;
    assert_eq!(client.codes(json!({"locality_id":1}))?, ["A2", "A10"]);
    assert_eq!(
        accept(&mut store, &names, true)?,
        json!({"accepted":0,"left":1})
    );
    let (list, waiting) = proposals(&mut store)?;
    assert_eq!(waiting, names);
    assert_eq!(list[0]["locality"]["stale"], true);
    assert_eq!(list[0]["locality"]["before"], before);
    assert_eq!(client.call("get_locality", json!({"id":1}))?, before);

    // Ein neuer Vorschlag für die aktuelle Zuordnung ist wieder anwendbar.
    ask(
        &mut store,
        json!({"action":"discardProposals","names":names}),
    )?;
    client.call("suggest_locality_change", change)?;
    let names = proposals(&mut store)?.1;
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 1);
    Ok(())
}

#[test]
fn locality_suggestions_without_a_membership_snapshot_stay_blocked() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let change = json!({"id":1,"expected_name":CLARA,"mineralienatlas_url":ATLAS});
    let result = client.call("suggest_locality_change", change)?;
    let (list, names) = proposals(&mut store)?;
    assert!(result.get("members").is_none());
    assert!(list[0]["locality"].get("members").is_none());
    let file = folder(home.path())
        .join("KI-Eingang")
        .join(format!("{}.json", names[0].as_str().unwrap()));
    let mut entry: Value = serde_json::from_slice(&fs::read(&file)?)?;
    entry["locality"].as_object_mut().unwrap().remove("members");
    fs::write(file, serde_json::to_vec(&entry)?)?;
    assert_eq!(proposals(&mut store)?.0[0]["locality"]["stale"], true);
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 0);
    assert!(client.call("get_locality", json!({"id":1}))?["mineralienatlas_url"].is_null());
    Ok(())
}

#[test]
fn locality_corrections_preserve_unrelated_fields_and_detach_only_the_edited_match() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let source = "https://www.geonames.org/123";
    ask(
        &mut store,
        json!({"action":"applyLocations","locations":[
            {"id":1,"name":CLARA,"lat":11,"lon":22,"kind":"locality","source":source},
            {"id":3,"name":"Zermatt, Schweiz","lat":11,"lon":22,"kind":"mine","source":source}
        ]}),
    )?;
    let get = json!({"id":1});
    let saved = client.call("get_locality", get.clone())?;
    assert_eq!(
        saved["position_source"],
        json!({"url":source,"kind":"locality","undoable":true})
    );
    assert_eq!(
        client.call("get_specimen", get.clone())?["position_source"],
        saved["position_source"]
    );
    assert_eq!(
        client.call(
            "search_localities",
            json!({"coordinates":"present","query":"grube"})
        )?["localities"][0],
        saved
    );
    let link = json!({"id":1,"expected_name":CLARA,"mineralienatlas_url":ATLAS});
    client.call("suggest_locality_change", link.clone())?;
    let pair = json!({"lat":-1.0,"lon":2.0});
    client.call(
        "suggest_locality_change",
        json!({"id":1,"expected_name":CLARA,
        "previous_coordinates":saved["coordinates"], "coordinates":pair}),
    )?;
    let names = proposals(&mut store)?.1;
    assert_eq!(
        accept(&mut store, &names, true)?,
        json!({"accepted":0,"left":2})
    );
    assert_eq!(accept(&mut store, &json!([names[0]]), true)?["accepted"], 1);
    let linked = client.call("get_locality", get.clone())?;
    assert_eq!(linked["position_source"], saved["position_source"]);
    assert_eq!(store.execute(Request::Meta)?["undoLocations"], 2);
    let review = &proposals(&mut store)?.0[0]["locality"];
    assert_eq!(review["before"], linked);
    assert_eq!(review["after"]["mineralienatlas_url"], ATLAS);
    assert!(review["after"]["position_source"].is_null());
    assert_eq!(accept(&mut store, &json!([names[1]]), true)?["accepted"], 1);
    assert_eq!(store.execute(Request::UndoLocations)?, 1);
    let corrected = client.call("get_locality", get.clone())?;
    assert_eq!(corrected["coordinates"], pair);
    assert_eq!(corrected["mineralienatlas_url"], ATLAS);
    assert!(corrected["position_source"].is_null());
    assert!(client.call("get_locality", json!({"id":3}))?["coordinates"].is_null());

    client.call(
        "suggest_locality_change",
        json!({"id":1,"expected_name":CLARA,
        "previous_coordinates":pair,"clear_coordinates":true,"clear_mineralienatlas_url":true}),
    )?;
    let names = proposals(&mut store)?.1;
    // Scheitert der zweite Schreibvorgang, bleiben Position und Vorschlag erhalten.
    let db = open(&folder(home.path()).join("Mineralien.sqlite"))?;
    db.execute_batch(
        "CREATE TRIGGER fail_link BEFORE UPDATE OF atlas_url ON place
        BEGIN SELECT RAISE(ABORT,'Schreibfehler'); END;",
    )?;
    assert!(accept(&mut store, &names, true).is_err());
    assert_eq!(client.call("get_locality", get.clone())?, corrected);
    assert_eq!(proposals(&mut store)?.1, names);
    db.execute_batch("DROP TRIGGER fail_link;")?;
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 1);
    let cleared = client.call("get_locality", get.clone())?;
    assert!(cleared["coordinates"].is_null() && cleared["mineralienatlas_url"].is_null());

    // Eine reine Linkänderung lässt auch eine neu hinzugekommene manuelle Position stehen.
    client.call("suggest_locality_change", link)?;
    ask(
        &mut store,
        json!({"action":"locate","id":1,"lat":5,"lon":6}),
    )?;
    let names = proposals(&mut store)?.1;
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 1);
    assert_eq!(
        client.call("get_locality", get)?["coordinates"],
        json!({"lat":5.0,"lon":6.0})
    );
    Ok(())
}

#[test]
fn manual_confirmation_of_an_automatic_position_blocks_a_pending_gps_correction() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    ask(
        &mut store,
        json!({"action":"applyLocations","locations":[
            {"id":1,"name":CLARA,"lat":11,"lon":22,"kind":"mine","source":"https://www.geonames.org/123"}
        ]}),
    )?;
    client.call(
        "suggest_locality_change",
        json!({"id":1,"expected_name":CLARA,
        "previous_coordinates":{"lat":11,"lon":22},"coordinates":{"lat":1,"lon":2}}),
    )?;
    let names = proposals(&mut store)?.1;
    ask(
        &mut store,
        json!({"action":"locate","id":1,"lat":11,"lon":22}),
    )?;
    assert_eq!(proposals(&mut store)?.0[0]["locality"]["stale"], true);
    assert_eq!(accept(&mut store, &names, true)?["accepted"], 0);
    let saved = client.call("get_locality", json!({"id":1}))?;
    assert!(saved["position_source"].is_null());
    assert_eq!(saved["coordinates"], json!({"lat":11.0,"lon":22.0}));
    Ok(())
}
