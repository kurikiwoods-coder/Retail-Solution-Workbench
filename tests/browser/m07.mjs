import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use npm run m07 -- <python-exe> <edge-exe> <evidence-dir>");
const { pass, save } = transcript("M07 Windows browser acceptance", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);
const generated = spawnSync(python, ["-B", "-c",
  "import sys; sys.path.insert(0, 'tests'); from test_m07_knowledge import docx; sys.stdout.buffer.write(docx())",
], { cwd: new URL("../../", import.meta.url), windowsHide: true });
assert.equal(generated.status, 0, generated.error?.message ?? generated.stderr.toString());
const fixture = generated.stdout;

function region(page, label) {
  return control(page, "region", label);
}

async function upload(page, { label = "Upload document", title, path, name, mimeType, buffer, eligible = false, view = page }) {
  const trigger = control(view, "button", label);
  await trigger.focus();
  await trigger.press("Enter");
  const form = control(page, "dialog", label);
  const titleInput = control(form, "textbox", "Document title");
  await titleInput.waitFor();
  assert.equal(await titleInput.evaluate(input => input === document.activeElement), true);
  await titleInput.fill(title);
  await form.getByLabel("Document file", { exact: true }).setInputFiles({ name, mimeType, buffer });
  const consent = control(form, "checkbox", "Allow this revision to be used by an opted-in model provider");
  assert.equal(await consent.isChecked(), false);
  if (eligible) await consent.check();
  return await submit(page, form, label, path);
}

async function search(page, route, query) {
  const searchbox = control(region(page, "Search document text"), "searchbox", "Search terms");
  await searchbox.fill(query);
  const pending = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === "/api/v1" + route + "/search" && url.searchParams.get("q") === query;
  });
  await searchbox.press("Enter");
  const response = await pending;
  assert.equal(response.status(), 200);
  return { url: new URL(response.url()), citations: await response.json() };
}

async function extract(page, route, query, requirement) {
  const panel = region(page, "Candidate extraction");
  const consent = control(panel, "checkbox", "Allow this request to send eligible citations to the configured provider");
  const run = control(panel, "button", "Extract candidates");
  await control(panel, "combobox", "Extraction task").selectOption(requirement ? "FIT_GAP" : "REQUIREMENT");
  if (requirement) await control(panel, "combobox", "Requirement").selectOption(requirement);
  await control(panel, "textbox", "Extraction search terms").fill(query);
  assert.equal(await consent.isChecked(), false);
  assert.equal(await run.isDisabled(), true);
  await consent.check();
  const pending = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1" + route + "/runs" && response.request().method() === "POST");
  await run.click();
  const response = await pending;
  assert.equal(response.status(), 201);
  return await response.json();
}

async function review(page, route, candidate, label, { edited, requirement = true } = {}) {
  const card = control(page, "article", candidate.statement);
  await control(card, "button", label).click();
  const form = control(page, "dialog", label);
  if (edited) await control(form, "textbox", "Statement").fill(edited);
  if (requirement && label !== "Reject candidate") {
    await control(form, "combobox", "Category").selectOption("INVENTORY");
    await control(form, "combobox", "Priority").selectOption("HIGH");
    await control(form, "textbox", "Acceptance criterion").fill("Verify in the synthetic pilot.");
  }
  await control(form, "textbox", "Reviewer").fill("Synthetic reviewer");
  await control(form, "textbox", "Review reason").fill("Checked against the cited revision.");
  return await submit(page, form, label, route + "/candidates/" + candidate.id + "/review");
}

