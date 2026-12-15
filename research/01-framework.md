# 01 – Framework-Wahl für die Mineraliensammlung (Stand: 14.12.2026)

## Empfehlung

**Primär: Tauri 2 (aktuell 2.13.1) + Svelte 5 + MapLibre GL JS 6 mit `pmtiles` + `rusqlite` im Rust-Backend.**
Tauri ist der einzige Kandidat, für den ich alle drei harten Anforderungen mit aktuellen Quellen belegen konnte:
- **Karte:** MapLibre bringt Clustering mit. Offline-Kacheln kommen per PMTiles über das Asset-Protokoll, das Range-Requests beherrscht.
- **Bildergalerie:** Die Webview lädt lokale Dateien über `convertFileSrc`.
- **Windows-Paket:** NSIS-Installer und Updater-Plugin.

Dazu kommt die Webview mit CSS-Gestaltung und Browser-Zoom. Rust bleibt für Datenbank, Thumbnails und Dateizugriff zuständig.

**Zweitplatz: Dioxus 0.7 (Desktop-/Webview-Renderer).**
Die Oberfläche wird in Rust geschrieben, die Optik entsteht mit CSS wie bei Tauri. Belegt ist:
- `document::eval` führt JavaScript aus, damit lässt sich MapLibre einbinden.
- Eigene Asset-Handler (`AssetHandlerRegistry`) können lokale Dateien ausliefern.

Range-Requests sind im Desktop-Protokoll nicht eingebaut (Quellcode v0.7.12). Für Offline-PMTiles muss man diese Logik also selbst schreiben oder Kacheln über das Rust-Crate `pmtiles` ausliefern. Zusätzliche Risiken sind die anstehenden Breaking Changes von 0.8 und der weniger erprobte Bündelungsweg.

**Nur falls gar kein JavaScript gewünscht ist: egui/eframe 0.38 + `walkers` 0.68.** `walkers` liest lokale `.pmtiles`-Dateien, und AccessKit ist in eframe standardmäßig aktiv. Die Optik ist aber zweckmäßig statt modern und erfüllt damit eine Anforderung nicht. Clustering muss man außerdem selbst bauen.

**Frontend für Tauri (meine Einschätzung):**
- **Svelte 5 (5.61.0):** wenig Boilerplate, kleine Bundles, gut für Formulare und Listen.
- **SolidJS (2.0.5):** ähnlich schlank, aber ein kleineres Ökosystem.
- **React:** größtes Ökosystem, aber mehr Ballast (Version nicht geprüft).
- **Leptos (0.8.23):** wäre „Rust bis ins UI“. MapLibre und Grid-Virtualisierung sind aber JS-Bibliotheken und bräuchten Interop. Damit fällt der Hauptvorteil weg.

Bewusst nicht gewählt:
- **GPUI Kit:** 1.0 erst seit heute, GPUI selbst noch 0.x, kein Karten-Widget.
- **Slint:** gutes UI, aber kein Karten-Widget gefunden.
- **iced, Makepad, Freya:** Reife bzw. Ökosystem zu dünn.

## Vergleichstabelle

