// Spricht mit dem fertigen Programm wie ein KI-Assistent. Unter Windows ist die App ein
// Fensterprogramm, nur so zeigt sich, dass stdin und stdout trotzdem ankommen.
// Aufruf: node scripts/test-mcp.mjs <Programm> [Argumente]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

const [command, ...args] = process.argv.slice(2);
const server = spawn(command, [...args, "--mcp"], {
  stdio: ["pipe", "pipe", "inherit"],
  timeout: 30_000,
});
const exit = once(server, "exit");
const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
const send = (message) =>
  server.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
async function request(id, method, params) {
  send({ id, method, params });
  const { value } = await lines.next();
  assert.ok(value, "Der Server hat sich ohne Antwort beendet.");
  // Fremde Ausgaben auf stdout würden schon hier scheitern.
  const answer = JSON.parse(value);
  assert.equal(answer.id, id);
  assert.ok(answer.result, value);
  return answer.result;
}

const { serverInfo } = await request(1, "initialize", {
  protocolVersion: "2025-11-25",
  capabilities: {},
  clientInfo: { name: "test", version: "1" },
});
assert.equal(serverInfo.name, "crystal-journey");
send({ method: "notifications/initialized" });
const { tools } = await request(2, "tools/list", {});
for (const name of [
  "search_specimens",
  "list_custom_fields",
  "search_localities",
  "get_locality",
  "suggest_locality_change",
  "prepare_design",
  "show_design",
  "layout_print",
  "preview_html_export",
  "export_html",
])
  assert.ok(
    tools.some((tool) => tool.name === name),
    name,
  );
// Ohne Freigabe erklärt der Text, wo sie steht.
const { content } = await request(3, "tools/call", {
  name: "collection_overview",
  arguments: {},
});
assert.equal(content[0].type, "text");
server.stdin.end();
assert.deepEqual(await exit, [0, null]);
console.log(
  `MCP server ${serverInfo.version} answered with ${tools.length} tools.`,
);
