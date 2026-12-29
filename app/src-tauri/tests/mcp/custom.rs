use super::*;

fn share_custom(store: &mut Store, enabled: bool) -> Result<()> {
    ask(store, json!({"action":"allowMcp","customFields":enabled}))?;
    assert_eq!(
        store.execute(Request::Meta)?["mcp"]["customFields"],
        enabled
    );
    Ok(())
}

fn add_custom_fields(store: &mut Store) -> Result<()> {
    for (name, kind, unit) in [
        ("Gewicht", "number", "g"),
        ("Schrank", "text", ""),
        ("Notizen", "multiline", ""),
        ("Fundtag", "date", ""),
    ] {
        ask(
            store,
            json!({"action":"saveCustomField","name":name,"kind":kind,"unit":unit}),
        )?;
    }
    Ok(())
}

fn set_values(store: &mut Store, id: i64, values: Value) -> Result<()> {
    let fields = store.execute(Request::Detail { id })?["fields"].clone();
    ask(
        store,
        json!({"action":"save","id":id,"fields":fields,"paths":[],"confirmed":false,"customValues":values}),
    )?;
    Ok(())
}

#[test]
fn label_previews_and_print_proposals_cannot_request_local_fields() -> Result<()> {
    let (home, mut store) = collection()?;
    add_custom_fields(&mut store)?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    let custom = json!({"ids":[2],"separator":" · ","showName":true,"showUnit":true});
    assert!(client
        .call(
            "prepare_design",
            json!({
                "name":"Test","items":[{"field":"text","text":"","custom":custom}]
            })
        )
        .is_err());
    let draft = client.call(
        "prepare_design",
        json!({
            "name":"Test","specimen_id":1,
            "items":[{"field":"formula"},{"field":"text","text":"{Schrank} {custom:2} {Number}"}]
        }),
    )?;
    let show = json!({"design_id":draft["design_id"]});
    let baseline = label_png(&mut client, show.clone())?;
    set_values(&mut store, 1, json!({"2":"Hinterhaus Z9"}))?;
    ask(
        &mut store,
        json!({
            "action":"saveMineralEdit","key":"Q102151","name":"Fluorit",
            "values":{"formula":"SiO₂"},"note":"Private Quelle"
        }),
    )?;
    assert!(baseline == label_png(&mut client, show.clone())?);
    share_custom(&mut store, true)?;
    assert!(baseline == label_png(&mut client, show.clone())?);
    let response = client.call("get_specimen", json!({"id":1}))?.to_string();
    assert!(!response.contains("SiO₂") && !response.contains("Private Quelle"));
    share_custom(&mut store, false)?;
    for tool in ["show_design", "layout_print"] {
        assert!(client
            .content(
                tool,
                json!({"design_id":draft["design_id"],"field_ids":[2]})
            )
            .is_err());
    }
    client.call(
        "layout_print",
        json!({"design_id":draft["design_id"],"specimen_ids":[1]}),
    )?;
    let inbox = proposals(&mut store)?.0;
    for secret in ["Hinterhaus", "SiO₂", "Private Quelle"] {
        assert!(!inbox.to_string().contains(secret));
    }
    assert!(inbox[1]["print"]["rows"][0].get("customValues").is_none());
    Ok(())
}