| Kandidat | Version / Status (14.12.2026) | Bildraster | Karte (Clustering / offline) | SQLite | Optik / Barrierefreiheit | Paketierung Win/Mac | AI-Agenten* |
|---|---|---|---|---|---|---|---|
| **Tauri 2** + Svelte | 2.13.1 stabil; 3.0.0-alpha.7 parallel | Webview, `convertFileSrc`; Virtualisierung per JS-Bibliothek (unverifiziert, welche) | MapLibre GL JS 6.22: `cluster` im Style-Spec; PMTiles über `pmtiles://` + Range-fähiges Asset-Protokoll | rusqlite / sqlx / `tauri-plugin-sql` (sqlx 0.9, Migrationen) | CSS, Browser-Zoom; Screenreader-Qualität unverifiziert | NSIS-Cross-Build vom Mac (experimentell), MSI nur unter Windows, Updater-Plugin | sehr gut |
| **Dioxus** (Desktop) | 0.7.10 (crates.io), GitHub v0.7.12; 0.8-alpha.4 | Webview; Lazy-Loading/Virtualisierung unverifiziert | MapLibre über `eval` möglich; Range für PMTiles selbst bauen | rusqlite/sqlx direkt | CSS wie Tauri (unverifiziert im Detail) | `dx bundle` (unverifiziert) | mittel, API-Brüche zwischen Versionen |
| Slint | 1.19.1 stabil | `ListView` (Virtualisierung unverifiziert) | kein Karten-Widget gefunden | rusqlite/sqlx direkt | Fluent-Stil, Accessibility-Properties, `.po`-Übersetzungen | eigenes Installer-Tooling nötig | gut (offizielle AI-Plugins, 1.19.1) |
| egui/eframe | 0.38.0 stabil (0.x) | Texturverwaltung selbst (unverifiziert) | `walkers` 0.68: PMTiles lokal, Clustering nicht dokumentiert; `galileo` 0.2.1 + `galileo-egui` | rusqlite/sqlx direkt | AccessKit standardmäßig aktiv; Immediate-Mode-Optik | Installer selbst | gut |
| iced | 0.14.0 (Dez. 2025, seither kein Release) | unverifiziert | kein Karten-Widget gefunden | direkt | Accessibility upstream unverifiziert | selbst | mittel |
| GPUI / GPUI Kit (gpui-component) | GPUI 0.3.0; GPUI Kit 1.0.0 (14.12.2026) | virtuelle Listen in `gpui-base` | kein Karten-Widget; `gpui-webview` existiert, Karte darin unverifiziert | direkt | moderne Optik; Accessibility neu in 1.0; Deutsch unter 13 Sprachen unbestätigt | selbst | mittel, schnelle API-Änderungen |
| Makepad | Crate 1.0.0 (Mai 2025), Repo aktiv | unverifiziert | kein Karten-Widget gefunden | direkt | unverifiziert | `cargo-makepad` | schwach (Einschätzung) |
| Freya | 0.5.4 stabil, 0.6.0-alpha.5 | unverifiziert | kein Karten-Widget gefunden | direkt | unverifiziert | selbst | schwach (Einschätzung) |

\* Die Spalte „AI-Agenten“ ist meine Einschätzung. Ausnahme ist Slint, dort stützt sie sich auf den Changelog 1.19.1.

## Anmerkungen je Kriterium

**1. Reife.** Die Versionen habe ich über GitHub-Releases und crates.io geprüft.
- **Tauri 2** erscheint regelmäßig (2.13.0 am 28.11., 2.13.1 am 12.12.2026). Die 3.0-Alphas laufen parallel, eine Roadmap dazu habe ich nicht gefunden.
- **egui und Slint** veröffentlichen ebenfalls regelmäßig.
- **iced:** seit 0.14.0 (07.12.2025) kein Release mehr.
- **GPUI Kit:** Mit 1.0 ist die eigene API stabil. Das Projekt sagt aber selbst, dass GPUI 0.x bleibt.
- **Slint-Lizenz:** Die Royalty-free-Lizenz erlaubt proprietäre Desktop-Apps kostenlos.

**2. Bildraster.**
- **Tauri:** Das Asset-Protokoll liefert lokale Dateien direkt an die Webview. Es ist durch `assetProtocol.scope` begrenzt und beantwortet Range-Requests (`protocol/asset.rs`, v2.13.1).
- **Thumbnails:** Rust sollte sie beim Import einmalig erzeugen (z. B. 300 px), damit die Webview keine Originalfotos skaliert.
- **Viele Bilder:** Für Tausende Bilder braucht man ein virtualisiertes Raster und `loading="lazy"`.
- *Unverifiziert:* Leistungsdaten des Asset-Protokolls und konkrete Virtualisierungsbibliotheken.
- **Native Toolkits:** Dort müssen Dekodierung und Textur-Cache selbst gebaut werden (Einschätzung).

**3. Karte.**
- **MapLibre GL JS 6.22.0** unterstützt auf GeoJSON-Quellen `cluster`, `clusterRadius` und `clusterMaxZoom` (Style-Spec v8). Die Fundstellen lassen sich also direkt clustern.
- **Offline:** Die Kacheln kommen aus einer regionalen `.pmtiles`-Datei (`pmtiles extract`) über das `pmtiles`-Protokoll (npm 4.5.0).
- **Online-Kacheln** sind einfacher. Nutzungsbedingungen der Tile-Anbieter beachten (*unverifiziert*, nicht recherchiert).
- **Leaflet 1.9.4** ist die Alternative. Clustering geht dort nur per Plugin, und die Vektor-/PMTiles-Unterstützung ist *unverifiziert*.
- **MBTiles:** Für MapLibre und `walkers` habe ich keine Unterstützung gefunden (*unverifiziert*). Deshalb PMTiles verwenden.
- **`walkers`** bietet PMTiles und experimentelles Vektor-Rendering, Clustering ist nicht dokumentiert.
- **`galileo`:** seit Juli 2025 kein Release.
- **Slint, iced, Makepad, Freya:** kein Karten-Widget gefunden (nicht erschöpfend gesucht).

