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

// Formeln aus app/src/minerals.json, Bildnummern und Bildbreiten aus dem Mineralienatlas.
const minerals = [
  { name: "Titanit", formula: "CaTiSiO₅", photo: "1706553199", width: "1,9", alt: "Oranger Titanitkristall" },
  { name: "Mullit", formula: "3Al₂O₃·2SiO₂", photo: "1706553580", width: "4,5", alt: "Violette, strahlenförmige Mullitkristalle" },
  { name: "Wollastonit", formula: "CaSiO₃", photo: "1706553674", width: "2,3", alt: "Langprismatische Wollastonitkristalle" },
  { name: "Quarz", formula: "SiO₂", photo: "1735835454", width: "1", alt: "Gebogene Quarzkristalle" },
];
const micrograph = document.querySelector(".micrograph");
const controls = document.querySelector(".controls");
let current = 0;
let requested = 0;
async function showMineral(step) {
  requested = (requested + step + minerals.length) % minerals.length;
  const index = requested;
  const { name, formula, photo, alt } = minerals[index];
  const image = new Image();
  image.alt = alt + " vom Bellerberg in der Eifel";
  image.src = "assets/" + name.toLowerCase() + ".webp";
  try {
    await image.decode();
  } catch {
    return;
  }
  if (index !== requested || index === current) return;
  current = index;
  const previous = micrograph.firstElementChild;
  micrograph.prepend(image);
  micrograph.href = image.src;
  micrograph.setAttribute("aria-label", name + " vergrößern");
  document.querySelector(".mineral strong").textContent = name;
  document.querySelector(".mineral span").textContent = formula;
  document.querySelector(".byline a").search = "?pict=" + photo;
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
function setZoom(active) {
  zoom.setAttribute("aria-pressed", String(active));
  enlarged.classList.toggle("original", active);
  if (active) {
    frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;
    frame.scrollTop = (frame.scrollHeight - frame.clientHeight) / 2;
  }
}
zoom.addEventListener("click", () => setZoom(!enlarged.classList.contains("original")));
viewer.addEventListener("close", () => setZoom(false));
viewer.querySelector(".close").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
for (const link of document.querySelectorAll(".screen, .micrograph")) {
  link.addEventListener("click", (event) => {
    if (!viewer.showModal || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const preview = link.querySelector("img");
    const { name, width } = minerals[current];
    viewer.querySelector(".viewer-actions span").textContent = link === micrograph
      ? name + ", ca. " + width + " mm Bildbreite"
      : link.closest(".view").querySelector("label").textContent;
    enlarged.src = link.href;
    enlarged.alt = preview.alt;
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
  const files = [
    ["windows", "Crystal-journey_" + version + "_x64-setup.exe"],
    ["mac", "Crystal-journey_" + version + "_aarch64.dmg"],
  ];
  const releases = files.map(([platform, file]) => {
    const asset = assets.find((item) => item.name === file);
    if (!asset?.size) return null;
    return { platform, file, size: asset.size };
  });
  if (releases.includes(null)) return;
  const sizeFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  for (const { platform, file, size } of releases) {
    document.getElementById(platform + "-link").href =
      "https://github.com/" + repository + "/releases/download/" + tag + "/" + file;
    document.getElementById(platform + "-size").textContent = sizeFormat.format(size / 1e6) + " MB";
  }
  document.getElementById("release").textContent = "Version " + version;
}
updateDownloads().catch(() => {});
