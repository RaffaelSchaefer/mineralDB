const menu = document.querySelector(".menu");
const header = menu.closest("header");
menu.hidden = false;
function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  menu.querySelector("path").setAttribute("d", open ? "M5 5l14 14M5 19 19 5" : "M3 8h18M3 16h18");
}

menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
document.addEventListener("click", (event) => {
  if (menu.getAttribute("aria-expanded") === "true" && !menu.contains(event.target)) setMenu(false);
});
header.addEventListener("focusout", (event) => {
  if (!header.contains(event.relatedTarget)) setMenu(false);
});
header.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});

const language = document.documentElement.lang;
const t = (de, en) => language === "en" ? en : de;

// Beim Sprachwechsel bleiben Abschnitt, App-Ansicht und Importschritt erhalten.
const switchLanguage = document.querySelector(".languages a:not([aria-current])");
function updateLanguageLink() {
  const target = new URL(switchLanguage.href);
  target.hash = location.hash;
  const section = document.getElementById(location.hash.slice(1));
  const selected = document.querySelector(".view input:checked");
  if (section?.matches(".tour, .view input") ||
      ((!location.hash || location.hash === "#start") && !selected.defaultChecked)) {
    target.hash = selected.id;
  }
  if (section?.matches("#import, .step input")) {
    target.hash = document.querySelector(".step input:checked").id;
  }
  switchLanguage.href = target;
}
function selectView() {
  const target = document.getElementById(location.hash.slice(1));
  if (target?.matches(".view input, .step input")) target.checked = true;
  const answer = target?.closest("details");
  if (answer) answer.open = true;
  updateLanguageLink();
}
selectView();
addEventListener("hashchange", selectView);
for (const group of document.querySelectorAll(".tour, .steps")) {
  group.addEventListener("change", updateLanguageLink);
}

// Formeln aus app/src/minerals.json, Bildnummern und Bildbreiten aus dem Mineralienatlas.
const minerals = [
  { file: "titanit", name: t("Titanit", "Titanite"), formula: "CaTiSiO₅", photo: "1706553199", width: 1.9,
    alt: t("Oranger Titanitkristall", "Orange titanite crystal") },
  { file: "mullit", name: t("Mullit", "Mullite"), formula: "3Al₂O₃·2SiO₂", photo: "1706553580", width: 4.5,
    alt: t("Violette, strahlenförmige Mullitkristalle", "Radiating violet mullite crystals") },
  { file: "wollastonit", name: t("Wollastonit", "Wollastonite"), formula: "CaSiO₃", photo: "1706553674", width: 2.3,
    alt: t("Langprismatische Wollastonitkristalle", "Long prismatic wollastonite crystals") },
  { file: "quarz", name: t("Quarz", "Quartz"), formula: "SiO₂", photo: "1735835454", width: 1,
    alt: t("Gebogene Quarzkristalle", "Curved quartz crystals") },
];
const viewer = document.querySelector("dialog");
const enlarged = viewer.querySelector("img");
const frame = viewer.querySelector(".photo-frame");
const zoom = viewer.querySelector("[aria-pressed]");
const title = viewer.querySelector(".viewer-actions span");
const copy = viewer.querySelector(".viewer-copy");
const credits = document.querySelector(".credits");
const tourLink = document.querySelector(".actions .secondary");
let active;
let photoIndex = 0;
let trigger;
function setZoom(original) {
  zoom.setAttribute("aria-pressed", String(original));
  enlarged.classList.toggle("original", original);
  if (original) {
    frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
    frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
  }
}

