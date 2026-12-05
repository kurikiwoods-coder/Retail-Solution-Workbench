import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, evidenceDirectory] = process.argv;
assert(python && evidenceDirectory, "Use npm run m03:api -- <python-exe> <evidence-dir>");
const rows = [];

function pass(check, detail) {
  const row = { check, result: "PASS", ...detail };
  rows.push(row);
  console.log(JSON.stringify(row));
}

function assertStats(result, inventory, overall = inventory) {
  assert.deepEqual(result.overall, overall);
  assert.deepEqual(result.dimensions.INVENTORY, inventory);
}

const baselineStats = { score: 3, answered: 3, applicable: 4, unknown: 1, not_applicable: 1, coverage: 0.75 };
const unknownStats = { score: null, answered: 0, applicable: 5, unknown: 5, not_applicable: 0, coverage: 0 };
const naStats = { score: null, answered: 0, applicable: 0, unknown: 0, not_applicable: 5, coverage: null };
const assessmentName = "Synthetic discovery baseline";
const sourceOrigin = "Synthetic fixture interview";
const sourceTitle = "Synthetic inventory interview";
const snippetLocator = "Interview §2, paragraph 1";
const originalExcerpt = "Cycle counts are reconciled every Monday.";
const revisedExcerpt = "Cycle counts are reconciled each Friday.";

