use anyhow::Result;
use crystal_journey::{catalog::*, import};
use rusqlite::Connection;
use serde_json::json;
use std::path::Path;

fn collection() -> Result<Connection> {
    let mut db = open(Path::new(":memory:"))?;
    let tx = db.transaction()?;
    for (code, mineral, place, kind, companions) in [
        ("A-1", "Quecksilber", "", "", ""),
        ("A-2", "Gold", "Harz", "Kauf", "Quarz"),
        ("A-10", "Silber", "Rhein Main, Hessen", "Tausch", "Gold"),
        ("Hst-Ag-5 -1-1", "Silber", "Harz", "Eigenfund", ""),
        ("K-1", "Kupfer", "Main, Rhein", "Kauf", "Rhein"),
        ("K-2", "", "Zermatt, Schweiz", "", "Test \"OR\""),
    ] {
        write(
            &tx,
            None,
            &Fields {
                code: code.into(),
                mineral: mineral.into(),
                place: place.into(),
                kind: kind.into(),
                companions: companions.into(),
                currency: "EUR".into(),
                ..Default::default()
            },
            false,
            None,
        )?;
    }
    tx.execute_batch(
        "INSERT INTO photo(specimen_id, path) VALUES (2,'a.jpg'), (2,'b.jpg'), (4,'c.jpg')",
    )?;
    tx.commit()?;
    Ok(db)
}

fn search(
    db: &Connection,
    required: &[&str],
    include: &[&str],
    exclude: &[&str],
) -> Result<Vec<i64>> {
    let mut rules = Vec::new();
    for (values, exclude) in [(include, false), (exclude, true)] {
        for value in values {
            rules.push(json!({"field": "text", "value": value, "exclude": exclude}));
        }
    }
    find(
        db,
        serde_json::from_value(json!({
            "required": required, "rules": rules, "photos": false, "sort": "rank", "desc": false
        }))?,
    )
}

#[test]
fn required_words_alternatives_and_exclusions() -> Result<()> {
    let db = collection()?;
    let metals = &["Silber", "Gold"];
    assert_eq!(search(&db, metals, &[], &[])?, [3]);
    // Zwei Treffer im selben Datensatz zählen für die Relevanz, die ID bleibt eindeutig.
    assert_eq!(search(&db, &[], metals, &[])?, [3, 2, 4, 1]);
    assert_eq!(search(&db, &["Harz"], metals, &[])?, [2, 4]);
    assert_eq!(search(&db, &["Harz"], metals, &["Quarz"])?, [4]);
    assert_eq!(search(&db, &[], metals, &["Quarz", "Rhein Main"])?, [4, 1]);
    assert_eq!(search(&db, &[], &[], &["Quarz"])?, [1, 3, 4, 5, 6]);
    assert_eq!(search(&db, &[], &[], &["Rhein Main"])?, [1, 2, 4, 5, 6]);
    assert_eq!(search(&db, &[], &[], &["Rhein", "Main"])?, [1, 2, 4, 6]);
    Ok(())
}

#[test]
fn mixed_trigrams_short_terms_and_literals() -> Result<()> {
    let db = collection()?;
    let mixed = &["Ag", "Gold"];
    assert_eq!(search(&db, &[], mixed, &[])?, [4, 2, 3]);
    assert_eq!(search(&db, &["Harz"], mixed, &["Quarz"])?, [4]);
    assert_eq!(search(&db, &[], &[], mixed)?, [1, 5, 6]);
    assert_eq!(search(&db, &[], &[], &["Ag"])?, [1, 2, 3, 5, 6]);
    assert_eq!(search(&db, &["Hst-Ag-5 -1-1"], &[], &[])?, [4]);
    assert_eq!(search(&db, &[], &["Test \"OR\""], &[])?, [6]);
    assert!(search(&db, &[], &["\" OR Gold OR \""], &[])?.is_empty());
    assert!(search(&db, &["Silber Gold"], &[], &[])?.is_empty());
    assert!(search(&db, &[], &["Silber\u{1f}Gold"], &[]).is_err());
    Ok(())
}

#[test]
fn exact_values_missing_fields_and_place_ids() -> Result<()> {
    let db = collection()?;
    let query = |rules| find(&db, serde_json::from_value(json!({"rules": rules}))?);
    let mineral = json!({"field":"mineral", "value":"Silber"});
    let gold = json!({"field":"mineral", "value":"Gold"});
    let germany = json!({"field":"country", "value":"Deutschland"});
    let no_purchase = json!({"field":"kind", "value":"Kauf", "exclude":true});
    assert_eq!(query(json!([mineral]))?, [3, 4]);
    assert_eq!(query(json!([mineral, gold, germany, no_purchase]))?, [3, 4]);
    assert_eq!(
        query(json!([germany, {"field":"country","value":"Schweiz"}]))?,
        [2, 3, 4, 6]
    );
    assert_eq!(
        query(json!([{"field":"country","value":"Deutschland","exclude":true}]))?,
        [1, 5, 6]
    );
    assert_eq!(query(json!([{"field":"country","value":""}]))?, [1, 5]);
    assert_eq!(query(json!([{"field":"mineral","value":""}]))?, [6]);
    assert_eq!(
        query(json!([{"field":"kind","value":"","exclude":true}]))?,
        [2, 3, 4, 5]
    );
    let place_id = detail(&db, 2)?["placeId"].to_string();
    assert_eq!(query(json!([{"field":"place","value":place_id}]))?, [2, 4]);
    assert_eq!(
        query(json!([{"field":"place","value":place_id,"exclude":true}]))?,
        [1, 3, 5, 6]
    );
    assert_eq!(query(json!([{"field":"place","value":""}]))?, [1]);
    Ok(())
}

#[test]
fn last_sign_wins_and_manual_sort_survives() -> Result<()> {
    let db = collection()?;
    let silver = json!({"field":"text", "value":"Silber"});
    let minus = json!({"field":"text", "value":"SILBER", "exclude":true});
    let run = |filter| find(&db, serde_json::from_value(filter)?);
    assert_eq!(run(json!({"rules":[silver, minus]}))?, [2, 5, 6]);
    assert_eq!(
        run(json!({"rules":[minus, silver, silver], "sort":"rank"}))?,
        [3, 4, 1]
    );
    assert_eq!(
        run(json!({"rules":[silver], "sort":"code", "desc":true}))?,
        [4, 3, 1]
    );
    assert_eq!(run(json!({"rules":[silver], "photos":true}))?, [4]);
    assert_eq!(run(json!({"rules":[minus], "photos":true}))?, [2]);
    Ok(())
}

#[test]
fn local_search_counts() -> Result<()> {
    let path = Path::new("../../dataset/Mineraliensammlung 047 2026.ods");
    if !path.exists() {
        return Ok(());
    }
    let mut db = open(Path::new(":memory:"))?;
    import::read(path)?.import(&mut db, false, None)?;
    let metals = &["Silber", "Gold"];
    assert_eq!(search(&db, &[], &["Silber"], &[])?.len(), 1156);
    assert_eq!(search(&db, &[], metals, &[])?.len(), 1880);
    assert_eq!(search(&db, &[], metals, &["Quarz"])?.len(), 1759);
    assert_eq!(search(&db, metals, &[], &[])?.len(), 6);
    let exact = serde_json::from_value(json!({"rules":[
        {"field":"mineral","value":"Silber"}, {"field":"mineral","value":"Gold"},
        {"field":"country","value":"Deutschland","exclude":true}
    ]}))?;
    assert_eq!(find(&db, exact)?.len(), 475);
    Ok(())
}