function setTitle(name, position, total) {
  const counter = document.createElement("small");
  counter.textContent = position + " / " + total;
  title.replaceChildren(counter, "  " + name);
}
// App-Tour und Import lassen sich unabhängig voneinander durchblättern.
function gallery(link) {
  return [...link.closest("fieldset").querySelectorAll(".screen")];
}
function displayScreen(link) {
  active = link;
  setZoom(false);
  const screens = gallery(link);
  const item = link.closest(".view, .step");
  const input = item.querySelector("input");
  setTitle(document.getElementById(input.id + "-name").textContent, screens.indexOf(link) + 1, screens.length);
  copy.textContent = item.querySelector(".tour-copy").textContent;
  enlarged.alt = link.querySelector("img").alt;
  enlarged.src = link.href;
}
function displayPhoto() {
  active = credits;
  setZoom(false);
  const { file, name, formula, photo, width, alt } = minerals[photoIndex];
  const mm = width.toLocaleString(language);
  setTitle(name + "  " + formula, photoIndex + 1, minerals.length);
  const source = document.createElement("a");
  source.href = "https://www.mineralienatlas.de/lexikon/index.php/Bildanzeige?pict=" + photo;
  source.textContent = "© Klaus Schäfer";
  copy.replaceChildren("Bellerberg, Eifel. " + t("Bildbreite ca. ", "Field of view approx. ") + mm + " mm. ", source);
  enlarged.src = new URL(file + ".webp", document.querySelector(".brand img").src);
  enlarged.alt = alt;
}
function stepImage(delta) {
  if (active === credits) {
    photoIndex = (photoIndex + delta + minerals.length) % minerals.length;
    displayPhoto();
    return;
  }
  const screens = gallery(active);
  const index = (screens.indexOf(active) + delta + screens.length) % screens.length;
  displayScreen(screens[index]);
}
zoom.addEventListener("click", () => setZoom(!enlarged.classList.contains("original")));
viewer.querySelector(".prev").addEventListener("click", () => stepImage(-1));
viewer.querySelector(".next").addEventListener("click", () => stepImage(1));
viewer.addEventListener("keydown", (event) => {
  if (enlarged.classList.contains("original")) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    stepImage(event.key === "ArrowLeft" ? -1 : 1);
  }
});
viewer.addEventListener("close", () => {
  setZoom(false);
  if (active !== credits && !trigger.matches("[data-screen]")) {
    active.closest(".view, .step").querySelector("input").checked = true;
    if (trigger !== tourLink) active.focus({ preventScroll: true });
    updateLanguageLink();
  }
});
viewer.querySelector(".close").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
for (const link of [...document.querySelectorAll(".screen, [data-screen]"), tourLink, credits]) {
  link.addEventListener("click", (event) => {
    if (!viewer.showModal || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    trigger = link;
    if (link === credits) {
      displayPhoto();
    } else {
      let screen = link;
      if (link === tourLink) screen = document.querySelector(".view input:checked ~ .window .screen");
      if (link.dataset.screen) screen = document.getElementById(link.dataset.screen).closest(".view").querySelector(".screen");
      displayScreen(screen);
    }
    viewer.showModal();
  });
}
new ResizeObserver(() => {
  if (!enlarged.classList.contains("original")) {
    zoom.hidden = enlarged.clientWidth >= enlarged.naturalWidth;
  }
}).observe(enlarged);

// Die statischen Links bleiben bei API-Limits und unvollständigen Releases erhalten.
async function updateDownloads() {
  const repository = "RaffaelSchaefer/mineralDB";
  const response = await fetch("https://api.github.com/repos/" + repository + "/releases/latest");
  if (!response.ok) return;
  const { tag_name: tag, assets } = await response.json();
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) return;
  const version = tag.slice(1);
  // Ein zwischengespeichertes älteres Release darf die statischen Links nicht zurücksetzen.
  const shipped = document.getElementById("release").textContent.split(" ").at(-1);
  if (version.localeCompare(shipped, "en", { numeric: true }) < 0) return;
  const files = [
    ["windows", "Crystal-journey_" + version + "_x64-setup.exe"],
    ["mac", "Crystal-journey_" + version + "_aarch64.dmg"],
    ["linux", "Crystal-journey_" + version + "_amd64.AppImage"],
  ];
  const releases = files.map(([platform, file]) => {
    const asset = assets.find((item) => item.name === file);
    if (!asset?.size) return null;
    return { platform, file, size: asset.size };
  });
  if (releases.includes(null)) return;
  const sizeFormat = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  for (const { platform, file, size } of releases) {
    document.getElementById(platform + "-link").href =
      "https://github.com/" + repository + "/releases/download/" + tag + "/" + file;
    document.getElementById(platform + "-size").textContent = sizeFormat.format(size / 1e6) + " MB";
    if (platform === "linux") {
      const [allow, run] = document.querySelectorAll("#linux-commands code");
      allow.textContent = "chmod +x " + file;
      run.textContent = "./" + file;
    }
  }
  for (const label of document.querySelectorAll(".version")) label.textContent = "Version " + version;
}
updateDownloads().catch(() => {});

// Die Beispiele stammen aus der Druckausgabe der vier eingebauten Vorlagen.
const controls = document.querySelector(".controls");
const template = document.getElementById("template");
const proof = document.querySelector(".proof figure");
const labelImage = proof.querySelector("img");
function showLabel() {
  const size = controls.querySelector(":checked[type=radio]").value;
  const [width, height] = size.split("x").map(Number);
  const preset = template.selectedOptions[0].textContent;
  const description = t("Titanit", "Titanite") + ", M-2043, " + preset + ", " + width + " × " + height + " mm";
  labelImage.src = new URL(template.value + "-" + size + ".webp", labelImage.src);
  labelImage.alt = description;
  labelImage.width = width * 20;
  labelImage.height = height * 20;
  proof.style.setProperty("--s", width / 55);
  proof.style.setProperty("--ratio", height / width * 100 + "%");
  proof.dataset.x = width + " mm";
  proof.dataset.y = height + " mm";
  document.querySelector(".label-demo [role=status]").textContent = description;
}
controls.addEventListener("change", showLabel);
controls.hidden = false;
showLabel();

