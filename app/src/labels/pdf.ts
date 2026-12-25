import fontkit from "@pdf-lib/fontkit";
import {
  degrees,
  drawImage,
  drawSvgPath,
  drawText,
  fill,
  PDFDocument,
  PDFName,
  PrintScaling,
  rectangle,
  rgb,
  setFillingColor,
  type PDFFont,
  type PDFImage,
} from "pdf-lib";
import type { Face, Mark, Template } from "./design";
import type { SheetLayout } from "./sheet";

const pt = 72 / 25.4;
const upright = { rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0) };

function color(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export async function makePdf(
  { design, sheet }: Template,
  layout: SheetLayout,
  draw: (index: number) => Mark[],
  fontData: Record<Face, Uint8Array>,
  progress: (page: number) => void,
): Promise<Uint8Array> {
  if (!layout.pages) throw new Error("Es gibt keine Etiketten zum Drucken.");
  const doc = await PDFDocument.create();
  doc.setTitle("Etiketten");
  doc.registerFontkit(fontkit);
  doc.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const fonts = new Map<Face, PDFFont>();
  const paper = setFillingColor(color(design.paper));
  let logo: PDFImage | undefined;
  let lastYield = performance.now();

  for (let i = 0; i < layout.pages; i++) {
    const page = doc.addPage([layout.width * pt, layout.height * pt]);
    // QR-Codes bestehen aus hunderten Pfadsegmenten. Fertige Abschnitte
    // komprimieren, statt alle Zeichenoperationen bis zum Export zu behalten.
    let content = "";
    function flush() {
      const stream = doc.context.flateStream(content);
      page.node.addContentStream(doc.context.register(stream));
      content = "";
    }

    for (const slot of layout.page(i)) {
      // Der PDF-Ursprung liegt links unten. SVG-Pfade kehrt pdf-lib selbst um.
      const top = layout.height - slot.y;
      const background = rectangle(
        slot.x * pt,
        (top - sheet.height) * pt,
        sheet.width * pt,
        sheet.height * pt,
      );
      content += [paper, background, fill()].join("\n") + "\n";
      for (const mark of draw(slot.index)) {
        if (mark.kind === "logo") {
          if (!design.logo) continue;
          logo ??= await doc.embedPng(design.logo);
          const name = PDFName.of("Logo");
          page.node.setXObject(name, logo.ref);
          const { x, y, w, h } = mark.box;
          const { width, height } = logo.scaleToFit(w, h);
          content +=
            drawImage(name, {
              ...upright,
              x: (slot.x + x + (w - width) / 2) * pt,
              y: (top - y - (h + height) / 2) * pt,
              width: width * pt,
              height: height * pt,
            }).join("\n") + "\n";
          continue;
        }
        const x = (slot.x + mark.x) * pt;
        const y = (top - mark.y) * pt;
        const ink = color(mark.color);
        if (mark.kind === "path") {
          content +=
            drawSvgPath(mark.d, {
              x,
              y,
              scale: mark.scale * pt,
              color: mark.stroke ? undefined : ink,
              borderColor: mark.stroke ? ink : undefined,
              borderWidth: mark.stroke ?? 0,
            }).join("\n") + "\n";
        } else {
          let font = fonts.get(mark.face);
          if (!font) {
            font = await doc.embedFont(fontData[mark.face], {
              // Bei Tinos lässt das Subsetting in fontkit einzelne Glyphen aus.
              subset: !mark.face.startsWith("Tinos"),
              features: { liga: false, kern: false },
            });
            fonts.set(mark.face, font);
          }
          const name = PDFName.of(mark.face);
          page.node.setFontDictionary(name, font.ref);
          content +=
            drawText(font.encodeText(mark.text), {
              ...upright,
              x,
              y,
              color: ink,
              font: name,
              size: mark.size * pt,
            }).join("\n") + "\n";
        }
      }
      if (content.length > 512_000) flush();
      if (performance.now() - lastYield > 32) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
    if (content) flush();
    progress(i + 1);
  }
  return doc.save();
}
