import { t } from "../i18n.ts";
async function svgBlob(file: File) {
  if (file.size > 1024 * 1024)
    throw new Error(
      t(
        "Die SVG-Datei darf höchstens 1 MB groß sein.",
        "The SVG file must be no larger than 1 MB.",
      ),
    );

  const text = await file.text().catch(() => {
    throw new Error(
      t(
        "Die SVG-Datei konnte nicht gelesen werden.",
        "The SVG file could not be read.",
      ),
    );
  });
  if (/<!ENTITY|<\?xml-stylesheet|@import/i.test(text))
    throw new Error(
      t(
        "Exportiere das Logo als eigenständige SVG-Datei.",
        "Export the logo as a standalone SVG file.",
      ),
    );
  const svg = new DOMParser().parseFromString(
    text,
    "image/svg+xml",
  ).documentElement;
  if (!(svg instanceof SVGSVGElement))
    throw new Error(
      t(
        "Die Datei enthält kein gültiges SVG.",
        "The file does not contain a valid SVG.",
      ),
    );
  if (
    svg.querySelector("script, foreignObject, image") ||
    Array.from(svg.querySelectorAll("use")).some(
      (use) => !use.href.baseVal.startsWith("#"),
    )
  )
    throw new Error(
      t(
        "Verwende ein SVG aus Pfaden und Formen ohne externe Inhalte.",
        "Use an SVG with paths and shapes only, without external content.",
      ),
    );

  // Auch SVGs ohne feste Abmessungen mit ihrer viewBox in Druckauflösung zeichnen.
  const view = svg.viewBox.baseVal;
  let width = svg.width.baseVal.value;
  let height = svg.height.baseVal.value;
  if (!width || !height) ({ width, height } = view);
  if (!(width > 0 && height > 0))
    throw new Error(
      t(
        "Das SVG braucht eine viewBox oder eine Breite und Höhe.",
        "The SVG needs a viewBox or both a width and a height.",
      ),
    );
  if (!svg.hasAttribute("viewBox"))
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const scale = 1200 / Math.max(width, height);
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  if (!w || !h)
    throw new Error(
      t(
        "Das SVG ist zu schmal oder zu flach für ein Logo.",
        "The SVG is too narrow or too short to use as a logo.",
      ),
    );
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));

  return new Blob([new XMLSerializer().serializeToString(svg)], {
    type: "image/svg+xml",
  });
}

async function rasterBlob(file: File) {
  if (file.size > 8 * 1024 * 1024)
    throw new Error(
      t(
        "Das Bild darf höchstens 8 MB groß sein.",
        "The image must be no larger than 8 MB.",
      ),
    );
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const png =
    /\.png$/iu.test(file.name) &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n);
  const jpg =
    /\.jpe?g$/iu.test(file.name) &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255;
  if (!png && !jpg)
    throw new Error(
      t(
        "Wähle ein Logo als SVG, PNG oder JPEG.",
        "Choose an SVG, PNG or JPEG logo.",
      ),
    );
  return new Blob([file], { type: png ? "image/png" : "image/jpeg" });
}

// Nur das gerasterte Logo landet in der Vorlage, der Vorschau und im PDF.
export async function readLogo(file: File): Promise<string> {
  const blob = await (/\.svg$/iu.test(file.name)
    ? svgBlob(file)
    : rasterBlob(file));
  // Als Bild dekodieren. Niemals das SVG in die Oberfläche einsetzen.
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context)
    throw new Error(
      t(
        "Die Bildverarbeitung ist nicht verfügbar.",
        "Image processing is unavailable.",
      ),
    );
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode().catch(() => {
      throw new Error(
        t(
          "Das Logo konnte nicht als Bild geladen werden.",
          "The logo could not be loaded as an image.",
        ),
      );
    });
    const scale = Math.min(
      1,
      1200 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    // Bei großen Verläufen das Original in kleinerer Auflösung neu zeichnen.
    for (const factor of [1, 0.75, 0.5, 0.375, 0.25]) {
      canvas.width = Math.round(w * factor);
      canvas.height = Math.round(h * factor);
      if (!canvas.width || !canvas.height) break;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      if (png.length > 512 * 1024) continue;
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      if (!pixels.data.some((value, i) => i % 4 === 3 && value > 0))
        throw new Error(
          t(
            "Das Bild enthält kein sichtbares Logo.",
            "The image does not contain a visible logo.",
          ),
        );
      return png;
    }
  } finally {
    URL.revokeObjectURL(image.src);
  }
  throw new Error(
    t(
      "Das Logo braucht zu viel Speicherplatz. Verkleinere das Bild.",
      "The logo takes up too much storage space. Reduce the image size.",
    ),
  );
}
