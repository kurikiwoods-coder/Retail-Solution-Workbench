import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use npm run m03 -- <python-exe> <edge-exe> <evidence-dir>");
const rows = [];
const screenshotHashes = {};
const sourceTitle = "Synthetic replenishment interview";
const revisedSourceTitle = "Synthetic replenishment follow-up";
const excerpt = "Registers submit a daily item movement file.";
const locator = "Replenishment interview, line 2";
const assessmentName = "Synthetic five-question maturity assessment";
const prompts = ["Store replenishment", "POS movements", "Inventory accuracy", "Returns", "Special orders"];

function pass(check, detail) {
  const row = { check, result: "PASS", ...detail };
  rows.push(row);
  console.log(JSON.stringify(row));
}

function control(page, role, name) {
  return page.getByRole(role, { name, exact: true });
}

async function capture(page, filename) {
  const screenshot = await page.screenshot({ animations: "disabled" });
  const destination = path.join(evidenceDirectory, filename);
  const save = [
    "from base64 import b64decode",
    "from hashlib import sha256",
    "from pathlib import Path",
    "import sys",
    "destination = Path(sys.argv[1])",
    "destination.write_bytes(b64decode(sys.stdin.buffer.read(), validate=True))",
    "print(sha256(destination.read_bytes()).hexdigest())",
  ].join("\n");
  const saved = spawnSync(path.resolve(python), ["-I", "-c", save, destination], {
    input: screenshot.toString("base64"), encoding: "utf8", windowsHide: true,
  });
  assert.equal(saved.status, 0, saved.error?.message ?? saved.stderr);
  const expected = createHash("sha256").update(screenshot).digest("hex");
  assert.equal(saved.stdout.trim(), expected, "Screenshot bytes changed while saving " + filename);
  screenshotHashes[filename] = expected;
}

async function withBrowser(origin, env, operation) {
  const browser = await chromium.launch({
    executablePath: path.resolve(edge), headless: true, args: ["--disable-background-networking"], env,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 }, locale: "en-US", serviceWorkers: "block",
    });
    const offOrigin = [];
    const webSockets = [];
    const pageErrors = [];
    const httpErrors = [];
    const frontendAssets = new Set();
    await context.route("**/*", async route => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin === origin) {
        if (requestUrl.pathname.startsWith("/assets/")) frontendAssets.add(requestUrl.pathname);
        await route.continue();
      } else {
        offOrigin.push(requestUrl.origin);
        await route.abort();
      }
    });
    await context.routeWebSocket("**/*", socket => {
      webSockets.push(socket.url());
      return socket.close({ code: 1008, reason: "Unused by packaged app" });
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      if (!localStorage.getItem("retail-workbench.locale")) localStorage.setItem("retail-workbench.locale", "en-US");
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400) httpErrors.push([new URL(response.url()).pathname, response.status()]);
    });
    await operation(page);
    assert.deepEqual({ offOrigin, webSockets, pageErrors, httpErrors }, {
      offOrigin: [], webSockets: [], pageErrors: [], httpErrors: [],
    });
    assert([...frontendAssets].some(asset => asset.endsWith(".js")), "The packaged JavaScript must load");
    assert([...frontendAssets].some(asset => asset.endsWith(".css")), "The packaged CSS must load");
    pass("Browser session serves exercised pages on loopback", {
      edgeVersion: browser.version(),
      frontendAssets: [...frontendAssets].sort(),
      offOriginPageRequests: offOrigin.length,
      webSocketAttempts: webSockets.length,
      pageErrors: pageErrors.length,
      httpErrors: httpErrors.length,
    });
  } finally {
    await browser.close();
  }
}

async function submit(page, dialog, label, route) {
  const responsePromise = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1" + route && response.request().method() === "POST",
  );
  await control(dialog, "button", label).click();
  const response = await responsePromise;
  const body = await response.json();
  assert.equal(response.status(), 201, JSON.stringify(body));
  await dialog.waitFor({ state: "hidden" });
  return body;
}

async function addSource(page, route) {
  await control(page, "button", "New source").click();
  const dialog = control(page, "dialog", "New source");
  await control(dialog, "textbox", "Source title").fill(sourceTitle);
  await control(dialog, "combobox", "Source type").selectOption("INTERVIEW");
  await control(dialog, "textbox", "Origin").fill("Synthetic interview with a replenishment lead");
  await control(dialog, "combobox", "Authorization").selectOption("LOCAL_ONLY");
  await control(dialog, "textbox", "Content").fill("Interview notes.\n" + excerpt);
  return await submit(page, dialog, "Create source", route + "/sources");
}

