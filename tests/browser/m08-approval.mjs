import assert from "node:assert/strict";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidenceDirectory] = process.argv;
assert(python && edge && evidenceDirectory, "Use m08-approval.mjs <python-exe> <edge-exe> <evidence-dir>");
const { pass, save } = transcript("UI-01 proposal approval state", evidenceDirectory);
const images = screenshots(python, evidenceDirectory);
const cases = [
  {
    locale: "en-US", viewport: { width: 1440, height: 960 },
    version: "Version", approve: "Approve proposal", reviewer: "Reviewer", rationale: "Approval rationale",
    approvedAs: "Approved as version", draft: "Draft", approved: "Approved",
    details: "Proposal details", download: "Download DOCX",
    solutions: "Solutions", processes: "Processes", enableDark: "Dark mode",
  },
  {
    locale: "zh-CN", viewport: { width: 390, height: 844 },
    version: "版本", approve: "批准提案", reviewer: "审核人", rationale: "审批依据",
    approvedAs: "已批准为版本", draft: "草稿", approved: "已批准",
    details: "提案详情", download: "下载 DOCX",
    solutions: "解决方案", processes: "流程", enableDark: "深色模式",
  },
];

const title = "Receiving pilot · 门店收货试点";
const scope = "Synthetic pilot scope · 合成试点范围";
const fields = {
  title, as_is_revision: 1, to_be_revision: 1,
  scope, exclusions: "Automation", risks: "Training", assumptions: "Synthetic project",
  dependencies: "Store staff", roadmap: "Run a pilot", acceptance_criteria: "Review the receiving log",
  options: [{
    title: "Store-led pilot", description: "Validate receiving manually.", selected: true,
    capabilities: [], requirements: [], evidence_ids: [],
  }],
};
const approval = { reviewer: "Synthetic operations lead", rationale: "Reviewed the pilot scope." };

async function exercise(call, origin, page, scenario) {
  const { locale, viewport } = scenario;
  const project = await call("/projects", 201, "POST", { name: "Approval state fixture " + locale });
  const base = "/projects/" + project.id;
  const route = base + "/solutions/proposals";
  for (const kind of ["AS_IS", "TO_BE"]) {
    await call(base + "/processes/" + kind + "/revisions", 201, "POST", {
      revision: 0, title: kind === "AS_IS" ? "Current receiving" : "Planned receiving",
      nodes: [{ id: "receive", label: "Receive delivered stock" }], edges: [],
    });
  }
  const draft = await call(route, 201, "POST", fields);
  const draftPath = route + "/" + draft.id;
  const solutionsUrl = origin + base + "/solutions";
  await page.setViewportSize(viewport);
  await page.goto(solutionsUrl);
  if (locale === "zh-CN") {
    await control(page, "combobox", "Language").selectOption(locale);
  }
  const card = version => control(page, "article", title + " · " + scenario.version + " " + version);
  const draftCard = card(draft.version);
  const approvalAction = control(draftCard, "button", scenario.approve);
  await approvalAction.waitFor();
  assert(await approvalAction.isEnabled());
  await approvalAction.click();
  const dialog = control(page, "dialog", scenario.approve);
  await control(dialog, "textbox", scenario.reviewer).fill(approval.reviewer);
  await control(dialog, "textbox", scenario.rationale).fill(approval.rationale);
  const approved = await submit(page, dialog, scenario.approve, draftPath + "/approve");
  assert.equal(approved.status, "APPROVED");
  assert.equal(approved.parent_id, draft.id);
  pass("Initial approval succeeds through the displayed form", { locale, viewport, httpStatus: 201 });

  async function verifyCards() {
    const approvedCard = card(approved.version);
    await draftCard.getByText(scenario.approvedAs + " " + approved.version, { exact: true }).waitFor();
    await draftCard.getByText(scenario.draft + " ·", { exact: false }).waitFor();
    await approvedCard.getByText(scenario.approved + " ·", { exact: false }).waitFor();
    await approvedCard.getByText(approval.reviewer, { exact: true }).waitFor();
    await control(approvedCard, "link", scenario.download).waitFor();
    assert.equal(await approvalAction.count(), 0);
    assert.equal(await control(approvedCard, "button", scenario.approve).count(), 0);
    assert.equal(await page.locator("html").getAttribute("lang"), locale);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  }

  async function captureTheme(theme) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await images.capture(page, locale + "-" + theme + ".png");
    if (locale === "zh-CN") {
      await draftCard.getByText(scenario.approvedAs + " " + approved.version, { exact: true }).scrollIntoViewIfNeeded();
      await images.capture(page, locale + "-draft-" + theme + ".png");
    }
  }

  await verifyCards();
  await draftCard.getByText(scenario.details, { exact: true }).click();
  await draftCard.getByText(scope, { exact: true }).waitFor();
  await draftCard.getByText(scenario.details, { exact: true }).click();
  pass("Historical draft details and approved child are visible, with no approval action", { locale });

  await page.reload();
  await verifyCards();
  assert.equal(await page.locator("html").evaluate(root => root.classList.contains("dark")), false);
  await captureTheme("light");
  pass("Reload preserves both version cards and localized status in light mode", { locale });

  await control(page, "button", scenario.enableDark).click();
  await control(page, "link", scenario.processes).click();
  await page.waitForURL(origin + base + "/processes");
  await control(page, "link", scenario.solutions).click();
  await page.waitForURL(solutionsUrl);
  await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
  await verifyCards();
  await captureTheme("dark");
  pass("Navigating away and back preserves both version cards and localized status in dark mode", { locale });

  const duplicate = await call(draftPath + "/approve", 409, "POST", approval);
  assert.equal(duplicate.error.code, "already_approved");
  const records = await call(route, 200);
  assert.deepEqual(records.map(record => record.id), [approved.id, draft.id]);
  assert.equal(records[1].approved_child_version, approved.version);
  pass("Duplicate POST is rejected and the project still has exactly two proposal versions", {
    locale, httpStatus: 409, error: duplicate.error.code, proposalCount: records.length,
  });
}

await withInstance(python, async ({ withServer, env }) => {
  const traffic = await withServer(async origin => {
    const results = {};
    for (const scenario of cases) {
      results[scenario.locale] = await withBrowser(edge, origin, env, page =>
        exercise(request.bind(null, origin), origin, page, scenario));
    }
    return results;
  });
  await save({ traffic, screenshots: images.hashes });
});
