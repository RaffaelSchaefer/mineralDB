// Bundle the windowless --mcp renderers separately so label requests never
// have to load the mineral catalogue. No assistant input is compiled.
import { writeFile } from "node:fs/promises";
import { build } from "vite";

async function bundle(entry, output) {
  const [result] = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      minify: true,
      target: "es2022",
      lib: { entry, name: "renderer", formats: ["iife"] },
    },
  });
  await writeFile(output, result.output[0].code);
}

await bundle("src/labels/mcp.ts", process.argv[2]);
await bundle("src/publicHtml.ts", process.argv[3]);
