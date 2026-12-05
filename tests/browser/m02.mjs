import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidence] = process.argv;
assert(python && edge && evidence, "Use npm run m02 -- <python-exe> <edge-exe> <evidence-dir>");

const fixtures = [
  {
    customer: "Synthetic North operator",
    project: "Synthetic North convenience pilot",
    scope: "North stores replenish shelf stock",
    exclusions: "North hiring and staffing",
    count: "50",
    systems: "North synthetic POS",
    assumptions: "North counts follow weekly schedule",
    stakeholder: "Synthetic North inventory lead",
    role: "Inventory planning",
    notes: "North lead validates safety stock",
  },
  {
    customer: "Synthetic South operator",
    project: "Synthetic South specialty pilot",
    scope: "South stores transfer specialty inventory",
    exclusions: "South fleet procurement",
    count: "20",
    systems: "South synthetic returns platform",
    assumptions: "South returns preserve receipt ID",
    stakeholder: "Synthetic South returns lead",
    role: "Store operations",
    notes: "South lead validates returns workflow",
  },
];
const rows = [];
const screenshotHashes = {};

function pass(check, detail) {
  const row = { check, result: "PASS", ...detail };
  rows.push(row);
  console.log(JSON.stringify(row));
}

function control(view, role, name) {
  return view.getByRole(role, { name, exact: true });
}

function rowFor(page, name) {
  return page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
}

async function capture(page, filename) {
  const screenshot = await page.screenshot({ animations: "disabled" });
  const destination = path.join(evidence, filename);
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
    executablePath: path.resolve(edge),
    headless: true,
    args: ["--disable-background-networking"],
    env,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      locale: "en-US",
      serviceWorkers: "block",
    });
    const offOrigin = [];
    const webSockets = [];
    const pageErrors = [];
    const badResponses = [];
    await context.route("**/*", async route => {
      const requestOrigin = new URL(route.request().url()).origin;
      if (requestOrigin === origin) {
        await route.continue();
      } else {
        offOrigin.push(requestOrigin);
        await route.abort();
      }
    });
    await context.routeWebSocket("**/*", socket => {
      webSockets.push(socket.url());
      return socket.close({ code: 1008, reason: "Not used by the packaged app" });
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      if (!localStorage.getItem("retail-workbench.locale")) localStorage.setItem("retail-workbench.locale", "en-US");
    });
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400) badResponses.push([new URL(response.url()).pathname, response.status()]);
    });
    await operation(page);
    assert.deepEqual({ offOrigin, webSockets, pageErrors, badResponses }, {
      offOrigin: [], webSockets: [], pageErrors: [], badResponses: [],
    });
    return {
      edgeVersion: browser.version(),
      offOriginPageRequests: offOrigin.length,
      webSocketAttempts: webSockets.length,
      pageErrors: pageErrors.length,
      httpErrors: badResponses.length,
    };
  } finally {
    await browser.close();
  }
}

async function submit(page, dialog, title, apiRoute, method = "POST", status = 201) {
  const pending = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1" + apiRoute && response.request().method() === method,
  );
  await control(dialog, "button", title).click();
  const response = await pending;
  const result = await response.json();
  assert.equal(response.status(), status, JSON.stringify(result));
  await dialog.waitFor({ state: "hidden" });
  return result;
}

async function addCustomer(page, name) {
  await control(page, "button", "New customer").click();
  const dialog = control(page, "dialog", "New customer");
  await control(dialog, "textbox", "Customer name").fill(name);
  return await submit(page, dialog, "Create customer", "/customers");
}

async function editCustomer(page, customer, name) {
  await control(rowFor(page, customer.name), "button", "Edit customer").click();
  const dialog = control(page, "dialog", "Edit customer");
  await control(dialog, "textbox", "Customer name").fill(name);
  return await submit(page, dialog, "Save changes", "/customers/" + customer.id, "PATCH", 200);
}

async function addProject(page, name) {
  await control(page, "button", "New project").click();
  const dialog = control(page, "dialog", "New project");
  await control(dialog, "textbox", "Project name").fill(name);
  return await submit(page, dialog, "Create project", "/projects");
}