#[test]
fn shared_custom_fields_are_independent_of_acquisition_and_trash() -> Result<()> {
    let (home, mut store) = collection()?;
    add_custom_fields(&mut store)?;
    let input = json!({"1":"12,50","2":"Hinterhaus Z9","3":"Weiß\nGlänzend","4":"2024-02-29"});
    set_values(&mut store, 1, input)?;
    set_values(&mut store, 3, json!({"2":"Papierkorb"}))?;
    store.execute(Request::MoveToTrash { id: 3 })?;
    let mut client = Client::start(home.path())?;
    let filter = |id, value: &str| json!({"custom_filters":[{"field_id":id,"value":value}]});
    let change = json!({"changes":[{"id":1,"custom_values":[{"field_id":1,"value":"23"}]}]});
    let meta = store.execute(Request::Meta)?;
    assert_eq!(meta["mcp"]["customFields"], false);
    assert_eq!(meta["customFields"][1]["count"], 2);
    for acquisition in [false, true] {
        allow(&mut store, "suggest", acquisition)?;
        for (tool, args) in [
            ("list_custom_fields", json!({})),
            ("search_specimens", filter(2, "Z9")),
            ("search_specimens", filter(99, "")),
            ("suggest_changes", change.clone()),
            (
                "suggest_changes",
                json!({"changes":[{"mineral":"Test","custom_values":[{"field_id":1,"value":"1"}]}]}),
            ),
        ] {
            let error = client.call(tool, args).unwrap_err().to_string();
            assert!(error.contains("does not share custom fields"), "{error}");
            assert!(!error.contains("Schrank") && !error.contains("Hinterhaus"));
        }
        assert_eq!(proposals(&mut store)?.1, json!([]));
        allow(&mut store, "read", acquisition)?;
        share_custom(&mut store, true)?;
        let page = client.call("list_custom_fields", json!({"limit":2,"offset":1}))?;
        assert_eq!(
            page,
            json!({"total":4,"offset":1,"fields":[
                {"id":2,"name":"Schrank","unit":"","kind":"text","specimens":1},
                {"id":3,"name":"Notizen","unit":"","kind":"multiline","specimens":1}
            ]})
        );
        assert_eq!(
            client.call("list_custom_fields", json!({}))?["fields"][0]["unit"],
            "g"
        );
        assert!(client
            .call("suggest_changes", change.clone())
            .unwrap_err()
            .to_string()
            .contains("reading only"));
        let specimen = client.call("get_specimen", json!({"id":1}))?;
        assert_eq!(
            specimen["custom_values"],
            json!({"1":"12.5","2":"Hinterhaus Z9","3":"Weiß\nGlänzend","4":"2024-02-29"})
        );
        assert_eq!(specimen.get("source").is_some(), acquisition);
        let mut combined = filter(1, "12,50");
        combined["locality_id"] = json!(1);
        combined["custom_filters"]
            .as_array_mut()
            .unwrap()
            .push(json!({"field_id":2,"value":"ERHAUS"}));
        let found = client.call("search_specimens", combined)?;
        assert_eq!(
            found["specimens"][0]["custom_values"],
            specimen["custom_values"]
        );
        assert_eq!(found["total"], 1);
        assert_eq!(client.codes(filter(4, "2024-02-29"))?, ["A10"]);
        assert_eq!(client.codes(filter(1, ""))?, ["A2"]);
        assert_eq!(
            client.codes(json!({"custom_filters":[{"field_id":1,"value":"","exclude":true}]}))?,
            ["A10"]
        );
        assert!(client.codes(filter(2, "Papierkorb"))?.is_empty());
        assert!(client.codes(filter(42, "")).is_err());
        assert!(client.codes(filter(4, "2025-02-29")).is_err());
        assert!(client.codes(filter(1, "12 g")).is_err());
        for q in [
            "Z9",
            "Hinterhaus",
            "Fluorit Hinterhaus",
            "12,5",
            "29.02.2024",
            "Glänzend",
        ] {
            assert_eq!(client.codes(json!({"query":q}))?, ["A10"], "{q}");
        }
        for sort in ["code", "relevance"] {
            for q in ["Müller", "Müller Hinterhaus", "Z9 ller", "Mü"] {
                let hits = client.call("search_specimens", json!({"query":q,"sort":sort}))?;
                assert_eq!(hits["total"], i64::from(acquisition), "{q} {sort}");
            }
        }
        allow(&mut store, "off", acquisition)?;
        assert!(client.call("list_custom_fields", json!({})).is_err());
        allow(&mut store, "read", acquisition)?;
        share_custom(&mut store, false)?;
        for q in ["Z9", "Hinterhaus", "Müller Hinterhaus", "12,5", "Glänzend"] {
            assert_eq!(
                client.call("search_specimens", json!({"query":q}))?["total"],
                0
            );
        }
        assert!(client
            .call("get_specimen", json!({"id":1}))?
            .get("custom_values")
            .is_none());
    }
    Ok(())
}

