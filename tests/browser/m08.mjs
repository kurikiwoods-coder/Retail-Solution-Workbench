import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use npm run m08 -- <python-exe> <edge-exe> <evidence-dir>");
const { pass, save } = transcript("M08 Windows browser acceptance", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);
const proposalTitle = "Synthetic specialty retailer rollout";
const processTitle = { AS_IS: "Current stock reconciliation", TO_BE: "Exception triage workflow" };
const sectionValues = {
  Scope: "Pilot exception handling in 20 specialty stores.",
  Exclusions: "Exclude automated purchase orders.",
  Risks: "Confirm ownership of unresolved counts.",
  Dependencies: "Store leads review the daily receiving ledger.",
  Assumptions: "Fixture accounts retain local access.",
  "Delivery roadmap": "Pilot at two stores, then review evidence for rollout.",
  "Acceptance criteria": "Verify a cited reconciliation and sign-off.",
};

async function processForm(page, base, kind, requirement, evidence, revise = false) {
  const phase = kind === "AS_IS" ? "AS-IS" : "TO-BE";
  const action = revise ? "Revise process" : "Create process";
  const panel = control(page, "region", phase);
  await control(panel, "button", action).press("Enter");
  const form = control(page, "dialog", action + " · " + phase);
  const title = revise ? processTitle[kind] + " v2" : processTitle[kind];
  await control(form, "textbox", "Title").fill(title);
  if (!revise) {
    const first = control(form, "group", "Step 1");
    await control(first, "textbox", "Step name").fill("Compare stock counts");
    await control(first, "listbox", "Requirements").selectOption(requirement.id);
    await control(first, "listbox", "Evidence").selectOption(evidence.id);
    await control(form, "button", "Add step").click();
    await control(control(form, "group", "Step 2"), "textbox", "Step name").fill(kind === "AS_IS" ? "Record variance" : "Assign exception");
    await control(form, "button", "Add transition").click();
    const transition = control(form, "group", "Transition 1");
    await control(transition, "combobox", "From step").selectOption("step-1");
    await control(transition, "combobox", "To step").selectOption("step-2");
    await control(transition, "textbox", "Transition label").fill("Variance found");
  }
  const saved = await submit(page, form, "Save process revision", base + "/processes/" + kind + "/revisions");
  assert.equal(saved.revision, revise ? 2 : 1);
  assert.equal(saved.edges.length, 1);
  assert.equal(saved.nodes[0].requirements[0].requirement_id, requirement.id);
  assert.equal(saved.nodes[0].evidence_ids[0], evidence.id);
  await control(panel, "img", "Process flow diagram · " + title).waitFor();
  await page.waitForFunction(alt => [...document.images].some(image => image.alt === alt && image.complete && image.naturalWidth > 0),
    "Process flow diagram · " + title);
  return saved;
}

async function download(page, link, hash, byteCount) {
  const pending = page.waitForEvent("download");
  await link.click();
  const artifact = await pending;
  const bytes = await readFile(await artifact.path());
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
  if (byteCount !== undefined) assert.equal(bytes.length, byteCount);
  return bytes;
}

function proposalCard(page, version) {
  return control(page, "article", proposalTitle + " · Version " + version);
}

