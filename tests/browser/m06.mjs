import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use npm run m06 -- <python-exe> <edge-exe> <evidence-dir>");
const { pass, save } = transcript("M06 Windows browser acceptance", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);

function requirementFields(statement, inScope = true) {
  return {
    statement, category: "INVENTORY", priority: "HIGH", in_scope: inScope,
    acceptance_criterion: "Synthetic specialty-retailer fixture", evidence_ids: [],
  };
}

async function createLink(page, route, source, target, relation) {
  await control(page, "button", "New trace link").click();
  const form = control(page, "dialog", "New trace link");
  await control(form, "combobox", "Source requirement").selectOption(source.id);
  await control(form, "combobox", "Relationship").selectOption(relation);
  await control(form, "combobox", "Target requirement").selectOption(target.id);
  const edge = await submit(page, form, "Create trace link", route);
  assert.equal(edge.source_requirement_id, source.id);
  assert.equal(edge.target_requirement_id, target.id);
  assert.equal(edge.relation, relation);
  assert.equal(edge.source_revision, 1);
  assert.equal(edge.target_revision, 1);
}

async function saveSnapshot(page, route) {
  await control(page, "button", "Create SDoc snapshot").click();
  const form = control(page, "dialog", "Create SDoc snapshot");
  return await submit(page, form, "Create SDoc snapshot", route + "/exports");
}

async function downloadSnapshot(page, snapshot, label = "Download SDoc · Snapshot version ") {
  const link = control(page, "link", label + snapshot.version);
  const row = page.getByRole("row").filter({ has: link });
  await control(row, "cell", snapshot.sha256).waitFor();
  const pending = page.waitForEvent("download");
  await link.click();
  const download = await pending;
  assert.match(download.suggestedFilename(), /\.sdoc$/);
  const bytes = await readFile(await download.path());
  assert.equal(createHash("sha256").update(bytes).digest("hex"), snapshot.sha256);
  return bytes.toString("utf8");
}

await withInstance(python, async ({ withServer, env }) => {
  let firstSnapshot;
  let secondSnapshot;
  let route;
  let initialBytes;
  let other;
  const original = "Reconcile store inventory on a daily cadence.";
  const revised = "Reconcile stock on a daily cadence and publish exceptions.";

  const changeTraffic = await withServer(async (origin) => {
    const call = request.bind(null, origin);
    const project = await call("/projects", 201, "POST", { name: "Synthetic 20-store specialty retailer" });
    other = await call("/projects", 201, "POST", { name: "Synthetic isolated scope" });
    await call("/projects/" + other.id + "/requirements", 201, "POST", requirementFields("Foreign requirement"));
    const base = "/projects/" + project.id;
    route = base + "/traceability";
    const root = await call(base + "/requirements", 201, "POST", requirementFields(original));
    const middle = await call(base + "/requirements", 201, "POST", requirementFields("Review each stock exception."));
    const leaf = await call(base + "/requirements", 201, "POST", requirementFields("Retain escalation records.", false));

    return await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + base)).status(), 200);
      await control(page, "link", "Traceability").click();
      await control(page, "heading", "Traceability").waitFor();
      await createLink(page, route, middle, root, "DEPENDS_ON");
      await createLink(page, route, leaf, middle, "REFINES");
      const graph = control(page, "region", "Requirement graph");
      await graph.getByText("Depends on", { exact: true }).waitFor();
      await graph.getByText("Refines", { exact: true }).waitFor();
      assert.equal(await graph.getByText("Active", { exact: true }).count(), 2);
      pass("Create two typed directed links with pinned endpoint revisions", { edges: 2 });

      firstSnapshot = await saveSnapshot(page, route);
      initialBytes = await downloadSnapshot(page, firstSnapshot);
      assert.match(initialBytes, /UID: REQ-0001/);

      await call(base + "/requirements/" + root.id + "/revisions", 201, "POST", {
        ...requirementFields(revised), revision: 1,
      });
      await control(page, "button", "Refresh graph").click();
      await graph.getByText("Stale", { exact: true }).waitFor();
      await control(graph, "combobox", "Changed requirement").selectOption(root.id);
      const impact = control(page, "table", "Change impact");
      const direct = impact.getByRole("row").filter({ hasText: "REQ-0002" });
      const indirect = impact.getByRole("row").filter({ hasText: "REQ-0003" });
      await control(direct, "cell", "1").waitFor();
      await control(indirect, "cell", "2").waitFor();
      await control(indirect, "cell", "Out of scope").waitFor();
      assert.equal(await graph.getByText("On a shortest impact path", { exact: true }).count(), 2);
      await control(graph, "button", "REQ-0001 · Revision 1").waitFor();
      pass("Preserve the stale revision-one pin and resolve direct and indirect impact", { distances: [1, 2] });

      secondSnapshot = await saveSnapshot(page, route);
      const revisedBytes = await downloadSnapshot(page, secondSnapshot);
      assert.notEqual(secondSnapshot.sha256, firstSnapshot.sha256);
      assert.match(revisedBytes, /and publish exceptions\./);
      assert.equal(await downloadSnapshot(page, firstSnapshot), initialBytes);
      pass("Download two immutable snapshot versions and verify each displayed digest", {
        versions: [firstSnapshot.version, secondSnapshot.version],
        sha256: [firstSnapshot.sha256, secondSnapshot.sha256],
      });
      await images.capture(page, "m06-traceability-en.png");

      await control(page, "combobox", "Language").selectOption("zh-CN");
      await control(page, "heading", "需求追溯").waitFor();
      await control(page, "heading", "需求关系图").waitFor();
      await control(page, "heading", "变更影响").waitFor();
      await control(page, "heading", "SDoc 导出").waitFor();
      await control(page, "button", "深色模式").click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.matches("html.dark[lang='zh-CN']"));
      const pageSize = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }));
      assert.equal(pageSize.content, pageSize.viewport, "Mobile page should stay within the viewport");
      await images.capture(page, "m06-traceability-zh-mobile.png");
      await control(page, "combobox", "当前项目").selectOption(other.id);
      await page.waitForURL(origin + "/projects/" + other.id + "/traceability");
      const changed = control(page, "combobox", "发生变更的需求");
      await changed.locator("option").filter({ hasText: "Foreign requirement" }).waitFor({ state: "attached" });
      assert.doesNotMatch(await changed.textContent(), /daily cadence|stock exception|escalation records/);
      pass("Verify Chinese labels, mobile dark layout, and project switching isolation");
    });
  });

  const restartTraffic = await withServer(async (origin) =>
    await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + route)).status(), 200);
      await control(page, "region", "Requirement graph").getByText("Stale", { exact: true }).waitFor();
      assert.equal(await downloadSnapshot(page, firstSnapshot), initialBytes);
      await downloadSnapshot(page, secondSnapshot);
      pass("Reload stale links and unchanged exported bytes after restarting the application");
    }));
  await save({ changeTraffic, restartTraffic, screenshots: images.hashes });
});