#[test]
fn custom_value_suggestions_are_typed_partial_and_atomic() -> Result<()> {
    let (home, mut store) = collection()?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    add_custom_fields(&mut store)?;
    set_values(
        &mut store,
        1,
        json!({"1":"0","2":"Behalten","4":"2023-04-10"}),
    )?;
    allow(&mut store, "suggest", false)?;
    share_custom(&mut store, true)?;
    let mut client = Client::start(home.path())?;
    let before = fs::read(&path)?;
    let change = json!({"id":1,"form":"Würfel","custom_values":[
        {"field_id":1,"value":"00012,50"},{"field_id":3,"value":"Erste\nZweite"},{"field_id":4,"value":""}
    ]});
    for bad in [
        json!([{"field_id":1,"value":"1 mm"}]),
        json!([{"field_id":1,"value":"1.001,2"}]),
        json!([{"field_id":1,"value":"1234567890123456"}]),
        json!([{"field_id":1,"value":false}]),
        json!([{"field_id":2,"value":"A\nB"}]),
        json!([{"field_id":3,"value":"x".repeat(32768)}]),
        json!([{"field_id":4,"value":"2025-02-29"}]),
        json!([{"field_id":88,"value":"A"}]),
        json!([{"field_id":1,"value":"1"},{"field_id":1,"value":"2"}]),
    ] {
        assert!(client
            .call(
                "suggest_changes",
                json!({"changes":[change,{"id":2,"custom_values":bad}]})
            )
            .is_err());
    }
    assert_eq!(
        client.call(
            "suggest_changes",
            json!({"changes":[{"id":1,"custom_values":[{"field_id":1,"value":"0,00"}]}]})
        )?["unchanged"],
        1
    );
    assert_eq!(proposals(&mut store)?.1, json!([]));
    let changes = json!({"changes":[change,{"mineral":"Gold","code":"X1","custom_values":[{"field_id":4,"value":"2024-02-29"}]}]});
    assert_eq!(
        client.call("suggest_changes", changes.clone())?["suggested"],
        2
    );
    let (list, names) = proposals(&mut store)?;
    assert_eq!(
        list[0]["custom"][0],
        json!({
            "field":{"id":1,"kind":"number","name":"Gewicht","unit":"g"},"before":"0","after":"12.5"
        })
    );
    assert_eq!(list[0]["custom"][2]["after"], "");
    assert!(!list.to_string().contains("Behalten"));
    ask(
        &mut store,
        json!({"action":"discardProposals","names":names}),
    )?;
    assert_eq!(fs::read(&path)?, before);
    client.call("suggest_changes", changes)?;
    let names = proposals(&mut store)?.1;
    assert_eq!(fs::read(&path)?, before);
    set_values(&mut store, 1, json!({"2":"Manuell"}))?;
    let db = open(&path)?;
    db.execute_batch(
        "CREATE TRIGGER fail_value BEFORE INSERT ON custom_value
        BEGIN SELECT RAISE(ABORT,'Schreibfehler'); END;",
    )?;
    assert!(accept(&mut store, &names, false).is_err());
    let unchanged = client.call("get_specimen", json!({"id":1}))?;
    assert!(unchanged.get("form").is_none());
    assert_eq!(unchanged["custom_values"]["1"], "0");
    assert_eq!(proposals(&mut store)?.1, names);
    db.execute_batch("DROP TRIGGER fail_value;")?;
    assert_eq!(accept(&mut store, &names, false)?["accepted"], 2);
    let saved = client.call("get_specimen", json!({"id":1}))?;
    assert_eq!(
        saved["custom_values"],
        json!({"1":"12.5","2":"Manuell","3":"Erste\nZweite"})
    );
    assert_eq!(saved["form"], "Würfel");
    assert_eq!(client.codes(json!({"query":"Zweite"}))?, ["A10"]);
    assert_eq!(client.codes(json!({"query":"29.02.2024"}))?, ["X1"]);
    assert_eq!(
        client.call("get_specimen", json!({"id":4}))?["custom_values"]["4"],
        "2024-02-29"
    );
    Ok(())
}