await withInstance(python, async ({ withServer, env }) => {
  let base;
  let approved;
  let savedDocs;
  const activeTraffic = await withServer(async (origin) => {
    const call = request.bind(null, origin);
    const project = await call("/projects", 201, "POST", { name: "Synthetic 20-store specialty retailer" });
    const other = await call("/projects", 201, "POST", { name: "Synthetic isolated project" });
    base = "/projects/" + project.id;
    const proposalPath = base + "/solutions/proposals";
    const excerpt = "Store leads compare inventory and record variances.";
    const source = await call(base + "/sources", 201, "POST", {
      title: "Synthetic stock interview", type: "INTERVIEW", origin: "Synthetic fixture", authorization: "LOCAL_ONLY", content: excerpt,
    });
    const evidence = await call(base + "/evidence", 201, "POST", {
      source_revision_id: source.current_revision.id, locator: "Paragraph 1", excerpt,
    });
    const requirement = await call(base + "/requirements", 201, "POST", {
      statement: "Reconcile daily inventory.", category: "INVENTORY", priority: "HIGH", in_scope: true,
      acceptance_criterion: "Review variance records.", evidence_ids: [evidence.id],
    });
    return await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + base)).status(), 200);
      await control(page, "link", "Processes").click();
      const current = await processForm(page, base, "AS_IS", requirement, evidence);
      await processForm(page, base, "TO_BE", requirement, evidence);
      const svg = await download(page, control(control(page, "region", "AS-IS"), "link", "Download SVG"), current.diagram_sha256);
      assert.match(svg.toString(), /Compare stock counts/);
      pass("Create keyboard-accessible AS-IS and TO-BE process maps with evidence, pinned requirements and SVG previews");
      await page.evaluate(() => window.scrollTo(0, 0));
      await images.capture(page, "m08-processes-en.png");

      await control(page, "link", "Solutions").click();
      await control(page, "button", "Create proposal draft").click();
      const draftForm = control(page, "dialog", "Create proposal draft");
      await control(draftForm, "textbox", "Title").fill(proposalTitle);
      const first = control(draftForm, "group", "Solution option 1");
      await control(first, "textbox", "Option title").fill("Store-led pilot");
      await control(first, "textbox", "Description").fill("Run a manual pilot with daily store review.");
      await control(first, "listbox", "Evidence").selectOption(evidence.id);
      await control(first, "listbox", "Requirements").selectOption(requirement.id);
      await control(draftForm, "button", "Add option").click();
      const second = control(draftForm, "group", "Solution option 2");
      await control(second, "textbox", "Option title").fill("Delayed rollout");
      await control(second, "textbox", "Description").fill("Collect more exception counts before piloting.");
      await control(second, "radio", "Selected option").check();
      await control(first, "radio", "Selected option").check();
      for (const [label, value] of Object.entries(sectionValues)) await control(draftForm, "textbox", label).fill(value);
      const draft = await submit(page, draftForm, "Create proposal draft", proposalPath);
      assert.equal(draft.status, "DRAFT");
      assert.deepEqual(draft.options.map(({ selected }) => selected), [true, false]);

      const draftCard = proposalCard(page, draft.version);
      await draftCard.getByText("Proposal details", { exact: true }).click();
      await draftCard.getByText(sectionValues.Exclusions, { exact: true }).waitFor();
      await control(draftCard, "button", "Approve proposal").click();
      const approval = control(page, "dialog", "Approve proposal");
      await control(approval, "textbox", "Reviewer").fill("Synthetic approver");
      await control(approval, "textbox", "Approval rationale").fill("The pilot scope and process evidence are aligned.");
      approved = await submit(page, approval, "Approve proposal", proposalPath + "/" + draft.id + "/approve");
      assert.equal(approved.status, "APPROVED");
      const approvedCard = proposalCard(page, approved.version);
      await approvedCard.getByText("Synthetic approver", { exact: true }).waitFor();
      const titles = { DOCX: "Download DOCX", HTML: "Download HTML", AS_IS_SVG: "Download AS-IS SVG", TO_BE_SVG: "Download TO-BE SVG" };
      savedDocs = new Map();
      for (const file of approved.files) {
        savedDocs.set(file.format, await download(page, control(approvedCard, "link", titles[file.format]), file.sha256, file.byte_count));
      }
      assert.deepEqual([...savedDocs.keys()].sort(), Object.keys(titles).sort());
      assert.match(savedDocs.get("HTML").toString(), /Exclude automated purchase orders/);
      assert.equal(savedDocs.get("DOCX").subarray(0, 2).toString(), "PK");
      pass("Draft and approve a two-option proposal, then verify the four immutable file downloads", { files: savedDocs.size });

      await control(page, "link", "Processes").click();
      await processForm(page, base, "TO_BE", requirement, evidence, true);
      const targetPanel = control(page, "region", "TO-BE");
      await control(targetPanel, "combobox", "Revision history").selectOption("1");
      await control(targetPanel, "img", "Process flow diagram · " + processTitle.TO_BE).waitFor();
      await control(page, "link", "Solutions").click();
      await proposalCard(page, approved.version).getByText(/Approved.*Stale/).waitFor();
      const docx = approved.files.find(({ format }) => format === "DOCX");
      const bytes = await download(page, control(proposalCard(page, approved.version), "link", "Download DOCX"), docx.sha256, docx.byte_count);
      assert.deepEqual(bytes, savedDocs.get("DOCX"));
      pass("Open an earlier process revision and preserve approved proposal bytes after the process changes");

      await control(page, "combobox", "Language").selectOption("zh-CN");
      await control(page, "heading", "解决方案").waitFor();
      await control(page, "heading", "提案版本").waitFor();
      await control(page, "button", "深色模式").click();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForFunction(() => document.documentElement.matches("html.dark[lang='zh-CN']"));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      await page.evaluate(() => window.scrollTo(0, 0));
      await images.capture(page, "m08-proposals-zh-mobile.png");
      await control(page, "combobox", "当前项目").selectOption(other.id);
      await page.waitForURL(origin + "/projects/" + other.id + "/solutions");
      await page.getByText("暂无提案。", { exact: true }).waitFor();
      assert.equal(await page.getByText(proposalTitle, { exact: false }).count(), 0);
      pass("Verify the Chinese narrow dark layout and project isolation");
    });
  });

  const restartTraffic = await withServer(async (origin) =>
    await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + base + "/solutions")).status(), 200);
      const card = proposalCard(page, approved.version);
      await card.getByText(/Approved.*Stale/).waitFor();
      const file = approved.files.find(({ format }) => format === "DOCX");
      assert.deepEqual(await download(page, control(card, "link", "Download DOCX"), file.sha256, file.byte_count),
        savedDocs.get("DOCX"));
      pass("Reload the approved proposal and identical DOCX bytes after application restart");
    }));
  await save({ activeTraffic, restartTraffic, screenshots: images.hashes });
});
