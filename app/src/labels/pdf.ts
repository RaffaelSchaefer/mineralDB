import { t } from "../i18n.ts";
import fontkit from "@pdf-lib/fontkit";
import {
  clip,
  concatTransformationMatrix,
  degrees,
  drawImage,
  drawSvgPath,
  drawText,
  endPath,
  fill,
  PDFDocument,
  PDFName,
  popGraphicsState,
  PrintScaling,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingColor,
  type PDFFont,
  type PDFImage,
  type PDFRef,
} from "pdf-lib";
import { cutMarks, rulerMarks } from "./cuts.ts";
import type { Box, Face, Mark, Template } from "./design";
import type { SheetLayout, Slot } from "./sheet";

const pt = 72 / 25.4;
const upright = { rotate: degrees(0), xSkew: degrees(0), ySkew: degrees(0) };

function color(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

export async function makePdf(
  { design, sheet, marks, ruler }: Template,
  layout: SheetLayout,
  draw: (index: number, slot: Slot) => Mark[],
  fontData: Record<Face, Uint8Array>,
  progress: (page: number) => void,
): Promise<Uint8Array> {
  if (!layout.pages)
    throw new Error(
      t(
        "Es gibt keine Etiketten zum Drucken.",
        "There are no labels to print.",
      ),
    );
  const doc = await PDFDocument.create();
  doc.setTitle(t("Etiketten", "Labels"));
  doc.registerFontkit(fontkit);
  doc.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const fonts = new Map<Face, PDFFont>();
  const paper = setFillingColor(color(design.paper));
  const images = new Map<string, PDFImage>();
  const opacities = new Map<number, PDFRef>();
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

    // Bildrahmen in mm mit Ursprung links unten, auch im gedrehten Etikett.
    async function paintImage(
      layer: "Logo" | "Background" | "Photo",
      source: string,
      { x, y, w, h }: Box,
      opacity = 1,
      cover = false,
    ) {
      if (opacity === 0) return;
      let image = images.get(source);
      if (!image) {
        image =
          layer === "Photo"
            ? await doc.embedJpg(source)
            : await doc.embedPng(source);
        images.set(source, image);
      }
      // Bildnamen gelten für die ganze Seite. Jede Stufe kann ein anderes Foto haben.
      const name = PDFName.of(
        layer === "Photo" ? layer + image.ref.objectNumber : layer,
      );
      page.node.setXObject(name, image.ref);
      let graphicsState: PDFName | undefined;
      if (opacity < 1) {
        let state = opacities.get(opacity);
        if (!state) {
          state = doc.context.register(
            doc.context.obj({ Type: "ExtGState", ca: opacity }),
          );
          opacities.set(opacity, state);
        }
        graphicsState = PDFName.of(layer + "Opacity");
        page.node.setExtGState(graphicsState, state);
      }
      const { width, height } = cover
        ? image.scale(Math.max(w / image.width, h / image.height))
        : image.scaleToFit(w, h);
      if (cover) {
        content +=
          [
            pushGraphicsState(),
            rectangle(x * pt, y * pt, w * pt, h * pt),
            clip(),
            endPath(),
          ].join("\n") + "\n";
      }
      content +=
        drawImage(name, {
          ...upright,
          graphicsState,
          x: (x + (w - width) / 2) * pt,
          y: (y + (h - height) / 2) * pt,
          width: width * pt,
          height: height * pt,
        }).join("\n") + "\n";
      if (cover) content += popGraphicsState() + "\n";
    }

    // Der PDF-Ursprung liegt links unten. SVG-Pfade kehrt pdf-lib selbst um.
    async function paint(items: Mark[], left: number, top: number) {
      for (const mark of items) {
        if (mark.kind === "logo" || mark.kind === "photo") {
          const { x, y, w, h } = mark.box;
          const box = { x: left + x, y: top - y - h, w, h };
          if (mark.kind === "photo")
            await paintImage(
              "Photo",
              mark.source,
              box,
              1,
              mark.fit === "cover",
            );
          else if (design.logo)
            await paintImage("Logo", design.logo, box, design.logoOpacity);
          continue;
        }
        const x = (left + mark.x) * pt;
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
    }

    for (const slot of layout.page(i)) {
      const width = slot.width ?? sheet.width;
      const height = slot.height ?? sheet.height;
      let left = slot.x;
      let top = layout.height - slot.y;
      if (slot.rotated) {
        // 90° im Uhrzeigersinn. Der lokale Ursprung wandert nach rechts oben.
        const turn = concatTransformationMatrix(
          0,
          -1,
          1,
          0,
          (left + height) * pt,
          top * pt,
        );
        content += [pushGraphicsState(), turn].join("\n") + "\n";
        left = top = 0;
      }
      const paperRect = rectangle(
        left * pt,
        (top - height) * pt,
        width * pt,
        height * pt,
      );
      content += [paper, paperRect, fill()].join("\n") + "\n";
      if (design.background) {
        await paintImage(
          "Background",
          design.background.image,
          { x: left, y: top - height, w: width, h: height },
          design.background.opacity,
          design.background.fit === "cover",
        );
      }
      await paint(draw(slot.index, slot), left, top);
      if (slot.rotated) content += popGraphicsState() + "\n";
      if (content.length > 512_000) flush();
      if (performance.now() - lastYield > 32) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }
    if (marks) await paint(cutMarks(sheet, layout, i), 0, layout.height);
    if (ruler) await paint(rulerMarks(sheet, layout), 0, layout.height);
    if (content) flush();
    progress(i + 1);
  }
  return doc.save();
}
