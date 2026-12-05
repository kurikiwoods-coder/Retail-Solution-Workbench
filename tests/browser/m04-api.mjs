import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, evidenceDirectory] = process.argv;
assert(python && evidenceDirectory, "Use npm run m04:api -- <python-exe> <evidence-dir>");

const rows = [];
const excerpts = [
  "The pilot requires inventory replenishment for its first store.",
  "The pilot requires inventory replenishment for its remaining stores.",
];
const categories = [
  "STANDARD", "STANDARD", "STANDARD", "STANDARD", "CONFIGURATION", "CONFIGURATION",
  "INTEGRATION", "CUSTOMIZATION", "UNSUPPORTED", "UNKNOWN",
];
const initialCounts = {
  STANDARD: 4, CONFIGURATION: 2, INTEGRATION: 1, CUSTOMIZATION: 1, UNSUPPORTED: 1, UNKNOWN: 1,
};

function pass(check, detail) {
  const row = { check, result: "PASS", ...detail };
  rows.push(row);
  console.log(JSON.stringify(row));
}

function itemFor(matrix, requirement) {
  const item = matrix.rows.find(row => row.requirement.id === requirement.id);
  assert(item, "Missing matrix row " + requirement.uid);
  return item;
}

await withInstance(python, async ({ withServer }) => {
  let writer;
  let scope;
  let foreign;
  let persisted;
  let staleRequirement;
  let staleReview;
  await withServer(async (origin, pid) => {
    writer = pid;
    const call = request.bind(null, origin);
    const project = await call("/projects", 201, "POST", { name: "Synthetic 50-store convenience Fit-Gap" });
    const otherProject = await call("/projects", 201, "POST", { name: "Synthetic specialty Fit-Gap control" });
    scope = "/projects/" + project.id;
    foreign = "/projects/" + otherProject.id;
    const sourceInput = content => ({
      title: "Inventory discovery", type: "INTERVIEW", authorization: "LOCAL_ONLY", origin: "Synthetic interview", content,
    });
    const individual = await call(scope + "/sources", 201, "POST", sourceInput(excerpts[0]));
    const common = await call(scope + "/sources", 201, "POST", sourceInput(excerpts[1]));
    const capabilitySource = await call(scope + "/sources", 201, "POST", {
      ...sourceInput("The Synthetic POS inventory replenishment module supports a configurable count."),
      title: "Synthetic catalog source", type: "REPORT",
    });
    const snippets = [];
    for (const [index, source] of [individual, common].entries()) {
      snippets.push(await call(scope + "/evidence", 201, "POST", {
        source_revision_id: source.current_revision.id, locator: "Interview lines " + (index + 1), excerpt: excerpts[index],
      }));
    }
    const capabilityInput = {
      product: "Synthetic POS", module: "Inventory", product_version: "1.0",
      statement: "Inventory replenishment count", constraints: "Synthetic demonstration only",
      source_revision_id: capabilitySource.current_revision.id, validity: "ACTIVE", verification_state: "VERIFIED",
    };
    let capability = await call(scope + "/capabilities", 201, "POST", capabilityInput);
    const capabilityRevisionOne = capability.current_revision;
    capability = await call(scope + "/capabilities/" + capability.id + "/revisions", 201, "POST", {
      ...capabilityInput, revision: 1, product_version: "1.1",
    });
    assert.equal(capability.current_revision.revision, 2);
    const capabilityHistory = await call(scope + "/capabilities/" + capability.id + "/revisions", 200);
    assert.deepEqual(capabilityHistory.find(item => item.revision === 1), capabilityRevisionOne);
    assert.equal(capabilityHistory.length, 2);

    const requirements = [];
    const candidates = [];
    const reviewHistory = [];
    const requirementInput = (index, evidenceId, inScope = true) => ({
      statement: "Inventory replenishment count for synthetic fixture row " + (index + 1),
      category: "INVENTORY", priority: "HIGH", acceptance_criterion: "A count appears for each selected store",
      in_scope: inScope, evidence_ids: [evidenceId],
    });
    for (const [index] of [...categories, "UNKNOWN"].entries()) {
      const body = requirementInput(index, snippets[index ? 1 : 0].id, index < categories.length);
      let requirement = await call(scope + "/requirements", 201, "POST", body);
      assert.match(requirement.uid, /^REQ-\d{4,}$/);
      if (index === 0) {
        const previous = requirement;
        requirement = await call(scope + "/requirements/" + requirement.id + "/revisions", 201, "POST", {
          ...body, revision: 1, acceptance_criterion: "A count appears for every selected pilot store",
        });
        assert.equal(requirement.uid, previous.uid);
        assert.equal(requirement.id, previous.id);
        const history = await call(scope + "/requirements/" + requirement.id + "/revisions", 200);
        assert.deepEqual(history.find(item => item.revision === 1), previous.current_revision);
      }
      requirements.push(requirement);
    }
    assert.equal(new Set(requirements.map(item => item.uid)).size, 11);
    pass("Stable requirement UID retains source links and the synthetic catalog retains both versions", {
      stableRequirementUids: 11, capabilityVersions: 2,
    });

    const reqRoute = index => scope + "/requirements/" + requirements[index].id;
    const matrix = () => call(scope + "/fit-gap", 200);
    const suggestions = await call(reqRoute(0) + "/candidates/suggest", 200, "POST", {
      revision: requirements[0].current_revision.revision,
    });
    const suggested = suggestions.find(item => item.capability_id === capability.id);
    assert.equal(suggested.origin, "RULE");
    assert(Number.isFinite(suggested.similarity));
    candidates.push(suggested);
    assert.deepEqual(await call(reqRoute(0) + "/reviews", 200), []);
    const draft = await matrix();
    assert.equal(draft.summary.numerator, 0);
    assert.equal(draft.summary.denominator, 10);
    assert.equal(itemFor(draft, requirements[0]).effective_category, "UNKNOWN");
    assert.equal(itemFor(draft, requirements[0]).review_state, "DRAFT");

    for (let index = 1; index < 8; index++) {
      const candidate = await call(reqRoute(index) + "/candidates", 201, "POST", {
        revision: 1, capability_id: capability.id, capability_revision: 2,
      });
      assert.equal(candidate.origin, "MANUAL");
      candidates.push(candidate);
    }
    assert.equal((await matrix()).summary.numerator, 0);
    const humanReview = (index, fields = {}) => ({
      revision: requirements[index].current_revision.revision,
      previous_review_id: reviewHistory[index]?.id ?? null,
      candidate_ids: candidates[index] ? [candidates[index].id] : [],
      status: "APPROVED", category: categories[index], reviewer: "Synthetic human reviewer",
      rationale: "Manual evaluation of synthetic scenario and evidence",
      assumptions: "The pilot store follows the synthetic workflow",
      constraints: "Pilot validation only", critical_blocker: index === 8, ...fields,
    });
    await call(reqRoute(0) + "/reviews", 409, "POST", humanReview(0, { candidate_ids: [] }));
    pass("Rule and manual candidates leave the matrix in Draft and UNKNOWN until human review", {
      ruleCandidate: suggested.origin, candidateOnlyNumerator: 0,
    });

    for (const [index] of categories.entries()) {
      reviewHistory.push(await call(reqRoute(index) + "/reviews", 201, "POST", humanReview(index)));
    }
    const reviewed = await matrix();
    assert.equal(reviewed.rows.length, 11);
    assert.deepEqual(reviewed.summary, {
      numerator: 6, denominator: 10, coverage: 0.6, category_counts: initialCounts, critical_blockers: 1,
    });
    for (const [index, category] of categories.entries()) {
      const row = itemFor(reviewed, requirements[index]);
      assert.equal(row.effective_category, category);
      assert.equal(row.review_state, "APPROVED");
    }
    assert.equal(itemFor(reviewed, requirements[10]).requirement.current_revision.in_scope, false);
    pass("All six reviewed categories yield 6/10, with one out-of-scope row excluded", reviewed.summary);

    const rejectedIndex = 5;
    reviewHistory[rejectedIndex] = await call(reqRoute(rejectedIndex) + "/reviews", 201, "POST", humanReview(rejectedIndex, {
      status: "REJECTED",
    }));
    const rejected = await matrix();
    assert.equal(rejected.summary.numerator, 5);
    assert.equal(rejected.summary.denominator, 10);
    assert.equal(rejected.summary.coverage, 0.5);
    assert.equal(itemFor(rejected, requirements[rejectedIndex]).review_state, "REJECTED");

    assert.deepEqual(await call(foreign + "/requirements", 200), []);
    assert.deepEqual(await call(foreign + "/capabilities", 200), []);
    const empty = await call(foreign + "/fit-gap", 200);
    assert.deepEqual(empty.rows, []);
    assert.equal(empty.summary.coverage, null);
    await call(foreign + "/requirements/" + requirements[0].id, 404);
    await call(foreign + "/capabilities/" + capability.id, 404);
    await call(foreign + "/requirements", 404, "POST", requirementInput(0, snippets[0].id));
    await call(foreign + "/capabilities", 404, "POST", capabilityInput);
    await call(foreign + "/requirements/" + requirements[0].id + "/reviews", 404, "POST", humanReview(0));
    await call(foreign + "/requirements/" + requirements[0].id + "/candidates", 404, "POST", {
      revision: 2, capability_id: capability.id, capability_revision: 2,
    });
    pass("Rejecting one approval changes only the numerator and scoped reads and writes stay isolated", {
      numeratorAfterRejection: 5, denominator: 10, deniedForeignOperations: 6, emptyProjectCoverage: null,
    });

    const sourceRoute = scope + "/sources/" + individual.id + "/revisions";
    await call(sourceRoute, 201, "POST", { ...sourceInput(excerpts[0] + " The practice changed."), revision: 1 });
    persisted = await matrix();
    staleRequirement = requirements[0];
    const stale = itemFor(persisted, staleRequirement);
    assert.equal(stale.review_state, "STALE");
    assert.equal(stale.effective_category, "UNKNOWN");
    assert.equal(stale.review.id, reviewHistory[0].id);
    assert.equal(stale.review.status, "APPROVED");
    assert(stale.review.invalidated_at && stale.review.invalidated_reason);
    staleReview = stale.review;
    assert.equal(persisted.summary.numerator, 4);
    assert.equal(persisted.summary.denominator, 10);
    assert.deepEqual((await call(reqRoute(0) + "/reviews", 200))[0], staleReview);
    await call(reqRoute(0) + "/reviews", 409, "POST", humanReview(0));
    assert.deepEqual(await matrix(), persisted);
    pass("Immediately after a committed evidence revision the original approval is retained and stale", {
      originalDecision: "APPROVED", effectiveCategory: stale.effective_category,
      numeratorAfterStale: 4, denominator: 10, explanationPresent: true,
    });
  });
  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writer);
    const call = request.bind(null, origin);
    assert.deepEqual(await call(scope + "/fit-gap", 200), persisted);
    assert.deepEqual((await call(scope + "/requirements/" + staleRequirement.id + "/reviews", 200))[0], staleReview);
    await call(foreign + "/requirements/" + staleRequirement.id, 404);
    pass("A separate server process returns the exact matrix, stale decision and scope boundary");
  });
});

const summary = {
  suite: "M04 loopback HTTP acceptance", status: "PASS", checks: rows.length,
  node: process.version, platform: process.platform, architecture: process.arch,
};
console.log(JSON.stringify(summary));
await mkdir(evidenceDirectory, { recursive: true });
await writeFile(path.join(evidenceDirectory, "http-run.jsonl"), [...rows, summary].map(row => JSON.stringify(row)).join("\n") + "\n");