await withInstance(python, async ({ withServer }) => {
  let writer;
  let project;
  let otherProject;
  let source;
  let originalRevision;
  let revisedSource;
  let evidence;
  let baseline;
  let updatedAssessment;
  let rubric;
  let weightedRubric;
  await withServer(async (origin, pid) => {
    writer = pid;
    const call = request.bind(null, origin);
    project = await call("/projects", 201, "POST", { name: "Synthetic convenience fixture" });
    otherProject = await call("/projects", 201, "POST", { name: "Synthetic specialty fixture" });
    const route = "/projects/" + project.id;
    const foreignRoute = "/projects/" + otherProject.id;
    const stakeholder = await call(route + "/stakeholders", 201, "POST", { name: "Synthetic inventory planner" });
    const sourceFields = {
      title: sourceTitle,
      type: "INTERVIEW",
      origin: sourceOrigin,
      authorization: "LOCAL_ONLY",
      stakeholder_id: stakeholder.id,
      content: "Synthetic notes.\n" + originalExcerpt,
    };
    source = await call(route + "/sources", 201, "POST", sourceFields);
    assert.equal(source.project_id, project.id);
    assert.equal(source.current_revision.revision, 1);
    assert.equal(source.current_revision.stakeholder_id, stakeholder.id);
    originalRevision = source.current_revision;
    assert.equal(originalRevision.sha256, createHash("sha256").update(sourceFields.content).digest("hex"));
    const evidenceFields = { source_revision_id: originalRevision.id, locator: snippetLocator, excerpt: originalExcerpt };
    await call(route + "/evidence", 422, "POST", { ...evidenceFields, excerpt: "Absent from source" });
    evidence = await call(route + "/evidence", 201, "POST", evidenceFields);
    assert.equal(evidence.project_id, project.id);
    assert.equal(evidence.source_id, source.id);
    assert.equal(evidence.source_revision_id, originalRevision.id);
    assert.equal(evidence.locator, snippetLocator);
    assert.equal(evidence.sha256, createHash("sha256").update(originalExcerpt).digest("hex"));
    const sourceRoute = route + "/sources/" + source.id;
    await call(sourceRoute + "/revisions", 409, "POST", { ...sourceFields, revision: 2 });
    revisedSource = await call(sourceRoute + "/revisions", 201, "POST", {
      ...sourceFields, revision: 1, content: "Synthetic revision.\n" + revisedExcerpt,
    });
    assert.equal(revisedSource.id, source.id);
    assert.equal(revisedSource.current_revision.revision, 2);
    assert.notEqual(revisedSource.current_revision.id, originalRevision.id);
    assert.notEqual(revisedSource.current_revision.sha256, originalRevision.sha256);
    const revisions = await call(sourceRoute + "/revisions", 200);
    assert.deepEqual(revisions.find(item => item.revision === 1), originalRevision);
    assert.deepEqual(revisions.find(item => item.revision === 2), revisedSource.current_revision);
    assert.deepEqual(await call(route + "/evidence/" + evidence.id, 200), evidence);
    pass("Two immutable interview revisions preserve the original evidence digest and locator", {
      revisions: revisions.length, locator: snippetLocator,
    });

    assert.deepEqual(await call(foreignRoute + "/sources", 200), []);
    assert.deepEqual(await call(foreignRoute + "/evidence", 200), []);
    assert.deepEqual(await call(foreignRoute + "/assessments", 200), []);
    const foreignSource = foreignRoute + "/sources/" + source.id;
    await call(foreignSource, 404);
    await call(foreignSource + "/revisions", 404, "POST", { ...sourceFields, revision: 2 });
    await call(foreignRoute + "/sources", 404, "POST", sourceFields);
    await call(foreignRoute + "/evidence", 404, "POST", evidenceFields);
    await call(foreignRoute + "/evidence/" + evidence.id, 404);
    pass("A second project has empty scoped lists and receives 404 for foreign discovery IDs", {
      rejectedForeignReadsAndMutations: 5,
    });

    const [defaultRubric] = await call(route + "/rubric/versions", 200);
    assert.equal(defaultRubric.version, 1);
    assert.equal(defaultRubric.dimensions.length, 8);
    const questions = Array.from({ length: 5 }, (_, index) => ({
      id: "INV-FIXTURE-" + (index + 1),
      dimension_id: "INVENTORY",
      prompt: "Synthetic inventory control " + (index + 1),
      weight: 1,
      anchor_1: "Manual and fragmented",
      anchor_3: "Standardized and partly integrated",
      anchor_5: "Measured and continuously improved",
    }));
    const rubricRoute = route + "/rubric/versions";
    const otherQuestions = defaultRubric.questions.filter(question => question.dimension_id !== "INVENTORY");
    const otherAnswers = Object.fromEntries(otherQuestions.map(question => [question.id, { value: "N/A" }]));
    const withOtherNotApplicable = expected => ({ ...expected, not_applicable: expected.not_applicable + otherQuestions.length });
    rubric = await call(rubricRoute, 201, "POST", {
      version: defaultRubric.version, dimensions: defaultRubric.dimensions, questions: [...questions, ...otherQuestions],
    });
    assert.equal(rubric.version, 2);
    const assessmentRoute = route + "/assessments";
    const [one, three, five, unknown, notApplicable] = questions;
    const answers = {
      ...otherAnswers,
      [one.id]: { value: 1, evidence_ids: [evidence.id] },
      [three.id]: { value: 3 },
      [five.id]: { value: 5 },
      [unknown.id]: { value: "UNKNOWN" },
      [notApplicable.id]: { value: "N/A" },
    };
    const priorities = {
      INVENTORY: { impact: "HIGH", feasibility: "MEDIUM", rationale: "Confirm alternate counting workflows." },
    };
    const input = { name: assessmentName, rubric_version: rubric.version, answers, priorities };
    baseline = await call(assessmentRoute, 201, "POST", input);
    const historical = baseline.current_revision;
    assert.equal(historical.revision, 1);
    assert.equal(historical.rubric_version, rubric.version);
    assertStats(historical.result, baselineStats, withOtherNotApplicable(baselineStats));
    assert.deepEqual(historical.answers[one.id].evidence_ids, [evidence.id]);
    assert.deepEqual(historical.priorities, priorities);
    pass("Anchored ratings 1, 3 and 5 yield 3 with coverage 3/4", baselineStats);

    const allUnknown = await call(assessmentRoute, 201, "POST", { ...input, name: "All Unknown", answers: {} });
    const naAnswers = { ...otherAnswers, ...Object.fromEntries(questions.map(question => [question.id, { value: "N/A" }])) };
    const allNa = await call(assessmentRoute, 201, "POST", { ...input, name: "All N/A", answers: naAnswers });
    assertStats(allUnknown.current_revision.result, unknownStats, { ...unknownStats, applicable: 12, unknown: 12 });
    assertStats(allNa.current_revision.result, naStats, withOtherNotApplicable(naStats));
    assert.equal(allUnknown.current_revision.answers[one.id].value, "UNKNOWN");
    pass("All-Unknown and all-N/A ratings retain distinct eligibility and coverage", {
      allUnknown: unknownStats, allNotApplicable: naStats,
    });

    const ownAssessment = assessmentRoute + "/" + baseline.id;
    await call(foreignRoute + "/assessments/" + baseline.id, 404);
    await call(foreignRoute + "/assessments", 404, "POST", { ...input, rubric_version: 1, answers: {
      "INVENTORY-1": { value: 1, evidence_ids: [evidence.id] },
    } });
    await call(ownAssessment + "/revisions", 409, "POST", { ...input, revision: 2 });
    const weightedQuestions = questions.map(question => ({ ...question, weight: question.id === one.id ? 4 : 1 }));
    weightedRubric = await call(rubricRoute, 201, "POST", {
      version: rubric.version, dimensions: rubric.dimensions, questions: [...weightedQuestions, ...otherQuestions],
    });
    assert.equal(weightedRubric.version, 3);
    assert.equal(weightedRubric.questions.find(question => question.id === one.id).weight, 4);
    assert.deepEqual(await call(ownAssessment, 200), baseline);
    updatedAssessment = await call(ownAssessment + "/revisions", 201, "POST", {
      ...input, revision: historical.revision, rubric_version: weightedRubric.version,
    });
    assert.equal(updatedAssessment.current_revision.revision, 2);
    assert.equal(updatedAssessment.current_revision.rubric_version, 3);
    const weightedStats = { ...baselineStats, score: 2 };
    assertStats(updatedAssessment.current_revision.result, weightedStats, withOtherNotApplicable(weightedStats));
    const history = await call(ownAssessment + "/revisions", 200);
    assert.deepEqual(history.find(item => item.revision === 1), historical);
    assert.deepEqual(history.find(item => item.revision === 2), updatedAssessment.current_revision);
    pass("Weight 4 changes the new score to 2 while original rubric and score stay versioned", {
      originalScore: 3, weightedScore: 2, originalRubric: 2, newRubric: 3, rejectedForeignAssessmentOperations: 2,
    });
  });

  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writer);
    const call = request.bind(null, origin);
    const route = "/projects/" + project.id;
    const sourceRoute = route + "/sources/" + source.id;
    const assessmentRoute = route + "/assessments/" + baseline.id;
    assert.deepEqual(await call(sourceRoute, 200), revisedSource);
    assert.deepEqual((await call(sourceRoute + "/revisions", 200)).find(item => item.revision === 1), originalRevision);
    assert.deepEqual(await call(route + "/evidence/" + evidence.id, 200), evidence);
    assert.deepEqual(await call(assessmentRoute, 200), updatedAssessment);
    assert.deepEqual((await call(assessmentRoute + "/revisions", 200)).find(item => item.revision === 1), baseline.current_revision);
    assert.deepEqual(await call(route + "/rubric/versions/2", 200), rubric);
    assert.deepEqual(await call(route + "/rubric/versions/3", 200), weightedRubric);
    const otherRoute = "/projects/" + otherProject.id;
    await call(otherRoute + "/evidence/" + evidence.id, 404);
    await call(otherRoute + "/assessments/" + baseline.id, 404);
    pass("Separate server process retains exact source, evidence, rubric and assessment histories");
  });
});

const summary = {
  suite: "M03 loopback HTTP acceptance", status: "PASS", checks: rows.length,
  node: process.version, platform: process.platform, architecture: process.arch,
};
console.log(JSON.stringify(summary));
await mkdir(evidenceDirectory, { recursive: true });
await writeFile(path.join(evidenceDirectory, "http-run.jsonl"), [...rows, summary].map(row => JSON.stringify(row)).join("\n") + "\n");