async function editProjectScope(page, project, fixture, customer) {
  await control(page, "button", "Edit project").click();
  const dialog = control(page, "dialog", "Edit project");
  await control(dialog, "combobox", "Customer").selectOption(customer.id);
  await control(dialog, "textbox", "Scope").fill(fixture.scope);
  await control(dialog, "textbox", "Exclusions").fill(fixture.exclusions);
  await control(dialog, "spinbutton", "Store count").fill(fixture.count);
  await control(dialog, "textbox", "Systems").fill(fixture.systems);
  await control(dialog, "textbox", "Assumptions").fill(fixture.assumptions);
  return await submit(page, dialog, "Save changes", "/projects/" + project.id, "PATCH", 200);
}

async function addStakeholder(page, project, fixture) {
  await control(page, "button", "New stakeholder").click();
  const dialog = control(page, "dialog", "New stakeholder");
  await control(dialog, "textbox", "Stakeholder name").fill(fixture.stakeholder);
  await control(dialog, "textbox", "Role").fill(fixture.role);
  await control(dialog, "textbox", "Notes").fill(fixture.notes);
  return await submit(page, dialog, "Create stakeholder", "/projects/" + project.id + "/stakeholders");
}

async function editStakeholderNotes(page, project, stakeholder, notes) {
  await control(rowFor(page, stakeholder.name), "button", "Edit stakeholder").click();
  const dialog = control(page, "dialog", "Edit stakeholder");
  await control(dialog, "textbox", "Notes").fill(notes);
  return await submit(page, dialog, "Save changes", "/projects/" + project.id + "/stakeholders/" + stakeholder.id, "PATCH", 200);
}

async function archive(page, trigger, title, route) {
  await trigger.click();
  return await submit(page, control(page, "dialog", title), title, route + "/archive", "POST", 200);
}

async function assertProject(page, own, other, { archivedStakeholder = false } = {}) {
  await control(page, "heading", own.project).waitFor();
  await control(page, "heading", "Project scope").waitFor();
  for (const value of [own.scope, own.exclusions, own.systems, own.assumptions]) {
    await page.getByText(value, { exact: true }).waitFor();
  }
  const member = rowFor(page, own.stakeholder);
  await member.waitFor({ state: archivedStakeholder ? "hidden" : "visible" });
  for (const value of [other.scope, other.exclusions, other.stakeholder]) {
    assert.equal(await page.getByText(value, { exact: true }).count(), 0);
  }
}

