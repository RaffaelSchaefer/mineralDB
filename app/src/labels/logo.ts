import { t } from "../i18n.ts";

export const imageAccept =
  ".svg,.png,.jpg,.jpeg,.webp,.gif,image/svg+xml,image/png,image/jpeg,image/webp,image/gif";
// Maximale Länge der eingebetteten PNG-Daten inklusive Base64 und Präfix.
export const imageLimits = { logo: 512 * 1024, background: 1024 * 1024 };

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
        "Exportiere die Grafik als eigenständige SVG-Datei.",
        "Export the graphic as a standalone SVG file.",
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
    svg.querySelector("script, foreignObject, image, feImage") ||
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
        "Das SVG ist zu schmal oder zu flach.",
        "The SVG is too narrow or too short.",
      ),
    );
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));

  return new Blob([new XMLSerializer().serializeToString(svg)], {
    type: "image/svg+xml",
  });
}

async function rasterBlob(file: File) {
  if (file.size > 15 * 1024 * 1024)
    throw new Error(
      t(
        "Das Bild darf höchstens 15 MB groß sein.",
        "The image must be no larger than 15 MB.",
      ),
    );
  // Dateiname und Signatur prüfen, bevor der Browser das Bild lädt.
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  if (/\.png$/iu.test(file.name) && header.startsWith("\x89PNG\r\n\x1a\n"))
    return new Blob([file], { type: "image/png" });
  if (/\.jpe?g$/iu.test(file.name) && header.startsWith("\xff\xd8\xff"))
    return new Blob([file], { type: "image/jpeg" });
  if (
    /\.webp$/iu.test(file.name) &&
    header.startsWith("RIFF") &&
    /^WEBPVP8[ LX]/u.test(header.slice(8))
  )
    return new Blob([file], { type: "image/webp" });
  if (/\.gif$/iu.test(file.name) && /^GIF8[79]a/u.test(header))
    return new Blob([file], { type: "image/gif" });
  throw new Error(
    t(
      "Wähle eine Bilddatei im Format SVG, PNG, JPEG, WebP oder GIF.",
      "Choose an SVG, PNG, JPEG, WebP or GIF image.",
    ),
  );
}

// Nur das gerasterte Standbild landet in der Vorlage, der Vorschau und im PDF.
export async function readLogo(
  file: File,
  kind: keyof typeof imageLimits = "logo",
): Promise<string> {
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
  const url = URL.createObjectURL(blob);
  try {
    // Abmessungen vor dem Zeichnen prüfen. Auch kleine Dateien können sehr
    // große Pixelflächen enthalten.
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(
          new Error(
            t(
              "Das Bild konnte nicht geladen werden.",
              "The image could not be loaded.",
            ),
          ),
        );
      image.src = url;
    });
    if (image.naturalWidth * image.naturalHeight > 50_000_000)
      throw new Error(
        t(
          "Verkleinere das Bild auf höchstens 50 Megapixel.",
          "Resize the image to 50 megapixels or less.",
        ),
      );
    const scale = Math.min(
      1,
      1200 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    // Bei großen Verläufen das Original in kleinerer Auflösung neu zeichnen.
    for (const factor of [1, 0.75, 0.625, 0.5, 0.375, 0.25]) {
      canvas.width = Math.round(w * factor);
      canvas.height = Math.round(h * factor);
      if (!canvas.width || !canvas.height) break;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      if (png.length > imageLimits[kind] || png === "data:,") continue;
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      if (!pixels.data.some((value, i) => i % 4 === 3 && value > 0))
        throw new Error(
          t(
            "Das Bild ist vollständig transparent.",
            "The image is fully transparent.",
          ),
        );
      return png;
    }
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
  throw new Error(
    t(
      "Das Bild braucht zu viel Speicherplatz. Verkleinere das Bild.",
      "The image takes up too much storage space. Reduce the image size.",
    ),
  );
}
