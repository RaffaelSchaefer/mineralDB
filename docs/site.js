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

// Bei einem Sprachwechsel bleiben Abschnitt und ausgewählte App-Ansicht erhalten.
const screens = [...document.querySelectorAll(".screen")];
const switchLanguage = document.querySelector(".languages a:not([aria-current])");
function updateLanguageLink() {
  const target = new URL(switchLanguage.href);
  target.hash = location.hash;
  const selected = document.querySelector(".view input:checked");
  if (location.hash === "#einblicke" || document.getElementById(location.hash.slice(1))?.matches(".view input")) {
    target.hash = selected.id;
  }
  switchLanguage.href = target;
}
function selectView() {
  const input = document.getElementById(location.hash.slice(1));
  if (input?.matches(".view input")) input.checked = true;
  updateLanguageLink();
}
selectView();
addEventListener("hashchange", selectView);
document.querySelector(".tour").addEventListener("change", (event) => {
  updateLanguageLink();
  if (matchMedia("(max-width: 760px)").matches) {
    event.target.closest(".view").scrollIntoView({ block: "nearest" });
  }
});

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
const micrograph = document.querySelector(".micrograph");
const assetRoot = new URL(".", micrograph.href);
const controls = document.querySelector(".controls");
let current = 0;
let requested = 0;
async function showMineral(step) {
  requested = (requested + step + minerals.length) % minerals.length;
  const index = requested;
  const { file, name, formula, photo, alt } = minerals[index];
  const image = new Image();
  image.alt = alt + t(" vom Bellerberg in der Eifel", " from Bellerberg in the Eifel");
  image.src = new URL(file + ".webp", assetRoot);
  try {
    await image.decode();
  } catch {
    if (index === requested) requested = current;
    return;
  }
  if (index !== requested || index === current) return;
  current = index;
  const previous = micrograph.firstElementChild;
  micrograph.prepend(image);
  micrograph.href = image.src;
  micrograph.setAttribute("aria-label", t(name + " vergrößern", "Enlarge " + name.toLowerCase() + " photo"));
  document.querySelector(".mineral strong").textContent = name;
  document.querySelector(".mineral span").textContent = formula;
  document.querySelector(".byline a").search = "?pict=" + photo;
  if (viewer.open && active === micrograph) display(micrograph);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    await previous.animate({ opacity: [1, 0] }, { duration: 300, fill: "forwards" }).finished;
  }
  previous.remove();
}
controls.hidden = false;
controls.firstElementChild.addEventListener("click", () => showMineral(-1));
controls.lastElementChild.addEventListener("click", () => showMineral(1));

const viewer = document.querySelector("dialog");
const enlarged = viewer.querySelector("img");
const frame = viewer.querySelector(".photo-frame");
const zoom = viewer.querySelector("[aria-pressed]");
let active;
function setZoom(original) {
  zoom.setAttribute("aria-pressed", String(original));
  enlarged.classList.toggle("original", original);
  if (original) {
    frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
    frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
  }
}
function display(link) {
  active = link;
  setZoom(false);
  const { name, width } = minerals[current];
  const mm = width.toLocaleString(language);
  viewer.querySelector(".viewer-actions span").textContent = link === micrograph
    ? name + t(", ca. " + mm + " mm Bildbreite", ", field of view approx. " + mm + " mm")
    : link.closest(".view").querySelector("label").textContent;
  enlarged.alt = link.querySelector("img").alt;
  enlarged.src = link.href;
}
function stepImage(delta) {
  if (active === micrograph) return showMineral(delta);
  const index = (screens.indexOf(active) + delta + screens.length) % screens.length;
  display(screens[index]);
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
  if (active !== micrograph) {
    active.closest(".view").querySelector("input").checked = true;
    active.focus({ preventScroll: true });
    updateLanguageLink();
  }
});
viewer.querySelector(".close").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
for (const link of [...screens, micrograph]) {
  link.addEventListener("click", (event) => {
    if (!viewer.showModal || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    display(link);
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
  document.getElementById("release").textContent = "Version " + version;
}
updateDownloads().catch(() => {});