**4. SQLite.**
- **Volltextsuche:** `rusqlite` 0.44 mit Feature `bundled` kompiliert SQLite mit `SQLITE_ENABLE_FTS5` (Build-Skript von `libsqlite3-sys`). Damit funktioniert die Suche über Name, Fundort und Notizen.
- **Migrationen:** mit `rusqlite_migration` 2.9 oder `refinery` 0.10.
- **`tauri-plugin-sql` 2.7** basiert auf sqlx 0.9.1 und kann Migrationen ausführen, verlagert SQL aber ins Frontend. Besser: Datenbankzugriff in Rust-Commands kapseln.
- **Backup:** `VACUUM INTO` oder die Backup-API von rusqlite (*unverifiziert im Detail*), dazu eine Kopie des Bilderordners.

**5. Optik und Barrierefreiheit.**
- **Webview:** CSS-Gestaltung und Strg/Cmd-Plus-Zoom. Große Schrift lässt sich über eine CSS-Variable steuern.
- *Unverifiziert:* deutsche Silbentrennung (`hyphens: auto`) und die Screenreader-Qualität in WebView2 und WKWebView.
- **egui:** AccessKit ist standardmäßig aktiv.
- **Slint:** Accessibility-Properties und `.po`-Übersetzungen. Seit 1.19 wird „Bewegung reduzieren“ beachtet, allerdings nur unter Windows und Android.
- **GPUI Kit:** Accessibility gibt es erst seit 1.0.
- **Deutsche Texte** sind überall Handarbeit.

**6. Paketierung.**
- **Cross-Build:** Tauri baut vom Mac aus einen Windows-NSIS-Installer (`--runner cargo-xwin --target x86_64-pc-windows-msvc`). Die Doku nennt das experimentell, MSI braucht WiX unter Windows. Sicherer ist ein Windows-Runner bei GitHub Actions.
- **Windows unsigniert:** SmartScreen zeigt „Windows hat Ihren PC geschützt“ mit „Weitere Informationen → Trotzdem ausführen“. Smart App Control kann unsignierte Dateien ganz blockieren.
- **Signieren:** Azure Artifact Signing (früher Trusted Signing), laut Microsoft Basic 9,99 USD/Monat. Ob Privatpersonen sich qualifizieren, ist *unverifiziert*.
- **macOS ohne Notarisierung:** Der Nutzer muss einmalig über „Systemeinstellungen → Datenschutz & Sicherheit → Trotzdem öffnen“ freigeben. Das ist der Stand von Sequoia, für das aktuelle macOS *unverifiziert*.
- **Tauri-Updater:** Er verlangt zwingend eine eigene Update-Signatur, getrennt von der OS-Signatur.
- *Unverifiziert:* `tauri-action` erzeugt `latest.json` (nur Sekundärquelle), Bundle-Größen (keine Zahlen ermittelt) und das Installer-Tooling für native Toolkits.

**7. Entwicklungstempo und AI-Agenten.** Das meiste hier ist meine Einschätzung:
- **Svelte/TypeScript und Tauri-Commands** sind in Trainingsdaten sehr gut vertreten.
- **Native Rust-UIs mit häufigen Breaking Changes** (GPUI, Dioxus 0.7→0.8, Freya 0.5→0.6) verleiten Agenten zu veralteten APIs.
- **Slint** liefert seit 1.19.1 offizielle Agent-Skills und Plugins mit Rendering-Vorschau. Das ist belegt (Changelog).

## Offene Risiken