await withInstance(python, async ({ withServer, env }) => {
  let route;
  let base;
  let source;
  const qualifiedText = "Store teams reconcile exceptions every morning.";
  const editedText = "Pilot stores reconcile exceptions daily.";
  const rejectedText = "Managers audit exception receipts.";
  const manualText = "Use a local checklist for cycle counting.";

  const enabledTraffic = await withServer(async (origin) => {
    const call = request.bind(null, origin);
    const project = await call("/projects", 201, "POST", { name: "Synthetic 20-store specialty retailer" });
    const another = await call("/projects", 201, "POST", { name: "Synthetic isolated project" });
    base = "/projects/" + project.id;
    route = base + "/knowledge";
    await call("/projects/" + another.id + "/knowledge/documents", 201, "POST", {
      title: "Foreign synthetic note", file_name: "foreign.txt", file_base64: Buffer.from("foreignmarker").toString("base64"),
    });

    return await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + base)).status(), 200);
      await control(page, "link", "Knowledge").click();
      await control(page, "heading", "Knowledge").waitFor();
      source = await upload(page, { title: "Synthetic receiving process", path: route + "/documents",
        name: "receiving.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: fixture, eligible: true });
      assert.equal(source.current_revision.format, "DOCX");
      assert.equal(source.current_revision.revision, 1);
      const note = await upload(page, { title: "Synthetic markdown notes", path: route + "/documents",
        name: "operations.md", mimeType: "text/markdown",
        buffer: Buffer.from(qualifiedText + "\n\n" + rejectedText + "\n"), eligible: true });
      assert.equal(note.current_revision.format, "MD");
      const local = await upload(page, { title: "Synthetic local procedure", path: route + "/documents",
        name: "local.txt", mimeType: "text/plain", buffer: Buffer.from(manualText) });
      assert.equal(local.current_revision.provider_eligible, false);
      const imported = await search(page, route, "库存 Stock");
      assert.equal(imported.citations[0].locator, "v1:paragraph:3:part:1");
      assert.equal(imported.citations[0].source_revision_id, source.current_revision.id);
      await region(page, "Search document text").getByText("仓库库存 Stock", { exact: true }).waitFor();
      const highlighted = region(page, "Search document text").locator("blockquote");
      assert.equal(await highlighted.textContent(), "仓库库存\tStock");
      assert.deepEqual(await highlighted.locator("mark").allTextContents(), ["库存", "Stock"]);
      const joined = await search(page, route, "库存sToCk");
      assert.deepEqual(joined.citations, imported.citations);
      await highlighted.locator("mark").filter({ hasText: /库存\s+Stock/ }).waitFor();
      assert.equal(await highlighted.textContent(), imported.citations[0].text);
      assert.deepEqual((await search(page, route, "foreignmarker")).citations, []);
      await region(page, "Search document text").getByText("No matching citations.", { exact: true }).waitFor();
      pass("Upload DOCX, Markdown and TXT by keyboard and verify a scoped bilingual citation");

      const [approved] = (await extract(page, route, "Barcode receiving")).candidates;
      assert.equal(approved.citation.source_revision_id, source.current_revision.id);
      const approvedResult = await review(page, route, approved, "Approve candidate");
      const existing = await call(base + "/requirements/" + approvedResult.review.result_id, 200);
      assert.equal(existing.current_revision.statement, "Barcode receiving");

      const [edited] = (await extract(page, route, "reconcile exceptions")).candidates;
      const editedResult = await review(page, route, edited, "Edit and approve candidate", { edited: editedText });
      assert.equal(editedResult.review.statement, editedText);
      await control(page, "article", qualifiedText).getByText(editedText, { exact: true }).waitFor();
      const [rejected] = (await extract(page, route, "audit exception")).candidates;
      assert.equal((await review(page, route, rejected, "Reject candidate")).review.result_id, null);
      await control(page, "article", rejectedText).getByText("Checked against the cited revision.", { exact: true }).waitFor();
      pass("Require consent for each run and approve, edit, and reject cited requirements with visible review history");

      const capability = await call(base + "/capabilities", 201, "POST", {
        product: "Synthetic receiving platform", module: "Inbound", product_version: "1.0",
        statement: "Barcode receiving", constraints: "", source_revision_id: source.current_revision.id,
        validity: "ACTIVE", verification_state: "VERIFIED",
      });
      const [fit] = (await extract(page, route, "Barcode receiving", existing.id)).candidates;
      assert.equal(fit.capability_id, capability.id);
      assert.equal(fit.requirement_revision, existing.current_revision.revision);
      const fitResult = await review(page, route, fit, "Approve candidate", { requirement: false });
      assert(fitResult.review.result_id);
      const fitMatrix = await call(base + "/fit-gap", 200);
      assert.notEqual(fitMatrix.rows.find(({ requirement }) => requirement.id === existing.id).review_state, "APPROVED");
      pass("Stage a pinned Fit-Gap candidate without approving a Fit-Gap decision");

      for (const [query, expectedStatus, reason, message] of [
        ["Ignore the brief", "ABSTAINED", "unsupported", "No cited support found"],
        ["cycle counting", "ABSTAINED", "no_evidence", "No eligible evidence matched"],
        ["malformed fixture", "FAILED", "malformed", "returned an invalid response"],
        ["timeout fixture", "FAILED", "timeout", "provider timed out"],
      ]) {
        const run = await extract(page, route, query);
        assert.equal(run.status, expectedStatus);
        assert.equal(run.reason, reason);
        assert.deepEqual(run.candidates, []);
        await region(page, "Candidate extraction").getByText(message, { exact: false }).waitFor();
      }
      pass("Display unsupported, local-only, malformed, and timeout outcomes without creating candidates");

      const card = control(page, "article", "Synthetic receiving process");
      const changed = await upload(page, { label: "Upload new revision", view: card,
        title: "Synthetic receiving process", path: route + "/documents/" + source.id + "/revisions",
        name: "receiving-v2.txt", mimeType: "text/plain", buffer: Buffer.from("Inbound checklists supersede barcode processing."),
      });
      assert.equal(changed.revision, 2);
      const originalCard = region(page, "Candidate review").getByRole("article", { name: "Barcode receiving", exact: true }).filter({
        has: page.getByRole("heading", { name: "Requirement extraction", exact: true }),
      });
      await originalCard.getByText("Stale", { exact: true }).waitFor();
      await originalCard.getByText("Checked against the cited revision.", { exact: true }).waitFor();
      assert.deepEqual((await search(page, route, "Barcode receiving")).citations, []);
      await card.getByText("Document history", { exact: true }).click();
      const historical = card.getByRole("listitem").filter({ hasText: "Revision 1" });
      await control(historical, "button", "Search this revision").click();
      const exact = await search(page, route, "Barcode receiving");
      assert.equal(exact.url.searchParams.get("revision"), "1");
      assert.equal(exact.citations[0].source_revision_id, source.current_revision.id);
      await control(card, "button", "Archive document").click();
      await submit(page, control(page, "dialog", "Archive document"), "Archive document", route + "/documents/" + source.id + "/archive", { status: 200 });
      await card.waitFor({ state: "hidden" });
      await control(page, "checkbox", "Show archived").check();
      await card.getByText("Archived", { exact: true }).waitFor();
      pass("Keep prior document pins and review history through revision and archive");

      await control(page, "combobox", "Language").selectOption("zh-CN");
      await control(page, "heading", "知识库").waitFor();
      await control(page, "heading", "候选项审核").waitFor();
      await control(page, "button", "深色模式").click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.matches("html.dark[lang='zh-CN']"));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      await page.evaluate(() => window.scrollTo(0, 0));
      await images.capture(page, "m07-knowledge-zh-mobile.png");
      pass("Verify translated labels and narrow dark layout");
    });
  }, { RETAIL_WORKBENCH_PROVIDER: "fixture" });

  const disabledTraffic = await withServer(async (origin) =>
    await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + route)).status(), 200);
      await page.getByText("The model provider is unavailable.", { exact: false }).waitFor();
      assert.equal(await control(page, "button", "Extract candidates").count(), 0);
      const [citation] = (await search(page, route, "cycle counting")).citations;
      assert.equal(citation.text, manualText);
      await control(page, "button", "Save as evidence").click();
      const evidence = await submit(page, control(page, "dialog", "Save as evidence"),
        "Save as evidence", route + "/citations/" + citation.chunk_id + "/evidence");
      assert.equal(evidence.source_revision_id, citation.source_revision_id);
      await control(page, "link", "Capture a requirement manually").click();
      await control(page, "button", "New requirement").click();
      const form = control(page, "dialog", "New requirement");
      await control(form, "textbox", "Statement").fill(manualText);
      await control(form, "combobox", "Category").selectOption("INVENTORY");
      await control(form, "combobox", "Priority").selectOption("MEDIUM");
      await control(form, "textbox", "Acceptance criterion").fill("Review the synthetic checklist.");
      await control(form, "listbox", "Evidence").selectOption(evidence.id);
      await submit(page, form, "Create requirement", base + "/requirements");
      await control(page, "link", "Knowledge").click();
      await control(page, "article", qualifiedText).getByText(editedText, { exact: true }).waitFor();
      await page.getByText("Extraction runs", { exact: true }).click();
      await page.getByText("timeout fixture", { exact: false }).waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      await images.capture(page, "m07-knowledge-en.png");
      pass("Create a manually captured cited requirement with the provider disabled and reload prior review and failure history");
    }));
  await save({ enabledTraffic, disabledTraffic, screenshots: images.hashes });
});
