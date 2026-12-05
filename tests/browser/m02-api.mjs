import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, evidence] = process.argv;
assert(python && evidence, "Use npm run m02:api -- <python-exe> <evidence-dir>");

const rows = [];
const customerNames = ["Synthetic convenience operator", "Synthetic specialty operator"];
const projects = [
  {
    name: "Synthetic 50-store convenience study",
    scope: "SKU availability and store replenishment",
    exclusions: "Central payroll replacement",
    store_count: 50,
    systems: "Synthetic POS A and inventory A",
    assumptions: "Weekly demand history is available",
  },
  {
    name: "Synthetic 20-store specialty study",
    scope: "Returns and specialty stock transfers",
    exclusions: "Regional tax configuration",
    store_count: 20,
    systems: "Synthetic POS B and inventory B",
    assumptions: "Returns data has receipt references",
  },
];
const stakeholders = [
  { name: "Synthetic replenishment lead", role: "Inventory", notes: "Validate reorder controls" },
  { name: "Synthetic specialty lead", role: "Store operations", notes: "Validate returns authorization" },
];

function pass(check, detail) {
  const row = { check, result: "PASS", ...detail };
  rows.push(row);
  console.log(JSON.stringify(row));
}

function verifyNewRecord(record, fields) {
  assert.match(record.id, /^[0-9a-f-]{36}$/);
  assert.equal(record.status, "ACTIVE");
  assert.equal(record.revision, 1);
  assert.match(record.created_at, /Z$/);
  assert.equal(record.updated_at, record.created_at);
  for (const [field, expected] of Object.entries(fields)) assert.deepEqual(record[field], expected, field);
}

function verifyRevision(previous, current, changes) {
  assert.equal(current.created_at, previous.created_at);
  assert.match(current.updated_at, /Z$/);
  assert(Date.parse(current.updated_at) >= Date.parse(previous.updated_at));
  assert.deepEqual(current, {
    ...previous,
    revision: previous.revision + 1,
    updated_at: current.updated_at,
    ...changes,
  });
}

