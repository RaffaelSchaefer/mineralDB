// Bundle the same layout functions for the windowless --mcp process.
// Only this build step needs Node. No assistant input is compiled or evaluated.
import { writeFile } from "node:fs/promises";
import { build } from "vite";

const [result] = await build({
  configFile: false,
  logLevel: "error",
  build: {
    write: false,
    minify: true,
    target: "es2022",
    lib: {
      entry: "src/labels/mcp.ts",
      name: "labels",
      formats: ["iife"],
    },
  },
});
await writeFile(process.argv[2], result.output[0].code);
