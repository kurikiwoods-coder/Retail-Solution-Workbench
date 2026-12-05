import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { request, withInstance } from "./m02-runtime.mjs";
import { transcript } from "./browser-evidence.mjs";

const [, , python, evidenceDirectory] = process.argv;
assert(python && evidenceDirectory, "Use npm run m05:api -- <python-exe> <evidence-dir>");
const { pass, save } = transcript("M05 Fixture A loopback HTTP acceptance", evidenceDirectory, "fixture-a-http.jsonl");

const projectInput = {
  name: "PROJ-A 50-store synthetic convenience chain",
  scope: "Inventory, replenishment and POS",
  exclusions: "Central payroll replacement",
  systems: "Synthetic POS and inventory",
  assumptions: "Fifty stores follow the synthetic process",
  store_count: 50,
};
const interviewLocator = "访谈 §2",
  reportLocator = "运营报告 §4";
const interviewText = "门店每日查看库存可用量，安排补货。";
const reportText = "运营报告核对 POS 销售和库存变动。";
const requirementSpecs = [
  ["Show current store stock", "STANDARD"],
  ["Display replenishment quantities", "STANDARD"],
  ["List item master stock units", "STANDARD"],
  ["Report POS movement counts", "STANDARD"],
  ["Configure reorder days", "CONFIGURATION"],
  ["Configure per-store inventory minimums", "CONFIGURATION"],
  ["Link warehouse allocation data", "INTEGRATION"],
  ["Customize exception workflow", "CUSTOMIZATION"],
  ["Support legacy receipt reversal", "UNSUPPORTED"],
  ["Confirm unverified POS return mapping", "UNKNOWN"],
  ["+Provision centralized payroll", null],
];
const categoryCounts = {
  STANDARD: 4, CONFIGURATION: 2, INTEGRATION: 1, CUSTOMIZATION: 1, UNSUPPORTED: 1, UNKNOWN: 1,
};
const risks = ["Synthetic pilot data quality and adoption risk", "+Escalate unchecked assumptions"];

function variant(benefits, initial = "100000") {
  return {
    initial_cost: initial,
    recurring_costs: [{ id: "support", label: "Annual support", currency: "USD", amounts: ["10000"], assumption: "Fixed annual service" }],
    recurring_benefits: [{ id: "labor", label: "Recurring workflow efficiency", currency: "USD", amounts: [benefits], assumption: "Documented synthetic labor saving" }],
    inventory: { annual_cogs: "3650000", days_reduced: "5" },
  };
}

function scenarioInput() {
  return {
    name: "Synthetic P0 golden value",
    currency: "USD",
    horizon_years: 3,
    assumptions: "Nominal cash flows over three years",
    risks: "Pilot adoption may vary",
    variants: { LOW: variant("40000"), BASE: variant("60000"), HIGH: variant("80000") },
  };
}