#[test]
fn changed_definitions_or_values_block_the_entire_specimen_proposal() -> Result<()> {
    let (home, mut store) = collection()?;
    add_custom_fields(&mut store)?;
    allow(&mut store, "suggest", false)?;
    share_custom(&mut store, true)?;
    let mut client = Client::start(home.path())?;
    let request = json!({"changes":[{"id":1,"form":"Kristall",
        "custom_values":[{"field_id":1,"value":"50"}]}]});
    client.call("suggest_changes", request.clone())?;
    let names = proposals(&mut store)?.1;
    set_values(&mut store, 1, json!({"1":"13"}))?;
    let blocked = json!({"accepted":0,"left":1});
    for confirmed in [false, true] {
        assert_eq!(accept(&mut store, &names, confirmed)?, blocked);
    }
    let item = &proposals(&mut store)?.0[0];
    assert_eq!(item["stale"], true);
    assert_eq!(item["custom"][0]["before"], "13");
    assert_eq!(item["custom"][0]["after"], "50");
    let current = client.call("get_specimen", json!({"id":1}))?;
    assert_eq!(current["custom_values"]["1"], "13");
    assert!(current.get("form").is_none());
    ask(
        &mut store,
        json!({"action":"discardProposals","names":names}),
    )?;

    client.call("suggest_changes", request.clone())?;
    let names = proposals(&mut store)?.1;
    for (name, unit) in [("Masse", "g"), ("Gewicht", "kg")] {
        assert_eq!(
            ask(
                &mut store,
                json!({"action":"saveCustomField","id":1,"name":name,
            "kind":"number","unit":unit,"confirmUnit":true})
            )?,
            1
        );
        let field = &client.call("list_custom_fields", json!({}))?["fields"][0];
        assert_eq!(field["id"], 1);
        assert_eq!(field["name"], name);
        assert_eq!(field["unit"], unit);
        assert!(proposals(&mut store)?.0[0]["error"].is_string());
        assert_eq!(accept(&mut store, &names, true)?, blocked);
    }
    ask(
        &mut store,
        json!({"action":"deleteCustomField","id":1,"count":1}),
    )?;
    let id = ask(
        &mut store,
        json!({"action":"saveCustomField","name":"Gewicht","kind":"number","unit":"g"}),
    )?;
    assert_ne!(id, 1);
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    assert!(client.call("suggest_changes", request).is_err());
    ask(
        &mut store,
        json!({"action":"discardProposals","names":names}),
    )?;
    let edit = json!({"changes":[{"id":1,"custom_values":[{"field_id":id,"value":"0"}]}]});
    client.call("suggest_changes", edit.clone())?;
    let names = proposals(&mut store)?.1;
    store.execute(Request::MoveToTrash { id: 1 })?;
    assert_eq!(accept(&mut store, &names, true)?, blocked);
    assert!(client.call("suggest_changes", edit).is_err());
    store.execute(Request::Recover { id: 1 })?;
    let before = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(accept(&mut store, &names, false)?["accepted"], 1);
    let mut after = store.execute(Request::Detail { id: 1 })?;
    assert_eq!(after["customValues"][id.to_string()], "0");
    after["customValues"] = json!({});
    assert_eq!(before, after);
    Ok(())
}

#[test]
fn a_purged_specimens_suggestion_can_never_reach_its_lookalike() -> Result<()> {
    let (home, mut store) = collection()?;
    add_custom_fields(&mut store)?;
    allow(&mut store, "suggest", false)?;
    share_custom(&mut store, true)?;
    let mut client = Client::start(home.path())?;
    client.call(
        "suggest_changes",
        json!({"changes":[{"id":3,"custom_values":[{"field_id":1,"value":"50"}]}]}),
    )?;
    let names = proposals(&mut store)?.1;
    store.execute(Request::MoveToTrash { id: 3 })?;
    let path = folder(home.path()).join("Mineralien.sqlite");
    let db = open(&path)?;
    db.execute("UPDATE trash SET expires_at=1", [])?;
    assert_eq!(trash::purge_expired(&db)?, 1);
    drop(db);

    let mut db = open(&path)?;
    let replacement = save(
        &mut db,
        None,
        Fields {
            code: "B1".into(),
            mineral: "Quarz".into(),
            place: "Salzburg, Österreich".into(),
            currency: "EUR".into(),
            ..Default::default()
        },
        false,
        &[],
    )?;
    assert_ne!(replacement, 3);
    for confirmed in [false, true] {
        assert_eq!(
            accept(&mut store, &names, confirmed)?,
            json!({"accepted":0,"left":1})
        );
    }
    assert_eq!(detail(&db, replacement)?["customValues"], json!({}));
    Ok(())
}