async function addEvidence(page, route, sourceRevision) {
  await control(page, "button", "New evidence").click();
  const dialog = control(page, "dialog", "New evidence");
  await control(dialog, "combobox", "Source revision").selectOption(sourceRevision.id);
  await control(dialog, "textbox", "Locator").fill(locator);
  await control(dialog, "textbox", "Excerpt").fill(excerpt);
  return await submit(page, dialog, "Create evidence", route + "/evidence");
}

async function reviseSource(page, route, source) {
  await control(page, "button", "Revise source").click();
  const dialog = control(page, "dialog", "Revise source");
  await control(dialog, "textbox", "Source title").fill(revisedSourceTitle);
  await control(dialog, "textbox", "Content").fill("Interview follow-up.\nRegisters now send two files daily.");
  return await submit(page, dialog, "Save changes", route + "/sources/" + source.id + "/revisions");
}

async function addAssessment(page, route, evidence, otherQuestions) {
  await control(page, "button", "New assessment").click();
  const dialog = control(page, "dialog", "New assessment");
  await control(dialog, "textbox", "Assessment name").fill(assessmentName);
  for (const [index, value] of ["1", "3", "5", "UNKNOWN", "N/A"].entries()) {
    await control(dialog, "combobox", prompts[index]).selectOption(value);
  }
  for (const question of otherQuestions) {
    await control(dialog, "combobox", question.prompt).selectOption("N/A");
  }
  await control(dialog, "listbox", "Evidence · BROWSER-INV-1").selectOption(evidence.id);
  const result = await submit(page, dialog, "Create assessment", route + "/assessments");
  assert.deepEqual(result.current_revision.answers["BROWSER-INV-1"].evidence_ids, [evidence.id]);
  const overall = result.current_revision.result.overall;
  assert.equal(overall.score, 3);
  assert.equal(overall.answered, 3);
  assert.equal(overall.applicable, 4);
  assert.equal(overall.coverage, 0.75);
  assert.equal(overall.unknown, 1);
  assert.equal(overall.not_applicable, 8);
  return result;
}

async function changeRubricWeight(page, route, assessment) {
  await control(page, "button", "Edit rubric").click();
  const editor = control(page, "dialog", "Edit rubric");
  await control(editor, "spinbutton", "BROWSER-INV-1 Weight").fill("4");
  const rubric = await submit(page, editor, "Save rubric version", route + "/rubric/versions");
  assert.equal(rubric.version, assessment.current_revision.rubric_version + 1);
  await page.getByText("Rubric versions · Current 3", { exact: true }).waitFor();
  const unchanged = await request(new URL(page.url()).origin, route + "/assessments/" + assessment.id, 200);
  assert.deepEqual(unchanged, assessment);
  await control(page, "button", "Revise assessment").click();
  const revise = control(page, "dialog", "Revise assessment");
  await control(revise, "combobox", "Rubric version").selectOption(String(rubric.version));
  const revised = await submit(page, revise, "Save changes", route + "/assessments/" + assessment.id + "/revisions");
  assert.equal(revised.current_revision.result.overall.score, 2);
  assert.equal(revised.current_revision.result.overall.coverage, 0.75);
  await control(page, "button", "Assessment revisions").click();
  const comparison = control(page, "region", "Compare revisions");
  await control(comparison, "heading", "Comparison revision · Revision 1").waitFor();
  await control(comparison, "heading", "Current · Revision 2").waitFor();
  const results = comparison.getByRole("row").filter({ has: control(page, "cell", "Overall score") });
  assert.deepEqual(
    [await results.nth(0).getByRole("cell").nth(1).textContent(), await results.nth(1).getByRole("cell").nth(1).textContent()],
    ["3", "2"],
  );
  return revised;
}

