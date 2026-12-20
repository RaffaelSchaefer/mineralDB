use anyhow::Result;
use crystal_journey::{catalog::Fields, Store};
use serde_json::{json, Value};
use tempfile::tempdir;

fn add(store: &mut Store, data: Value) -> Result<i64> {
    let mut fields = serde_json::to_value(Fields::default())?;
    fields["currency"] = json!("EUR");
    for (key, value) in data.as_object().unwrap() {
        fields[key] = value.clone();
    }
    let req = serde_json::from_value(json!({
        "action": "save", "fields": fields, "confirmed": false, "paths": []
    }))?;
    Ok(serde_json::from_value(store.execute(req)?)?)
}

fn suggestions(store: &mut Store, field: &str, context: Value, id: Option<i64>) -> Result<Value> {
    let req = serde_json::from_value(json!({
        "action": "suggestions", "field": field, "context": context, "id": id
    }))?;
    let mut rows: Vec<(String, usize, usize)> = serde_json::from_value(store.execute(req)?)?;
    // Die deutsche Sortierung übernimmt die Oberfläche. Hier zählen nur die Bewertungen.
    rows.sort_unstable();
    Ok(serde_json::to_value(rows)?)
}

#[test]
fn no_context_gives_no_frequency_advantage() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    for source in ["Zürich", "Zürich", "Aachen"] {
        add(&mut store, json!({"mineral": "Quarz", "source": source}))?;
    }
    assert_eq!(
        suggestions(&mut store, "source", json!({}), None)?,
        json!([["Aachen", 0, 0], ["Zürich", 0, 0]])
    );
    Ok(())
}

#[test]
fn only_the_best_matching_specimens_count_for_each_place() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    for (place, year) in [
        ("Clara", "2021"),
        ("Clara", "2021"),
        ("Clara", "2022"),
        ("Lengenbach", "2021"),
        ("Lengenbach", "2024"),
    ] {
        add(
            &mut store,
            json!({"mineral": "Quarz", "place": place, "year": year}),
        )?;
    }
    assert_eq!(
        suggestions(
            &mut store,
            "place",
            json!({"mineral": "quarz", "year": "2024"}),
            None
        )?,
        json!([["Clara", 2, 3], ["Lengenbach", 3, 1]])
    );
    Ok(())
}

#[test]
fn code_prefix_matches_only_at_the_start_and_skips_the_edited_specimen() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    let id = add(
        &mut store,
        json!({"mineral": "Amethyst", "code": "Q-Quarz-1-1-1"}),
    )?;
    add(
        &mut store,
        json!({"mineral": "Quarz", "code": "Q-Quarz-2-1-2"}),
    )?;
    add(
        &mut store,
        json!({"mineral": "Achat", "code": "Alt-Q-Quarz-2-1-2"}),
    )?;
    assert_eq!(
        suggestions(
            &mut store,
            "mineral",
            json!({"codePrefix": "q-quarz-"}),
            Some(id)
        )?,
        json!([["Quarz", 2, 1]])
    );
    Ok(())
}

#[test]
fn companions_are_individual_candidates_across_different_lists() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    for list in ["Calcit, Pyrit", " Pyrit ; Baryt ; ", ""] {
        add(&mut store, json!({"mineral": "Quarz", "companions": list}))?;
    }
    assert_eq!(
        suggestions(&mut store, "companions", json!({"mineral": "Quarz"}), None)?,
        json!([["Baryt", 2, 1], ["Calcit", 2, 1], ["Pyrit", 2, 2]])
    );
    Ok(())
}

#[test]
fn missing_place_preserves_matches_in_other_fields() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    add(
        &mut store,
        json!({"mineral": "Quarz", "source": "Börse", "kind": "Kauf"}),
    )?;
    assert_eq!(
        suggestions(
            &mut store,
            "source",
            json!({"mineral": "Quarz", "kind": "Kauf", "place": "Clara"}),
            None
        )?,
        json!([["Börse", 3, 1]])
    );
    assert_eq!(
        suggestions(&mut store, "place", json!({}), None)?,
        json!([])
    );
    Ok(())
}

#[test]
fn value_warning_needs_enough_history_and_resists_an_extreme_price() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    for _ in 0..19 {
        add(&mut store, json!({"mineral":"Fluorit", "cents":4500}))?;
    }
    add(&mut store, json!({"mineral":"Calcit", "cents":0}))?;
    assert!(store.execute(crystal_journey::Request::Meta)?["valueLimit"].is_null());
    add(&mut store, json!({"mineral":"Quarz", "cents":2_000_000}))?;
    assert_eq!(
        store.execute(crystal_journey::Request::Meta)?["valueLimit"],
        45_000.0
    );
    Ok(())
}

#[test]
fn duplicate_hint_names_the_other_specimen_only() -> Result<()> {
    let dir = tempdir()?;
    let mut store = Store::new(dir.path().into())?;
    let id = add(&mut store, json!({"code": "Mz-1", "mineral": "Fluorit"}))?;
    let mut lookup = |exclude| {
        store.execute(crystal_journey::Request::Duplicate {
            code: " mz-1 ".into(),
            id: exclude,
        })
    };
    assert!(lookup(Some(id))?.is_null());
    assert_eq!(lookup(None)?, "Fluorit");
    Ok(())
}