await withInstance(python, async ({ withServer }) => {
  const customerRecords = [];
  const projectRecords = [];
  const stakeholderRecords = [];
  let writePid;
  await withServer(async (origin, pid) => {
    writePid = pid;
    const call = request.bind(null, origin);
    assert.deepEqual(await call("/customers", 200), []);
    assert.deepEqual(await call("/projects", 200), []);
    await call("/customers", 422, "POST", { name: " " });
    await call("/projects", 422, "POST", { name: " " });
    for (const [index, name] of customerNames.entries()) {
      const customer = await call("/customers", 201, "POST", { name });
      verifyNewRecord(customer, { name });
      const customerRoute = "/customers/" + customer.id;
      const update = { name: name + " business unit" };
      const edited = await call(customerRoute, 200, "PATCH", { revision: customer.revision, ...update });
      verifyRevision(customer, edited, update);
      assert.deepEqual(await call(customerRoute, 200), edited);
      customerRecords.push(edited);

      const projectInput = { ...projects[index], customer_id: customer.id };
      const project = await call("/projects", 201, "POST", projectInput);
      verifyNewRecord(project, projectInput);
      const projectRoute = "/projects/" + project.id;
      const scopeUpdate = { scope: project.scope + " pilot" };
      const scoped = await call(projectRoute, 200, "PATCH", { revision: project.revision, ...scopeUpdate });
      verifyRevision(project, scoped, scopeUpdate);
      assert.deepEqual(await call(projectRoute, 200), scoped);
      projectRecords.push(scoped);

      const memberRoute = projectRoute + "/stakeholders";
      const member = await call(memberRoute, 201, "POST", stakeholders[index]);
      verifyNewRecord(member, { ...stakeholders[index], project_id: project.id });
      const detailRoute = memberRoute + "/" + member.id;
      const updateNotes = { notes: member.notes + " in pilot" };
      const updated = await call(detailRoute, 200, "PATCH", { revision: member.revision, ...updateNotes });
      verifyRevision(member, updated, updateNotes);
      assert.deepEqual(await call(detailRoute, 200), updated);
      assert.deepEqual(await call(memberRoute, 200), [updated]);
      stakeholderRecords.push(updated);
    }
    pass("Customer, project and stakeholder create, read and edit", {
      customers: customerRecords.length, projects: projectRecords.length, stakeholders: stakeholderRecords.length,
    });

    const discardedProject = "/projects/11111111-1111-4111-8111-111111111111";
    await call(discardedProject + "/stakeholders", 404);
    await call(discardedProject + "/stakeholders", 404, "POST", stakeholders[0]);
    const projectList = await call("/projects?limit=1", 200);
    const projectPage2 = await call("/projects?limit=1&offset=1", 200);
    assert.deepEqual([...projectList, ...projectPage2].map(project => project.id).sort(), projectRecords.map(project => project.id).sort());
    for (const [index, project] of projectRecords.entries()) {
      const projectRoute = "/projects/" + project.id;
      const memberRoute = projectRoute + "/stakeholders";
      const foreignMember = stakeholderRecords[1 - index];
      const ownMember = stakeholderRecords[index];
      const absent = memberRoute + "/22222222-2222-4222-8222-222222222222";
      const foreign = memberRoute + "/" + foreignMember.id;
      assert.deepEqual(await call(foreign, 404), await call(absent, 404));
      const patch = { revision: foreignMember.revision, notes: "Rejected foreign edit" };
      assert.deepEqual(await call(foreign, 404, "PATCH", patch), await call(absent, 404, "PATCH", patch));
      const archive = { revision: foreignMember.revision };
      assert.deepEqual(
        await call(foreign + "/archive", 404, "POST", archive),
        await call(absent + "/archive", 404, "POST", archive),
      );
      await call(projectRoute, 409, "PATCH", { revision: project.revision - 1, scope: "Rejected stale edit" });
      await call(memberRoute + "/" + ownMember.id, 409, "PATCH", { revision: ownMember.revision - 1, name: "Rejected stale edit" });
      assert.deepEqual(await call(projectRoute, 200), project);
      assert.deepEqual(await call(memberRoute, 200), [ownMember]);
    }
    pass("Project scoping, pagination and stale writes preserve both aggregates", {
      rejectedCrossProjectReadEditArchive: 6, staleEdits: 4, absentParentReadWrite: 2,
    });

    for (const [index, project] of projectRecords.entries()) {
      const projectRoute = "/projects/" + project.id;
      const memberRoute = projectRoute + "/stakeholders";
      const member = stakeholderRecords[index];
      const customer = customerRecords[index];
      const archivedCustomer = await call("/customers/" + customer.id + "/archive", 200, "POST", { revision: customer.revision });
      verifyRevision(customer, archivedCustomer, { status: "ARCHIVED" });
      customerRecords[index] = archivedCustomer;
      assert.deepEqual(await call(projectRoute, 200), project);
      const archivedMember = await call(memberRoute + "/" + member.id + "/archive", 200, "POST", { revision: member.revision });
      verifyRevision(member, archivedMember, { status: "ARCHIVED" });
      assert.deepEqual(await call(memberRoute, 200), []);
      assert.deepEqual(await call(memberRoute + "?include_archived=true", 200), [archivedMember]);
      stakeholderRecords[index] = archivedMember;
      const archivedProject = await call(projectRoute + "/archive", 200, "POST", { revision: project.revision });
      verifyRevision(project, archivedProject, { status: "ARCHIVED" });
      await call(projectRoute, 409, "PATCH", { revision: archivedProject.revision, scope: "Rejected archived edit" });
      await call(memberRoute, 409, "POST", stakeholders[index]);
      await call(memberRoute + "/" + archivedMember.id, 409, "PATCH", { revision: archivedMember.revision, notes: "Rejected archived edit" });
      await call(memberRoute + "/" + archivedMember.id + "/archive", 409, "POST", { revision: archivedMember.revision });
      projectRecords[index] = archivedProject;
    }
    assert.deepEqual(await call("/projects", 200), []);
    assert.deepEqual(await call("/customers", 200), []);
    pass("Archive retains stakeholder, project and customer records", {
      archivedProjects: 2, archivedCustomers: 2, archivedStakeholders: 2,
    });
  });

  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writePid);
    const call = request.bind(null, origin);
    assert.deepEqual(await call("/projects", 200), []);
    assert.deepEqual(await call("/customers", 200), []);
    const allProjects = await call("/projects?include_archived=true", 200);
    const allCustomers = await call("/customers?include_archived=true", 200);
    assert.deepEqual(allProjects.map(project => project.id).sort(), projectRecords.map(project => project.id).sort());
    assert.deepEqual(allCustomers.map(customer => customer.id).sort(), customerRecords.map(customer => customer.id).sort());
    for (const [index, project] of projectRecords.entries()) {
      const customer = customerRecords[index];
      const member = stakeholderRecords[index];
      const projectRoute = "/projects/" + project.id;
      const memberRoute = projectRoute + "/stakeholders";
      assert.deepEqual(await call("/customers/" + customer.id, 200), customer);
      assert.deepEqual(await call(projectRoute, 200), project);
      assert.deepEqual(await call(memberRoute, 200), []);
      assert.deepEqual(await call(memberRoute + "?include_archived=true", 200), [member]);
      assert.deepEqual(await call(memberRoute + "/" + member.id, 200), member);
      await call(memberRoute + "/" + stakeholderRecords[1 - index].id, 404);
    }
    pass("Separate server process returns all exact archived records and rejects foreign stakeholder reads", {
      archivedProjects: 2, archivedCustomers: 2, archivedStakeholders: 2, rejectedCrossProjectReads: 2,
    });
  });
});

const summary = {
  suite: "M02 loopback HTTP acceptance",
  status: "PASS",
  checks: rows.length,
  node: process.version,
  platform: process.platform,
  architecture: process.arch,
};
console.log(JSON.stringify(summary));
await mkdir(evidence, { recursive: true });
await writeFile(path.join(evidence, "http-run.jsonl"), [...rows, summary].map(row => JSON.stringify(row)).join("\n") + "\n");