// Der kleine Katalog wird erst geladen, wenn die Suche in die Nähe des Bildschirms kommt.
const lookup = document.querySelector(".lookup");
const query = document.getElementById("query");
const facts = lookup.querySelector(".facts");
const missing = lookup.querySelector(".missing");
const noMatch = missing.textContent;
const systems = {
  kubisch: "cubic", monoklin: "monoclinic", triklin: "triclinic",
  orthorhombisch: "orthorhombic", amorph: "amorphous",
};
function displayMineral(entry, message = noMatch) {
  facts.hidden = !entry;
  missing.hidden = !!entry;
  if (!entry) {
    missing.textContent = message;
    return;
  }
  const { id, name, formula, system, mohs } = entry;
  facts.querySelector("h3").textContent = name;
  facts.querySelector("a").href = "https://www.wikidata.org/wiki/" + id;
  document.getElementById("formula").textContent = formula || "–";
  const crystal = facts.querySelector(".crystal");
  const shape = document.getElementById("crystal-" + system);
  crystal.toggleAttribute("hidden", !shape);
  if (shape) crystal.querySelector("use").setAttribute("href", "#" + shape.id);
  document.getElementById("system").textContent = system
    ? t(system, system.split(" / ").map(s => systems[s] || s).join(" / ")) : "–";
  document.getElementById("hardness").textContent = mohs ? t(mohs, mohs.replaceAll(",", ".")) : "–";
  const scale = facts.querySelector(".scale");
  scale.hidden = !mohs;
  if (mohs) {
    const [min, max = min] = mohs.replaceAll(",", ".").split("–").map(Number);
    scale.style.setProperty("--min", min * 10 + "%");
    scale.style.setProperty("--max", max * 10 + "%");
  }
}

async function loadCatalogue() {
  const response = await fetch(lookup.dataset.catalogue);
  if (!response.ok) return;
  const rows = await response.json();
  const normalise = text => text.trim().toLowerCase().normalize("NFC");
  const directory = rows.map(([id, de, en, formula, system, mohs, ...aliases]) => ({
    id, formula, system, mohs,
    name: t(de, en ? en[0].toUpperCase() + en.slice(1) : de),
    key: normalise(de),
    aliases: [en, ...aliases].filter(Boolean).map(normalise),
  }));
  const examples = lookup.querySelector(".examples");
  const suggestions = document.createElement("datalist");
  suggestions.id = "matches";
  lookup.append(suggestions);
  query.setAttribute("list", suggestions.id);

  const initial = directory.find(entry => entry.id === "Q377280");
  function search() {
    const value = normalise(query.value);
    suggestions.replaceChildren();
    if (!value) return displayMineral(initial);
    // Wie in der App gehen Mineralnamen vor Synonymen. Ein mehrdeutiges
    // Synonym (z. B. Olivin) darf nicht willkürlich eine Mineralart auswählen.
    const named = directory.find(entry => entry.key === value);
    if (named) return displayMineral(named);
    const exact = directory.filter(entry => entry.aliases.includes(value));
    if (exact.length === 1) return displayMineral(exact[0]);
    // Auch ohne hinterlegtes Synonym (z. B. „Fluorapophyllite“) darf die
    // Präfixsuche keine einzelne Art für einen gemeinsamen Namen anzeigen.
    const stem = value + "-(";
    const candidates = exact.length ? exact : directory.filter(entry =>
      entry.key.startsWith(stem) || entry.aliases.some(term => term.startsWith(stem))
    );
    if (candidates.length > 1) {
      const options = candidates.map(entry => entry.name).join(", ");
      return displayMineral(null, t("Mehrere Treffer für diesen Namen. Versuche ", "Several matches. Try ") + options + ".");
    }
    const matches = directory.filter(entry =>
      entry.key.startsWith(value) || entry.aliases.some(term => term.startsWith(value))
    ).slice(0, 8);
    suggestions.replaceChildren(...matches.map(entry => new Option(entry.name, entry.name)));
    displayMineral(matches[0]);
  }
  query.addEventListener("input", search);
  for (const button of examples.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      query.value = button.textContent;
      suggestions.replaceChildren();
      displayMineral(directory.find(entry => entry.id === button.dataset.id));
    });
  }
  search();
  query.parentElement.hidden = false;
  examples.hidden = false;
}
const nearSearch = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  nearSearch.disconnect();
  loadCatalogue().catch(() => {}); // Bei fehlender Verbindung bleibt die statische Titanit-Ansicht.
}, { rootMargin: "600px" });
nearSearch.observe(lookup);