#[test]
fn restore_revokes_every_grant_and_archives_the_old_inbox() -> Result<()> {
    use crystal_journey::files;
    let (home, mut store) = collection()?;
    let root = folder(home.path());
    add_custom_fields(&mut store)?;
    allow(&mut store, "suggest", true)?;
    share_custom(&mut store, true)?;
    let mut client = Client::start(home.path())?;
    client.call(
        "suggest_changes",
        json!({"changes":[{"id":1,"custom_values":[{"field_id":1,"value":"50"}]}]}),
    )?;
    let names = proposals(&mut store)?.1;
    let mut db = open(&root.join("Mineralien.sqlite"))?;
    let invalid = home.path().join("invalid.sqlite");
    fs::write(&invalid, "Keine Datenbank")?;
    assert!(files::restore(&mut db, &invalid, &root).is_err());
    assert_eq!(proposals(&mut store)?.1, names);
    assert_eq!(client.call("list_custom_fields", json!({}))?["total"], 4);

    let (other, mut other_store) = collection()?;
    add_custom_fields(&mut other_store)?;
    set_values(&mut other_store, 1, json!({"2":"Privates Fach"}))?;
    let source = folder(other.path()).join("Mineralien.sqlite");
    let safety = files::restore(&mut db, &source, &root)?;
    let shared = store.execute(Request::Meta)?["mcp"].clone();
    assert_eq!(shared["access"], "off");
    assert_eq!(shared["acquisition"], false);
    assert_eq!(shared["customFields"], false);
    assert!(client
        .call("get_specimen", json!({"id":1}))
        .unwrap_err()
        .to_string()
        .contains("turned off"));
    assert_eq!(proposals(&mut store)?.1, json!([]));
    let archived = safety.with_extension("KI-Eingang");
    assert!(archived
        .join(format!("{}.json", names[0].as_str().unwrap()))
        .is_file());

    ask(&mut store, json!({"action":"allowMcp","access":"read"}))?;
    let specimen = client.call("get_specimen", json!({"id":1}))?;
    assert!(specimen.get("source").is_none());
    assert!(specimen.get("custom_values").is_none());
    assert_eq!(
        accept(&mut store, &names, true)?,
        json!({"accepted":0,"left":0})
    );
    assert_eq!(
        detail(&db, 1)?["customValues"],
        json!({"2":"Privates Fach"})
    );
    Ok(())
}

#[test]
fn old_proposals_without_stable_ids_cannot_be_confirmed() -> Result<()> {
    let (home, mut store) = collection()?;
    allow(&mut store, "suggest", false)?;
    let mut client = Client::start(home.path())?;
    client.call(
        "suggest_changes",
        json!({"changes":[{"id":3,"form":"Prisma"}]}),
    )?;
    let names = proposals(&mut store)?.1;
    let path = folder(home.path()).join(format!("KI-Eingang/{}.json", names[0].as_str().unwrap()));
    let mut entry: Value = serde_json::from_slice(&fs::read(&path)?)?;
    entry.as_object_mut().unwrap().remove("schema");
    fs::write(&path, serde_json::to_vec(&entry)?)?;
    assert!(proposals(&mut store)?.0[0]["error"]
        .as_str()
        .unwrap()
        .contains("zuordnen"));
    assert_eq!(
        accept(&mut store, &names, true)?,
        json!({"accepted":0,"left":1})
    );
    Ok(())
}