- **Tauri 3:** Die Alphas laufen bereits, ein späterer Umstieg kostet Migrationsaufwand. Einen Termin für die stabile Version habe ich nicht gefunden.
- **Windows ohne Signatur:** Jede neue Version löst die SmartScreen-Warnung aus. Smart App Control kann den Installer ganz blockieren, für einen nicht-technischen Nutzer ein echtes Hindernis. Entweder signieren oder Smart App Control auf dem Zielrechner prüfen.
- **Cross-Build vom Mac:** experimentell und nur für NSIS. Primär über GitHub Actions bauen.
- **Updater-Schlüssel:** Ohne den privaten Schlüssel lassen sich vermutlich keine Updates mehr signieren (*unverifiziert*). Den Schlüssel sicher aufbewahren.
- **Webview-Unterschiede:** WebView2 und WKWebView auf beiden Systemen testen (*unverifiziert*, wie groß die Unterschiede sind).
- **Offline-Karte:** Die Kombination PMTiles + MapLibre + Asset-Protokoll ist aus Code und Doku abgeleitet, nicht praktisch getestet. Fallback: eigenes URI-Scheme mit dem Rust-Crate `pmtiles` 0.28.1. Die Größe der Regionalextrakte prüfen.
- **Asset-Scope:** Wählt der Nutzer den Bilderordner zur Laufzeit, braucht es laut Community-Quelle `tauri-plugin-persisted-scope` (*unverifiziert*). Einfacher ist es, die Bilder in einen app-eigenen Ordner zu importieren.
- **Dioxus als Ausweichoption:** Die API ändert sich mit 0.8, und Range-Requests müssen selbst gebaut werden.

## Quellen (abgerufen 14.12.2026)

- Tauri Releases: https://github.com/tauri-apps/tauri/releases
- Tauri Windows-Installer / Cross-Compile: https://v2.tauri.app/distribute/windows-installer/
- Tauri Asset-Protokoll: https://v2.tauri.app/security/asset-protocol/ und https://github.com/tauri-apps/tauri/blob/tauri-v2.13.1/crates/tauri/src/protocol/asset.rs
- Tauri Updater: https://v2.tauri.app/plugin/updater/
- tauri-plugin-sql: https://github.com/tauri-apps/plugins-workspace/tree/v2/plugins/sql
- crates.io (tauri, dioxus, dioxus-desktop, slint, egui, eframe, iced, gpui, gpui-component, makepad-widgets, freya, walkers, galileo, rusqlite, sqlx, rusqlite_migration, refinery, pmtiles, leptos): https://crates.io/
- npm (svelte, solid-js, pmtiles, leaflet): https://www.npmjs.com/
- Dioxus Releases: https://github.com/DioxusLabs/dioxus/releases
- Dioxus Desktop-Quellcode (eval, Asset-Handler): https://github.com/DioxusLabs/dioxus/tree/v0.7.12/packages/desktop/src
- Slint Changelog: https://github.com/slint-ui/slint/blob/master/CHANGELOG.md
- Slint Lizenz: https://github.com/slint-ui/slint/blob/master/LICENSE.md
- Slint 1.9 (Übersetzungen): https://slint.dev/blog/slint-1.9-released
- egui Accessibility: https://github.com/emilk/egui/blob/main/docs/accessibility.md
- iced 0.14.0: https://github.com/iced-rs/iced/releases/tag/0.14.0
- GPUI Kit 1.0.0: https://github.com/longbridge/gpui-component/releases/tag/v1.0.0
- GPUI eigenes Repo: https://zed.dev/blog/gpui-own-repository
- Makepad: https://github.com/makepad/makepad
- Freya: https://github.com/marc2332/freya/releases
- walkers: https://github.com/podusowski/walkers
- galileo: https://github.com/galileo-map/galileo
- MapLibre GL JS Releases: https://github.com/maplibre/maplibre-gl-js/releases
- MapLibre Style-Spec v8 (cluster): https://github.com/maplibre/maplibre-style-spec/blob/main/src/reference/v8.json
- PMTiles mit MapLibre: https://docs.protomaps.com/pmtiles/maplibre
- libsqlite3-sys Build (FTS5): https://github.com/rusqlite/rusqlite/blob/master/libsqlite3-sys/build.rs
- SmartScreen-Reputation / Smart App Control: https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation
- Azure Artifact Signing: https://azure.microsoft.com/en-us/products/artifact-signing
- macOS, App von unbekanntem Entwickler: https://support.apple.com/ta-in/guide/mac-help/open-a-mac-app-from-an-unknown-developer-mh40616/15.0/mac/15.0
- Sequoia Gatekeeper: https://eclecticlight.co/2024/08/10/gatekeeper-and-notarization-in-sequoia/
