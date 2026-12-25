import fontkit from "@pdf-lib/fontkit";
import Sans from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import SansBold from "dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url";
import Condensed from "dejavu-fonts-ttf/ttf/DejaVuSansCondensed.ttf?url";
import CondensedBold from "dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold.ttf?url";
import Serif from "dejavu-fonts-ttf/ttf/DejaVuSerif.ttf?url";
import SerifBold from "dejavu-fonts-ttf/ttf/DejaVuSerif-Bold.ttf?url";
import Mono from "dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf?url";
import MonoBold from "dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold.ttf?url";
import Tinos from "@expo-google-fonts/tinos/400Regular/Tinos_400Regular.ttf?url";
import TinosBold from "@expo-google-fonts/tinos/700Bold/Tinos_700Bold.ttf?url";
import type { Face, Measure } from "./design";

const urls = {
  Sans,
  SansBold,
  Condensed,
  CondensedBold,
  Serif,
  SerifBold,
  Mono,
  MonoBold,
  Tinos,
  TinosBold,
};
export type Metrics = {
  bytes: Record<Face, Uint8Array>;
  measure: Measure;
  missing: (face: Face, text: string) => string[];
};

async function load(): Promise<Metrics> {
  const bytes = {} as Metrics["bytes"];
  const fonts = {} as Record<Face, fontkit.Font>;
  await Promise.all(
    (Object.keys(urls) as Face[]).map(async (face) => {
      const buffer = await (await fetch(urls[face])).arrayBuffer();
      bytes[face] = new Uint8Array(buffer);
      fonts[face] = fontkit.create(bytes[face]);
      document.fonts.add(await new FontFace("Label" + face, buffer).load());
    }),
  );
  return {
    bytes,
    measure(face, text) {
      const font = fonts[face];
      let total = 0;
      for (const char of text)
        total += font.glyphForCodePoint(char.codePointAt(0)!).advanceWidth;
      return total / font.unitsPerEm;
    },
    missing(face, text) {
      return Array.from(text).filter(
        (char) => !fonts[face].hasGlyphForCodePoint(char.codePointAt(0)!),
      );
    },
  };
}

let pending: Promise<Metrics> | undefined;
export function loadFonts() {
  return (pending ??= load().catch((error: unknown) => {
    pending = undefined;
    throw error;
  }));
}
