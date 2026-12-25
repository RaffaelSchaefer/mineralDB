// Nur das gerasterte Logo landet in der Vorlage, der Vorschau und der PDF.
export async function readLogo(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith(".svg") || !file.size)
    throw new Error("Wähle eine SVG-Datei mit einem Logo aus.");
  if (file.size > 1024 * 1024)
    throw new Error("Die SVG-Datei darf höchstens 1 MB groß sein.");

  const text = await file.text().catch(() => {
    throw new Error("Die SVG-Datei konnte nicht gelesen werden.");
  });
  if (/<!ENTITY|<\?xml-stylesheet|@import/i.test(text))
    throw new Error("Exportiere das Logo als eigenständige SVG-Datei.");
  const svg = new DOMParser().parseFromString(
    text,
    "image/svg+xml",
  ).documentElement;
  if (!(svg instanceof SVGSVGElement))
    throw new Error("Die Datei enthält kein gültiges SVG.");
  if (
    svg.querySelector("script, foreignObject, image") ||
    Array.from(svg.querySelectorAll("use")).some(
      (use) => !use.href.baseVal.startsWith("#"),
    )
  )
    throw new Error(
      "Verwende ein SVG aus Pfaden und Formen ohne externe Inhalte.",
    );

  // Auch SVGs ohne feste Abmessungen mit ihrer viewBox in Druckauflösung zeichnen.
  const view = svg.viewBox.baseVal;
  let width = svg.width.baseVal.value;
  let height = svg.height.baseVal.value;
  if (!width || !height) ({ width, height } = view);
  if (!(width > 0 && height > 0))
    throw new Error("Das SVG braucht eine viewBox oder eine Breite und Höhe.");
  if (!svg.hasAttribute("viewBox"))
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const scale = 1200 / Math.max(width, height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  if (!w || !h)
    throw new Error("Das SVG ist zu schmal oder zu flach für ein Logo.");
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));

  // Als Bild dekodieren. Niemals das SVG in die Oberfläche einsetzen.
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Die Bildverarbeitung ist nicht verfügbar.");
  const image = new Image();
  image.src = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(svg)], {
      type: "image/svg+xml",
    }),
  );
  try {
    await image.decode().catch(() => {
      throw new Error("Das SVG konnte nicht als Bild geladen werden.");
    });
    // Verläufe erzeugen große PNGs. Das Logo passend zum Speicherbudget
    // der lokalen Vorlagen direkt aus dem SVG neu zeichnen.
    for (const factor of [1, 0.75, 0.5, 0.375, 0.25]) {
      canvas.width = Math.round(w * factor);
      canvas.height = Math.round(h * factor);
      if (!canvas.width || !canvas.height) break;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      if (png.length > 512 * 1024) continue;
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      if (!pixels.data.some(Boolean))
        throw new Error("Das SVG enthält kein sichtbares Logo.");
      return png;
    }
  } finally {
    URL.revokeObjectURL(image.src);
  }
  throw new Error(
    "Das Logo braucht zu viel Speicherplatz. Vereinfache das SVG.",
  );
}