await mkdir(evidenceDirectory, { recursive: true });
await withInstance(python, async ({ withServer, env }) => {
  let project;
  let otherProject;
  let source;
  let evidence;
  let assessment;
  let writer;
  await withServer(async (origin, pid) => {
    writer = pid;
    const call = request.bind(null, origin);
    project = await call("/projects", 201, "POST", { name: "Synthetic discovery pilot" });
    otherProject = await call("/projects", 201, "POST", { name: "Synthetic scope control" });
    const route = "/projects/" + project.id;
    const [defaultRubric] = await call(route + "/rubric/versions", 200);
    const otherQuestions = defaultRubric.questions.filter(question => question.dimension_id !== "INVENTORY");
    await call(route + "/rubric/versions", 201, "POST", {
      version: defaultRubric.version,
      dimensions: defaultRubric.dimensions,
      questions: [...otherQuestions, ...prompts.map((prompt, index) => ({
        id: "BROWSER-INV-" + (index + 1),
        dimension_id: "INVENTORY",
        prompt,
        weight: 1,
        anchor_1: "Manual and fragmented",
        anchor_3: "Standardized and partly integrated",
        anchor_5: "Measured and continuously improved",
      }))],
    });

    await withBrowser(origin, env, async page => {
      assert.equal((await page.goto(origin + route)).status(), 200);
      await control(page, "link", "Discovery").click();
      await control(page, "heading", "Discovery").waitFor();
      source = await addSource(page, route);
      const initial = source.current_revision;
      assert.equal(initial.type, "INTERVIEW");
      assert.equal(initial.authorization, "LOCAL_ONLY");
      evidence = await addEvidence(page, route, initial);
      assert.equal(evidence.source_revision_id, initial.id);
      source = await reviseSource(page, route, source);
      assert.equal(source.current_revision.revision, 2);
      assert.equal(source.current_revision.title, revisedSourceTitle);
      const locatorText = page.getByText(locator, { exact: true });
      await locatorText.waitFor();
      await page.getByRole("heading", { name: revisedSourceTitle, exact: true }).waitFor();
      const evidenceRow = page.getByRole("row").filter({ has: locatorText });
      const sourceSummary = evidenceRow.locator("summary");
      assert.equal(await sourceSummary.innerText(), sourceTitle + " · Revision 1");
      await sourceSummary.click();
      await evidenceRow.getByText("Superseded source revision", { exact: true }).waitFor();
      await capture(page, "discovery-en.png");
      pass("Revise and rename an interview without mislabeling evidence pinned to its first revision", {
        currentRevision: 2, evidenceRevision: 1, locator, sourceTitle, revisedSourceTitle,
      });

      assert.equal((await page.goto(origin + route)).status(), 200);
      await control(page, "link", "Maturity assessment").click();
      await control(page, "heading", "Maturity assessment").waitFor();
      assessment = await addAssessment(page, route, evidence, otherQuestions);
      await page.getByText(assessmentName, { exact: true }).first().waitFor();
      await control(page, "cell", "75%").first().waitFor();
      await control(page, "cell", "3 / 4").first().waitFor();
      await capture(page, "maturity-en.png");
      pass("Save five anchored responses and display 75 percent coverage", { answered: 3, eligible: 4, score: 3 });
      assessment = await changeRubricWeight(page, route, assessment);
      pass("Edit the rubric and compare unchanged old score with new weighted score", {
        originalRubric: 2, currentRubric: 3, originalScore: 3, currentScore: 2,
      });

      const otherRoute = "/projects/" + otherProject.id;
      assert.equal((await page.goto(origin + otherRoute + "/discovery")).status(), 200);
      await control(page, "heading", "Discovery").waitFor();
      assert.equal(await page.getByText(revisedSourceTitle, { exact: true }).count(), 0);
      assert.equal(await page.getByText(locator, { exact: true }).count(), 0);
      assert.equal((await page.goto(origin + otherRoute + "/maturity")).status(), 200);
      await control(page, "heading", "Maturity assessment").waitFor();
      assert.equal(await page.getByText(assessmentName, { exact: true }).count(), 0);
      pass("Switching to a separate project conceals the first project’s interview, snippet and assessment");
    });
  });

  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writer);
    const call = request.bind(null, origin);
    const route = "/projects/" + project.id;
    assert.deepEqual(await call(route + "/sources/" + source.id, 200), source);
    assert.deepEqual(await call(route + "/evidence/" + evidence.id, 200), evidence);
    assert.deepEqual(await call(route + "/assessments/" + assessment.id, 200), assessment);
    await withBrowser(origin, env, async page => {
      assert.equal((await page.goto(origin + route + "/discovery")).status(), 200);
      await page.getByText(locator, { exact: true }).waitFor();
      assert.equal((await page.goto(origin + route + "/maturity")).status(), 200);
      await page.getByText(assessmentName, { exact: true }).first().waitFor();
      await control(page, "cell", "75%").first().waitFor();
      pass("A new browser on a restarted server displays the stored locator, assessment and coverage");
    });
  });
});

const summary = {
  suite: "M03 Windows browser acceptance", status: "PASS", checks: rows.length,
  node: process.version, platform: process.platform, architecture: process.arch, screenshotHashes,
};
console.log(JSON.stringify(summary));
await writeFile(path.join(evidenceDirectory, "browser-run.jsonl"), [...rows, summary].map(row => JSON.stringify(row)).join("\n") + "\n");