async function download(origin, route, file) {
  const response = await fetch(origin + "/api/v1" + route + "/files/" + file.format, {
    signal: AbortSignal.timeout(8000),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-disposition") ?? "", /^attachment;\s*filename=/i);
  const bytes = Buffer.from(await response.arrayBuffer());
  const digest = createHash("sha256").update(bytes).digest("hex");
  assert.equal(digest, file.sha256);
  assert.equal(bytes.length, file.byte_count);
  return { bytes, text: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
}

function assertGolden(result) {
  assert.equal(Number(result.tco), 130000);
  assert.equal(Number(result.annual_net_benefit), 50000);
  assert(Math.abs(Number(result.roi_ratio) - 5 / 13) < 1e-12);
  assert.equal(Number(result.payback_years), 2);
  assert.equal(result.payback_status, "ACHIEVED");
  assert.equal(Number(result.inventory_capital_release), 50000);
  assert.equal(Number(result.total_benefits), 180000);
}

async function verifyReport(origin, route, report, requirementUids) {
  assert.deepEqual(report.files.map(file => file.format).sort(), ["csv", "html", "md"]);
  const files = new Map();
  for (const file of report.files) {
    const payload = await download(origin, route, file);
    files.set(file.format, payload);
  }
  for (const format of ["md", "html"]) {
    const { text } = files.get(format);
    const displayText = format === "md" ? text.replaceAll("\\", "") : text;
    for (const value of [
      projectInput.name, "Synthetic P0 golden value", interviewText, reportText, interviewLocator, reportLocator,
      risks[0], projectInput.exclusions, "6/10", "3/4", "130000", "38.4615%",
    ]) {
      assert(displayText.includes(value), format + " misses " + value);
    }
    for (const uid of requirementUids) assert(displayText.includes(uid), format + " misses " + uid);
    assert.match(text, report.status === "DRAFT" ? /draft/i : /approved/i);
  }
  const csv = files.get("csv").text;
  for (const uid of requirementUids) assert(csv.includes(uid), "CSV misses " + uid);
  assert(csv.startsWith("section,field,value\r\n"), "CSV has a machine-readable header");
  assert(csv.includes(interviewLocator) && csv.includes(reportLocator), "CSV contains both UTF-8 evidence locators");
  assert(csv.includes(",'+Escalate unchecked assumptions"), "CSV neutralizes formula-leading user text");
  const html = files.get("html").text;
  assert.match(html, /<html[\s>]/i);
  assert.doesNotMatch(html, /<script\b|(?:src|href)\s*=\s*["']https?:/i);
  return files;
}

let draftSamples;
let approvedSamples;
await withInstance(python, async ({ withServer }) => {
  let writer;
  let project;
  let scenario;
  let assessment;
  let matrix;
  let draft;
  let approved;
  let draftFiles;
  let approvedFiles;
  let projectRoute;
  let approvedRoute;
  let draftRoute;
  let evidenceSnapshots;
  let reportSource;
  const uids = [];
  await withServer(async (origin, pid) => {
    writer = pid;
    const call = request.bind(null, origin);
    const customer = await call("/customers", 201, "POST", { name: "Synthetic convenience operator" });
    project = await call("/projects", 201, "POST", { ...projectInput, customer_id: customer.id });
    const foreign = await call("/projects", 201, "POST", { name: "PROJ-B isolated specialty control" });
    projectRoute = "/projects/" + project.id;
    const foreignRoute = "/projects/" + foreign.id;
    const stakeholder = await call(projectRoute + "/stakeholders", 201, "POST", {
      name: "Synthetic retail operations lead", role: "Store operations",
    });
    const author = { authorization: "LOCAL_ONLY", origin: "Synthetic Fixture A", stakeholder_id: stakeholder.id };
    let interview = await call(projectRoute + "/sources", 201, "POST", {
      ...author, title: "Fixture A interview", type: "INTERVIEW", content: "Initial notes. " + interviewText,
    });
    interview = await call(projectRoute + "/sources/" + interview.id + "/revisions", 201, "POST", {
      ...author, revision: 1, title: "Fixture A interview", type: "INTERVIEW", content: "Accepted notes. " + interviewText,
    });
    const report = await call(projectRoute + "/sources", 201, "POST", {
      ...author, title: "Fixture A operations report", type: "REPORT", content: reportText,
    });
    reportSource = { id: report.id, fields: { ...author, title: "Fixture A operations report", type: "REPORT" } };
    const catalog = await call(projectRoute + "/sources", 201, "POST", {
      ...author, title: "Synthetic capability catalog", type: "REPORT",
      content: "Synthetic inventory and POS controls are verified for acceptance only.",
    });
    evidenceSnapshots = [];
    for (const [source, locator, excerpt] of [
      [interview, interviewLocator, interviewText], [report, reportLocator, reportText],
    ]) {
      evidenceSnapshots.push(await call(projectRoute + "/evidence", 201, "POST", {
        source_revision_id: source.current_revision.id, locator, excerpt,
      }));
    }

    const [defaultRubric] = await call(projectRoute + "/rubric/versions", 200);
    const questions = Array.from({ length: 5 }, (_, index) => ({
      id: "FIXTURE-A-" + (index + 1),
      dimension_id: "INVENTORY",
      prompt: "Synthetic inventory maturity control " + (index + 1),
      weight: 1,
      anchor_1: "Manual", anchor_3: "Standardized", anchor_5: "Improving",
    }));
    const otherQuestions = defaultRubric.questions.filter(question => question.dimension_id !== "INVENTORY");
    const rubric = await call(projectRoute + "/rubric/versions", 201, "POST", {
      version: defaultRubric.version, dimensions: defaultRubric.dimensions, questions: [...questions, ...otherQuestions],
    });
    const answers = Object.fromEntries([1, 3, 5, "UNKNOWN", "N/A"].map((value, index) => [
      questions[index].id, { value, ...(index < 3 ? { evidence_ids: [evidenceSnapshots[index % 2].id] } : {}) },
    ]));
    for (const question of otherQuestions) answers[question.id] = { value: "N/A" };
    assessment = await call(projectRoute + "/assessments", 201, "POST", {
      name: "Fixture A maturity", rubric_version: rubric.version, answers, priorities: {
        INVENTORY: { impact: "HIGH", feasibility: "MEDIUM", rationale: "Prioritize stock availability first" },
      },
    });
    assert.deepEqual(assessment.current_revision.result.overall, {
      score: 3, answered: 3, applicable: 4, coverage: 0.75, unknown: 1, not_applicable: 8,
    });
    pass("Fixture A has a 50-store project, two scoped locators and a maturity score of 3 at 3/4 coverage", {
      storeCount: project.store_count, locators: [interviewLocator, reportLocator], score: 3, answered: 3, applicable: 4,
    });

    const capability = await call(projectRoute + "/capabilities", 201, "POST", {
      product: "Synthetic POS Inventory", module: "Inventory", product_version: "1.0",
      statement: "Supports synthetic stock counts, replenishment rules and POS reconciliation",
      constraints: "Only the synthetic fixture catalog is verified", source_revision_id: catalog.current_revision.id,
      validity: "ACTIVE", verification_state: "VERIFIED",
    });
    for (const [index, [statement, category]] of requirementSpecs.entries()) {
      const requirement = await call(projectRoute + "/requirements", 201, "POST", {
        statement, category: index >= 3 && index !== 4 && index !== 5 ? "STORE_OPERATIONS" : "INVENTORY",
        stakeholder_id: stakeholder.id, priority: "HIGH", acceptance_criterion: "Confirm synthetic expected output",
        in_scope: category !== null, evidence_ids: [evidenceSnapshots[index % 2].id],
      });
      uids.push(requirement.uid);
      if (!category) continue;
      const route = projectRoute + "/requirements/" + requirement.id;
      const candidateIds = [];
      if (index < 8) {
        const candidate = await call(route + "/candidates", 201, "POST", {
          revision: 1, capability_id: capability.id, capability_revision: 1,
        });
        candidateIds.push(candidate.id);
        assert.deepEqual(await call(route + "/reviews", 200), []);
      }
      await call(route + "/reviews", 201, "POST", {
        revision: 1, previous_review_id: null, candidate_ids: candidateIds,
        status: "APPROVED", category, reviewer: "Synthetic human reviewer", rationale: "Manual Fixture A review",
        assumptions: "Sample operating model", constraints: "Subject to pilot validation", critical_blocker: index === 8,
      });
    }
    matrix = await call(projectRoute + "/fit-gap", 200);
    assert.equal(matrix.rows.length, 11);
    assert.deepEqual(matrix.summary, {
      numerator: 6, denominator: 10, coverage: 0.6, category_counts: categoryCounts, critical_blockers: 1,
    });
    pass("Fixture A reaches 60 percent reviewed Fit-Gap coverage and keeps payroll out of scope", matrix.summary);

    const scenarioRoute = projectRoute + "/scenarios";
    for (const broken of [
      { mutation: input => { input.variants.BASE.initial_cost = "-1"; } },
      { mutation: input => { input.variants.BASE.recurring_benefits[0].currency = "EUR"; } },
      { mutation: input => { input.variants.BASE.recurring_benefits.push(input.variants.BASE.recurring_benefits[0]); } },
      { mutation: input => { input.variants.BASE.recurring_benefits[0].amounts = ["1", "2"]; } },
    ]) {
      const invalid = scenarioInput();
      broken.mutation(invalid);
      await call(scenarioRoute, 422, "POST", invalid);
    }
    assert.deepEqual(await call(scenarioRoute, 200), []);
    scenario = await call(scenarioRoute, 201, "POST", scenarioInput());
    assertGolden(scenario.current_revision.results.BASE);
    assert.equal(scenario.current_revision.formula_version, "2");
    await call(foreignRoute + "/scenarios/" + scenario.id, 404);
    pass("Fixture A meets all financial goldens and invalid scenario requests leave no persisted records", {
      tco: 130000, annualNet: 50000, roiPercent: 38.4615, paybackYears: 2, workingCapitalRelease: 50000,
      invalidCases: 4,
    });

    const exportInput = {
      assessment_id: assessment.id, assessment_revision: assessment.current_revision.revision,
      scenario_id: scenario.id, scenario_revision: scenario.current_revision.revision, risks,
    };
    await call(foreignRoute + "/exports", 404, "POST", exportInput);
    draft = await call(projectRoute + "/exports", 201, "POST", exportInput);
    assert.equal(draft.status, "DRAFT");
    assert.equal(draft.version, 1);
    draftRoute = projectRoute + "/exports/" + draft.id;
    draftFiles = await verifyReport(origin, draftRoute, draft, uids);
    approved = await call(draftRoute + "/approve", 201, "POST", {
      reviewer: "Synthetic human reviewer", reason: "Verified calculations and scope",
    });
    assert.equal(approved.status, "APPROVED");
    assert.equal(approved.version, 2);
    assert.equal(approved.series_id, draft.series_id);
    assert.notEqual(approved.id, draft.id);
    assert.equal(approved.reviewer, "Synthetic human reviewer");
    approvedRoute = projectRoute + "/exports/" + approved.id;
    approvedFiles = await verifyReport(origin, approvedRoute, approved, uids);
    assert.deepEqual(await call(draftRoute, 200), draft);
    await call(foreignRoute + "/exports/" + approved.id, 404);
    const foreignFile = await fetch(origin + "/api/v1" + foreignRoute + "/exports/" + approved.id + "/files/html");
    assert.equal(foreignFile.status, 404);
    pass("Draft and human-approved exports preserve provenance and valid UTF-8 CSV, Markdown and static HTML", {
      seriesVersions: [1, 2], formats: ["csv", "md", "html"], requirements: uids.length,
      draftDigests: Object.fromEntries(draft.files.map(file => [file.format, file.sha256])),
      approvedDigests: Object.fromEntries(approved.files.map(file => [file.format, file.sha256])),
    });
  });

  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writer);
    const call = request.bind(null, origin);
    assert.deepEqual(await call(projectRoute, 200), project);
    assert.deepEqual(await call(projectRoute + "/assessments/" + assessment.id, 200), assessment);
    assert.deepEqual(await call(projectRoute + "/scenarios/" + scenario.id, 200), scenario);
    assert.deepEqual(await call(projectRoute + "/fit-gap", 200), matrix);
    for (const item of evidenceSnapshots) assert.deepEqual(await call(projectRoute + "/evidence/" + item.id, 200), item);
    for (const [route, metadata, expected] of [[draftRoute, draft, draftFiles], [approvedRoute, approved, approvedFiles]]) {
      assert.deepEqual(await call(route, 200), metadata);
      for (const file of metadata.files) {
        assert.deepEqual((await download(origin, route, file)).bytes, expected.get(file.format).bytes);
      }
    }
    pass("A separate FastAPI process preserves exact project, maturity, Fit-Gap, value, evidence and report bytes", {
      unchangedEvidenceLocators: 2, unchangedReports: 2, unchangedFiles: 6,
    });

    const { revision, name, currency, horizon_years, assumptions, risks, variants } = scenario.current_revision;
    const revisedScenario = await call(projectRoute + "/scenarios/" + scenario.id + "/revisions", 201, "POST", {
      revision, name: name + " revised", currency, horizon_years, assumptions, risks, variants,
    });
    assert.equal(revisedScenario.current_revision.revision, revision + 1);
    const staleDraft = await call(draftRoute, 200);
    assert.equal(staleDraft.status, "STALE");
    assert.deepEqual(await call(approvedRoute, 200), approved);
    for (const file of staleDraft.files) {
      assert.deepEqual((await download(origin, draftRoute, file)).bytes, draftFiles.get(file.format).bytes);
    }
    const references = {
      assessment_id: assessment.id, assessment_revision: assessment.current_revision.revision,
      scenario_id: scenario.id, scenario_revision: revisedScenario.current_revision.revision, risks: [],
    };
    const isolatedDraft = await call(projectRoute + "/exports", 201, "POST", references);
    await call(projectRoute + "/scenarios/" + scenario.id + "/revisions", 201, "POST", {
      revision: revisedScenario.current_revision.revision, name, currency, horizon_years, assumptions, risks, variants,
    });
    await call(projectRoute + "/exports/" + isolatedDraft.id + "/approve", 409, "POST", {
      reviewer: "Synthetic human reviewer", reason: "A later revision exists",
    });
    pass("Revising a scenario blocks stale approval and preserves every earlier export byte");

    await call(projectRoute + "/sources/" + reportSource.id + "/revisions", 201, "POST", {
      ...reportSource.fields, revision: 1, content: reportText + " Superseding source revision.",
    });
    const stale = await call(projectRoute + "/exports", 201, "POST", {
      ...references, scenario_revision: revisedScenario.current_revision.revision + 1,
    });
    const staleRoute = projectRoute + "/exports/" + stale.id;
    assert.equal(stale.status, "STALE");
    assert.deepEqual(await call(staleRoute, 200), stale);
    const staleMarkers = {
      csv: "Report version,Status,STALE",
      md: "| Status | STALE |",
      html: '<th scope="row">Status</th><td>STALE</td>',
    };
    for (const file of stale.files) {
      const { text } = await download(origin, staleRoute, file);
      assert(text.includes(staleMarkers[file.format]), "Incorrect generated status in " + file.format);
    }
    const conflict = await call(staleRoute + "/approve", 409, "POST", {
      reviewer: "Synthetic human reviewer", reason: "A later source revision exists",
    });
    assert.equal(conflict.error.code, "stale_report");
    assert.deepEqual(await call(approvedRoute, 200), approved);
    for (const file of approved.files) {
      assert.deepEqual((await download(origin, approvedRoute, file)).bytes, approvedFiles.get(file.format).bytes);
    }
    pass("DATA-02 reports generated with stale source evidence carry STALE in all downloads and refuse approval",
      { status: stale.status, formats: stale.files.map(file => file.format), approval: 409, preservedApprovedFiles: 3 });
    draftSamples = draftFiles;
    approvedSamples = approvedFiles;
  });
});

const sampleFolder = path.join(evidenceDirectory, "reports");
await mkdir(sampleFolder, { recursive: true });
for (const [status, files] of [["draft", draftSamples], ["approved", approvedSamples]]) {
  for (const [format, file] of files) {
    const name = `fixture-a-${status}.${format}`;
    if (format === "csv") {
      await writeFile(path.join(sampleFolder, name + ".b64"), file.bytes.toString("base64") + "\n");
    } else {
      await writeFile(path.join(sampleFolder, name), file.bytes);
    }
  }
}
await save();
