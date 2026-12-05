import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";

const app = new URL("../../apps/web/", import.meta.url);
const requireFromApp = createRequire(new URL("package.json", app));
const { createServer } = await import(pathToFileURL(requireFromApp.resolve("vite")).href);
const server = await createServer({
  root: fileURLToPath(app),
  server: { middlewareMode: true, watch: null, ws: false },
  appType: "custom",
});
const resources = [
  ["i18n", "translations"],
  ["assessment-data", "discoveryText"],
  ["fit-gap-data", "fitGapText"],
  ["value-data", "valueText"],
  ["knowledge-data", "knowledgeText"],
  ["solution-data", "solutionText"],
  ["traceability-data", "traceText"],
];
try {
  for (const [source, name] of resources) {
    const { [name]: resource } = await server.ssrLoadModule(`/src/${source}.ts`);
    assert.deepEqual(Object.keys(resource).sort(), ["en-US", "zh-CN"], name);
    const entries = Object.keys(resource["en-US"]).sort();
    assert.deepEqual(Object.keys(resource["zh-CN"]).sort(), entries, name);
    for (const locale of ["en-US", "zh-CN"]) {
      for (const key of entries) {
        const value = resource[locale][key];
        assert(typeof value === "string" && value.trim(), `${name}.${key} has no ${locale} translation`);
      }
    }
    console.log(`${name}: ${entries.length} complete English and Chinese keys`);
  }
} finally {
  await server.close();
}
