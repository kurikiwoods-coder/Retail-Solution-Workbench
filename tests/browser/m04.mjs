import assert from "node:assert/strict";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use npm run m04 -- <python-exe> <edge-exe> <evidence-dir>");
const { pass, save } = transcript("M04 Windows browser acceptance", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);
const sentence = "Inventory replenishment must show the daily counts for store operations.";
const capabilityTitle = "Inventory replenishment daily counts";
const sourceBody = {
  title: "Synthetic inventory operations interview", origin: "Synthetic operations interview",
  type: "INTERVIEW", authorization: "LOCAL_ONLY", content: sentence,
};

function matrixRow(page, uid) {
  return page.getByRole("row").filter({
    has: page.getByRole("cell").filter({ hasText: new RegExp(`^${uid} ·`) }),
  });
}

async function createRequirement(page, route, snippet) {
  await control(page, "button", "New requirement").click();
  const form = control(page, "dialog", "New requirement");
  await control(form, "textbox", "Statement").fill(sentence);
  await control(form, "combobox", "Category").selectOption("INVENTORY");
  await control(form, "combobox", "Priority").selectOption("HIGH");
  await control(form, "textbox", "Acceptance criterion").fill("Daily summary reports list the fixture store counts");
  await control(form, "listbox", "Evidence").selectOption(snippet.id);
  return await submit(page, form, "Create requirement", route + "/requirements");
}

async function createCapability(page, route, source) {
  await control(page, "button", "New capability").click();
  const form = control(page, "dialog", "New capability");
  await control(form, "textbox", "Product").fill("Synthetic POS");
  await control(form, "textbox", "Module").fill("Inventory");
  await control(form, "textbox", "Product version").fill("1.0");
  await control(form, "textbox", "Statement").fill(capabilityTitle);
  await control(form, "textbox", "Constraints").fill("Synthetic pilot only");
  await control(form, "combobox", "Source revision").selectOption(source.current_revision.id);
  await control(form, "combobox", "Validity").selectOption("ACTIVE");
  await control(form, "combobox", "Verification").selectOption("VERIFIED");
  return await submit(page, form, "Create capability", route + "/capabilities");
}

async function suggest(page, row, route) {
  const pending = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1" + route + "/candidates/suggest" &&
    response.request().method() === "POST",
  );
  await control(row, "button", "Suggest candidates").click();
  const response = await pending;
  assert.equal(response.status(), 200);
  return await response.json();
}

async function approve(page, row, route, candidate) {
  await control(row, "button", "Record review").click();
  const form = control(page, "dialog", "Record review");
  await control(form, "combobox", "Review decision").selectOption("APPROVED");
  await control(form, "combobox", "Classification").selectOption("STANDARD");
  await control(form, "listbox", "Candidates").selectOption(candidate.id);
  await control(form, "textbox", "Reviewer").fill("Synthetic human reviewer");
  await control(form, "textbox", "Rationale").fill("Reviewed the linked interview and capability source.");
  return await submit(page, form, "Save review", route + "/reviews");
}

