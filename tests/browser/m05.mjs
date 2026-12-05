import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use npm run m05 -- <python-exe> <edge-exe> <evidence-dir>");
const { pass, save } = transcript("M05 Windows browser acceptance", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);
const scenarioName = "Synthetic store inventory value";
const assessmentName = "Synthetic store maturity";
const reviewer = "Synthetic finance reviewer";

async function enterLine(base, type, button, name, amounts) {
  const group = control(base, "group", type);
  await control(group, "button", button).click();
  await control(group, "textbox", "Line name").fill(name);
  await control(group, "textbox", "Annual amounts").fill(amounts);
}

function scenarioArticle(page) {
  return control(page, "article", scenarioName);
}

function reportArticle(page, status, version) {
  return control(page, "article", `${status} · Report version ${version}`);
}

function baseResult(view) {
  return control(view, "rowheader", "Base").locator("..");
}

await withInstance(python, async ({ withServer, env }) => {
  const traffic = await withServer(async (origin) => {
    const call = request.bind(null, origin);
    const project = await call("/projects", 201, "POST", { name: "Synthetic M05 browser project" });
    const scope = "/projects/" + project.id;
    const [rubric] = await call(scope + "/rubric/versions", 200);
    const assessment = await call(scope + "/assessments", 201, "POST", {
      name: assessmentName, rubric_version: rubric.version, answers: {}, priorities: {},
    });

    return await withBrowser(edge, origin, env, async (page) => {
      assert.equal((await page.goto(origin + scope)).status(), 200);
      await control(page, "link", "Value scenarios").click();
      await control(page, "button", "New scenario").click();
      const form = control(page, "dialog", "New scenario");
      await control(form, "textbox", "Scenario name").fill(scenarioName);
      await control(form, "textbox", "Assumptions").fill("Nominal undiscounted cash flows");
      await control(form, "textbox", "Risks").fill("Pilot adoption may vary");
      const base = control(form, "group", "Base");
      const initialCost = control(base, "textbox", "Initial cost");
      await initialCost.fill("-100000");
      assert.equal(await initialCost.evaluate((input) => input.validity.patternMismatch), true);
      await initialCost.fill("100000");
      await enterLine(base, "Recurring costs", "Add cost", "Annual maintenance", "10000");
      await enterLine(base, "Recurring benefits", "Add benefit", "Annual efficiency", "60000, 60000");
      await control(base, "textbox", "Annual COGS").fill("3650000");
      await control(base, "textbox", "Inventory days reduced").fill("5");
      await control(form, "button", "Create scenario").click();
      await control(form, "alert", "").waitFor();
      assert.match(await form.getByRole("alert").textContent(), /Check the values/);
      await control(control(base, "group", "Recurring benefits"), "textbox", "Annual amounts").fill("60000");
      const scenario = await submit(page, form, "Create scenario", scope + "/scenarios");
      const scenarioPath = scope + "/scenarios/" + scenario.id;
      const article = scenarioArticle(page);
      const result = baseResult(article);
      for (const value of ["USD 130,000.00", "USD 180,000.00", "38.4615%", "2 years"]) await control(result, "cell", value).waitFor();
      assert.equal(await control(result, "cell", "USD 50,000.00").count(), 2);
      await article.locator("summary").filter({ hasText: /^Base · Annual cash flows$/ }).click();
      await control(article, "table", "Base · Annual cash flows").waitFor();
      await images.capture(page, "m05-scenario.png");
      pass("Create and display the golden scenario, validate negative and uneven-length inputs, and show cash flows");

      await control(page, "link", "Reports").click();
      async function createDraft(locale) {
        await control(page, "button", "Create draft report").click();
        const draftForm = control(page, "dialog", "Create draft report");
        assert.equal(await control(draftForm, "combobox", "Document language").inputValue(), "en-US");
        if (locale) await control(draftForm, "combobox", "Document language").selectOption(locale);
        await control(draftForm, "combobox", "Assessment revision").selectOption(assessment.id);
        await control(draftForm, "combobox", "Scenario revision").selectOption(scenario.id);
        await control(draftForm, "textbox", "Additional risks, one per line").fill("Fixture rollout risk");
        return await submit(page, draftForm, "Create draft report", scope + "/exports");
      }
      const draft = await createDraft();
      const draftArticle = reportArticle(page, "Draft", 1);
      await control(draftArticle, "button", "Approve report").click();
      const approveForm = control(page, "dialog", "Approve report");
      await control(approveForm, "textbox", "Reviewer").fill(reviewer);
      await control(approveForm, "textbox", "Approval reason").fill("Reviewed the synthetic scope and calculations.");
      const approved = await submit(page, approveForm, "Approve report", scope + "/exports/" + draft.id + "/approve");
      const approvedArticle = reportArticle(page, "Approved", 2);
      await approvedArticle.getByText(reviewer, { exact: true }).waitFor();
      assert.equal(approved.series_id, draft.series_id);
      assert.equal(await control(draftArticle, "button", "Approve report").count(), 0);
      for (const [label, format] of [["CSV", "csv"], ["Markdown", "md"], ["HTML", "html"]]) {
        const file = approved.files.find((entry) => entry.format === format);
        const row = approvedArticle.getByRole("row").filter({ has: control(page, "link", label) });
        await control(row, "cell", file.sha256).waitFor();
        await control(row, "cell", new Intl.NumberFormat("en-US").format(file.byte_count)).waitFor();
        const pending = page.waitForEvent("download");
        await control(approvedArticle, "link", label).click();
        const download = await pending;
        const bytes = await readFile(await download.path());
        assert.equal(bytes.length, file.byte_count);
        assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
      }
      await images.capture(page, "m05-approved-report.png");
      pass("Approve an immutable report version and verify all three browser downloads against displayed metadata");

      const pendingDraft = await createDraft("zh-CN");
      assert.equal(pendingDraft.status, "DRAFT");
      const pendingHtml = page.waitForEvent("download");
      await reportArticle(page, "Draft", 1).filter({
        has: page.locator(`a[href="/api/v1${scope}/exports/${pendingDraft.id}/files/html"]`),
      }).getByRole("link", { name: "HTML", exact: true }).click();
      const chineseHtml = await readFile(await (await pendingHtml).path(), "utf8");
      assert.match(chineseHtml, /<html lang="zh-CN">/);
      assert.match(chineseHtml, /成熟度评分与覆盖率/);
      assert.match(chineseHtml, /Fixture rollout risk/);
      await control(page, "link", "Value scenarios").click();
      await control(scenarioArticle(page), "button", "Create revision").click();
      const reviseForm = control(page, "dialog", "Create revision");
      const benefits = control(control(reviseForm, "group", "Base"), "group", "Recurring benefits");
      await control(benefits, "textbox", "Annual amounts").fill("50000, 60000, 70000");
      const revised = await submit(page, reviseForm, "Create revision", scenarioPath + "/revisions");
      const currentArticle = scenarioArticle(page);
      assert.equal(revised.current_revision.revision, 2);
      await control(baseResult(currentArticle), "cell", "Varies by year").waitFor();
      await control(baseResult(currentArticle), "cell", "3 years").waitFor();
      await control(currentArticle, "button", "Scenario history").click();
      await currentArticle.getByText("Revision 1 · " + scenarioName + " · USD · Formula version 2", { exact: true }).click();
      const historical = control(currentArticle, "table", scenarioName + " · Revision 1");
      await control(baseResult(historical), "cell", "2 years").waitFor();
      await control(page, "link", "Reports").click();
      const stale = reportArticle(page, "Stale", 1).filter({
        has: page.locator(`a[href="/api/v1${scope}/exports/${pendingDraft.id}/files/csv"]`),
      });
      await stale.waitFor();
      assert.equal(await control(stale, "button", "Approve report").count(), 0);
      await reportArticle(page, "Approved", 2).waitFor();
      pass("Save an uneven revision, retain the original result, and mark dependent draft reports stale");

      await page.locator("#locale-picker").selectOption("zh-CN");
      await page.getByRole("heading", { level: 1, name: "报告", exact: true }).waitFor();
      await control(page, "link", "价值测算").click();
      await page.getByRole("heading", { level: 1, name: "价值测算", exact: true }).waitFor();
      await control(page, "rowheader", "基准").waitFor();
      pass("Switch scenario and report labels to Simplified Chinese");
    });
  });
  await save({ ...traffic, screenshots: images.hashes });
});