await mkdir(evidence, { recursive: true });
await withInstance(python, async ({ withServer, env }) => {
  const customers = [];
  const projects = [];
  const stakeholders = [];
  let writePid;
  await withServer(async (origin, pid) => {
    writePid = pid;
    const browser = await withBrowser(origin, env, async page => {
      assert.equal((await page.goto(origin)).status(), 200);
      await control(page, "link", "Customers").click();
      for (const fixture of fixtures) {
        const customer = await addCustomer(page, fixture.customer);
        await rowFor(page, fixture.customer).waitFor();
        const edited = await editCustomer(page, customer, fixture.customer + " group");
        assert.equal(edited.revision, customer.revision + 1);
        await rowFor(page, edited.name).waitFor();
        customers.push(edited);
      }
      pass("Create and edit two synthetic customer records through accessible dialogs");

      for (const [index, fixture] of fixtures.entries()) {
        await control(page, "link", "Projects").click();
        const project = await addProject(page, fixture.project);
        await control(rowFor(page, fixture.project), "link", "Open project").click();
        await control(page, "heading", fixture.project).waitFor();
        const updatedProject = await editProjectScope(page, project, fixture, customers[index]);
        assert.equal(updatedProject.customer_id, customers[index].id);
        assert.equal(updatedProject.store_count, Number(fixture.count));
        projects.push(updatedProject);
        const member = await addStakeholder(page, updatedProject, fixture);
        assert.equal(member.project_id, updatedProject.id);
        await assertProject(page, fixture, fixtures[1 - index]);
        const edited = await editStakeholderNotes(page, project, member, fixture.notes + " in pilot");
        assert.equal(edited.revision, member.revision + 1);
        await rowFor(page, fixture.stakeholder).getByText(edited.notes, { exact: true }).waitFor();
        stakeholders.push(edited);
      }
      pass("Two independently scoped project pages show only their assigned scope and stakeholder");

      await control(page, "link", "Projects").click();
      await control(rowFor(page, fixtures[0].project), "link", "Open project").click();
      await assertProject(page, fixtures[0], fixtures[1]);
      await capture(page, "project-scope-en.png");
      const memberRoute = "/projects/" + projects[0].id + "/stakeholders/" + stakeholders[0].id;
      const archivedMember = await archive(
        page, control(rowFor(page, fixtures[0].stakeholder), "button", "Archive stakeholder"),
        "Archive stakeholder", memberRoute,
      );
      assert.equal(archivedMember.status, "ARCHIVED");
      await rowFor(page, fixtures[0].stakeholder).waitFor({ state: "hidden" });
      const archivedProject = await archive(
        page, control(page, "button", "Archive project"), "Archive project", "/projects/" + projects[0].id,
      );
      assert.equal(archivedProject.status, "ARCHIVED");
      await control(page, "link", "Customers").click();
      const archivedCustomer = await archive(
        page, control(rowFor(page, customers[0].name), "button", "Archive customer"),
        "Archive customer", "/customers/" + customers[0].id,
      );
      assert.equal(archivedCustomer.status, "ARCHIVED");
      await rowFor(page, customers[0].name).waitFor({ state: "hidden" });
      await control(page, "checkbox", "Show archived").check();
      await rowFor(page, customers[0].name).getByText("Archived", { exact: true }).waitFor();
      await control(page, "link", "Projects").click();
      await rowFor(page, fixtures[1].project).waitFor();
      assert.equal(await rowFor(page, fixtures[0].project).count(), 0);
      const selector = control(page, "combobox", "Active project");
      await selector.getByRole("option", { name: fixtures[0].project, exact: true }).waitFor({ state: "detached" });
      await control(page, "checkbox", "Show archived").check();
      await rowFor(page, fixtures[0].project).waitFor();
      pass("Archive a stakeholder, project and customer through the UI and verify active and archive views");

      await control(page, "button", "Dark mode").click();
      await control(page, "combobox", "Language").selectOption("zh-CN");
      await control(page, "heading", "项目").waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
      assert(await page.locator("html").evaluate(html => html.classList.contains("dark")));
      await rowFor(page, fixtures[0].project).waitFor();
      await capture(page, "project-archive-zh.png");
      pass("Archive list is usable in Simplified Chinese and dark mode");
    });
    pass("Browser session for project mutations remains on loopback", browser);
  });

  await withServer(async (origin, pid) => {
    assert.notEqual(pid, writePid);
    const browser = await withBrowser(origin, env, async page => {
      assert.equal((await page.goto(origin + "/projects/" + projects[1].id)).status(), 200);
      await assertProject(page, fixtures[1], fixtures[0]);
      await control(page, "link", "Projects").click();
      await rowFor(page, fixtures[1].project).waitFor();
      assert.equal(await rowFor(page, fixtures[0].project).count(), 0);
      await control(page, "checkbox", "Show archived").check();
      await control(rowFor(page, fixtures[0].project), "link", "Open project").click();
      await assertProject(page, fixtures[0], fixtures[1], { archivedStakeholder: true });
      await control(page, "checkbox", "Show archived").check();
      await rowFor(page, fixtures[0].stakeholder).getByText("Archived", { exact: true }).waitFor();

      const projectRoute = "/projects/" + projects[0].id;
      const restoredProject = await request(origin, projectRoute, 200);
      assert.equal(restoredProject.id, projects[0].id);
      assert.equal(restoredProject.scope, fixtures[0].scope);
      assert.equal(restoredProject.status, "ARCHIVED");
      const restoredMember = await request(origin, projectRoute + "/stakeholders/" + stakeholders[0].id, 200);
      assert.equal(restoredMember.id, stakeholders[0].id);
      assert.equal(restoredMember.status, "ARCHIVED");
      pass("New browser and server process retain both isolated projects and the archived stakeholder");
    });
    pass("Browser session after restart remains on loopback", browser);
  });
});

const summary = {
  suite: "M02 Windows browser acceptance",
  status: "PASS",
  checks: rows.length,
  node: process.version,
  platform: process.platform,
  architecture: process.arch,
  screenshotHashes,
};
console.log(JSON.stringify(summary));
await writeFile(path.join(evidence, "browser-run.jsonl"), [...rows, summary].map(row => JSON.stringify(row)).join("\n") + "\n");