await withInstance(python, async ({ withServer, env }) => {
  let writer;
  let scope;
  let foreign;
  let uid;
  let persistedMatrix;
  await withServer(async (origin, pid) => {
    writer = pid;
    const call = request.bind(null, origin);
    const project = await call("/projects", 201, "POST", { name: "Synthetic convenience chain browser fixture" });
    const otherProject = await call("/projects", 201, "POST", { name: "Synthetic empty project" });
    scope = "/projects/" + project.id;
    foreign = "/projects/" + otherProject.id;
    const source = await call(scope + "/sources", 201, "POST", sourceBody);
    const catalog = await call(scope + "/sources", 201, "POST", {
      ...sourceBody, title: "Synthetic catalog source", type: "REPORT", content: capabilityTitle,
    });
    const snippet = await call(scope + "/evidence", 201, "POST", {
      source_revision_id: source.current_revision.id, locator: "Inventory interview §1", excerpt: sentence,
    });

    const traffic = await withBrowser(edge, origin, env, async page => {
      assert.equal((await page.goto(origin + scope)).status(), 200);
      await control(page, "link", "Requirements").click();
      await control(page, "heading", "Requirements").waitFor();
      const requirement = await createRequirement(page, scope, snippet);
      uid = requirement.uid;
      assert.deepEqual(requirement.current_revision.evidence_ids, [snippet.id]);
      await control(page, "link", "Capabilities").click();
      await control(page, "heading", "Capabilities").waitFor();
      const capability = await createCapability(page, scope, catalog);
      assert.equal(capability.current_revision.source_revision_id, catalog.current_revision.id);
      pass("Create a scoped requirement with evidence and a verified synthetic capability source");

      await control(page, "link", "Fit-Gap").click();
      await control(page, "heading", "Fit-Gap").waitFor();
      const row = matrixRow(page, uid);
      const reqRoute = scope + "/requirements/" + requirement.id;
      await control(row, "cell", "Unknown").waitFor();
      await control(row, "button", "Candidates").click();
      const candidatesRegion = control(page, "region", uid + " · Candidates");
      const candidates = await suggest(page, candidatesRegion, reqRoute);
      const candidate = candidates.find(item => item.capability_id === capability.id);
      assert.equal(candidate.origin, "RULE");
      await control(row, "cell", "Unknown").waitFor();
      assert.deepEqual(await call(reqRoute + "/reviews", 200), []);
      const draft = await call(scope + "/fit-gap", 200);
      assert.equal(draft.summary.coverage, 0);
      assert.equal(draft.rows[0].review_state, "DRAFT");
      pass("Rule suggestions preserve the Unknown category and do not create approvals");

      const approved = await approve(page, candidatesRegion, reqRoute, candidate);
      assert.equal(approved.status, "APPROVED");
      await control(row, "cell", "Standard").waitFor();
      const confirmed = await call(scope + "/fit-gap", 200);
      assert.equal(confirmed.summary.coverage, 1);
      await images.capture(page, "fit-gap-approved-en.png");
      pass("Human review changes the matrix to approved Standard with one covered requirement");

      await call(scope + "/sources/" + source.id + "/revisions", 201, "POST", {
        ...sourceBody, revision: 1, content: sentence + " The process was replaced.",
      });
      assert.equal((await page.reload()).status(), 200);
      await control(row, "cell", "Stale").waitFor();
      await control(row, "cell", "Unknown").waitFor();
      persistedMatrix = await call(scope + "/fit-gap", 200);
      assert.deepEqual(
        [persistedMatrix.summary.numerator, persistedMatrix.summary.denominator, persistedMatrix.rows[0].review.id],
        [0, 1, approved.id],
      );
      assert(persistedMatrix.rows[0].review.invalidated_at);
      await images.capture(page, "fit-gap-stale-en.png");
      pass("Revised discovery evidence immediately exposes the retained approval as Stale and Unknown");

      assert.equal((await page.goto(origin + foreign + "/fit-gap")).status(), 200);
      await control(page, "heading", "Fit-Gap").waitFor();
      assert.deepEqual((await call(foreign + "/fit-gap", 200)).rows, []);
      assert.equal(await matrixRow(page, uid).count(), 0);
      pass("A distinct project's Fit-Gap view contains none of the original requirements");
    });
    pass("Browser project workflow remains on loopback", traffic);
  });

  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writer);
    const call = request.bind(null, origin);
    assert.deepEqual(await call(scope + "/fit-gap", 200), persistedMatrix);
    const traffic = await withBrowser(edge, origin, env, async page => {
      assert.equal((await page.goto(origin + scope + "/fit-gap")).status(), 200);
      await control(matrixRow(page, uid), "cell", "Stale").waitFor();
      await control(matrixRow(page, uid), "cell", "Unknown").waitFor();
      pass("Fresh browser on a restarted server preserves the original project's stale decision");
    });
    pass("Browser workflow after restart remains on loopback", traffic);
  });
});

await save({ screenshotHashes: images.hashes });
