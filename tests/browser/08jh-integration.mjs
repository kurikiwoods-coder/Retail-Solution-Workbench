import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { control, screenshots, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidence] = process.argv;
assert(python && edge && evidence);
const { pass, save } = transcript("Task 08J focused reliability integration", evidence);
const images = screenshots(python, evidence);
const webDirectory = fileURLToPath(new URL("../../apps/web/dist", import.meta.url));

function cli(env, command, ...args) {
  const run = spawnSync(path.resolve(python), ["-m", "apps.api", command, ...args], {
    env, encoding: "utf8", windowsHide: true,
  });
  assert.equal(run.status, 0, run.error?.message ?? run.stderr);
}

const browser = await withInstance(python, ({ withServer, env }) => withServer(async origin =>
  withBrowser(edge, origin, env, async page => {
    const api = request.bind(null, origin);
    const first = await api("/projects", 201, "POST", { name: "Synthetic receiving A", scope: "Original scope A" });
    const second = await api("/projects", 201, "POST", { name: "Synthetic replenishment B" });
    const firstPath = "/projects/" + first.id;
    const secondPath = "/projects/" + second.id;
    const firstApi = origin + "/api/v1" + firstPath;
    const projectsApi = origin + "/api/v1/projects";
    const edit = (view) => control(view, "dialog", "Edit project");
    const showFirst = () => control(page, "heading", first.name).waitFor();
    const showSecond = () => control(page, "heading", second.name).waitFor();

    let firstRequested;
    const started = new Promise(resolve => { firstRequested = resolve; });
    let releaseFirst;
    const held = new Promise(resolve => { releaseFirst = resolve; });
    let completedFirst;
    const completed = new Promise(resolve => { completedFirst = resolve; });
    await page.route(firstApi, async route => {
      try {
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        firstRequested();
        await held;
        await route.fulfill({ response });
      } finally {
        completedFirst();
      }
    });
    try {
      await page.goto(origin + firstPath);
      await started;
      await page.locator("#active-project").locator(`option[value="${second.id}"]`).waitFor({ state: "attached" });
      await page.locator("#active-project").selectOption(second.id);
      await showSecond();
      releaseFirst();
      await completed;
      assert.equal(await control(page, "heading", first.name).count(), 0);
      assert.equal(await control(page, "heading", second.name).count(), 1);
      assert.equal(new URL(page.url()).pathname, secondPath);
      pass("Delayed real project A response cannot replace project B", { route: secondPath });
    } finally {
      releaseFirst();
      await page.unroute(firstApi);
    }
    await page.locator("#active-project").selectOption(first.id);
    await showFirst();

    const tab = await page.context().newPage();
    try {
      await tab.goto(origin + firstPath);
      await control(tab, "button", "Edit project").click();
      await control(edit(tab), "textbox", "Scope").fill("Stale second-tab scope");
      await control(page, "button", "Edit project").click();
      const draft = "未保存范围 · Synthetic in-memory scope";
      await control(edit(page), "textbox", "Scope").fill(draft);
      const backupFile = path.join(env.TEMP, "checkpoint directory", "编辑中 backup.sqlite3");
      cli(env, "backup", "--data-dir", path.join(env.TEMP, "instance"), "--destination", backupFile);
      const digest = createHash("sha256").update(await readFile(backupFile)).digest("hex");
      assert.equal((await readFile(backupFile + ".sha256", "utf8")).trim(), digest);
      const restored = path.join(env.TEMP, "independent restore");
      cli(env, "restore", "--source", backupFile, "--data-dir", restored);
      assert.equal(await control(edit(page), "textbox", "Scope").inputValue(), draft);
      const verify = spawnSync(path.resolve(python), ["-I", "-c", [
        "import pathlib, sqlite3, sys",
        "root = pathlib.Path(sys.argv[1])",
        "databases = list(root.glob('*.sqlite3')) + list(root.glob('*.db'))",
        "assert len(databases) == 1, databases",
        "with sqlite3.connect(databases[0].as_uri() + '?mode=ro', uri=True) as db:",
        "    assert db.execute('pragma integrity_check').fetchall() == [('ok',)]",
        "    assert db.execute('select scope from projects where id = ?', (sys.argv[2],)).fetchone() == (sys.argv[3],)",
      ].join("\n"), restored, first.id, first.scope], { env, encoding: "utf8", windowsHide: true });
      assert.equal(verify.status, 0, verify.error?.message ?? verify.stderr);
      pass("Backup during editing preserves committed SQLite data and visible draft", { digest });

      let notifyCommitted;
      const updateCommitted = new Promise(resolve => { notifyCommitted = resolve; });
      let releasePatch;
      const holdPatch = new Promise(resolve => { releasePatch = resolve; });
      let patches = 0;
      let finishPatch;
      const responded = new Promise(resolve => { finishPatch = resolve; });
      const delayPatch = async route => {
        if (route.request().method() !== "PATCH") return route.continue();
        patches++;
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        notifyCommitted();
        await holdPatch;
        try {
          await route.fulfill({ response });
        } finally {
          finishPatch();
        }
      };
      await page.route(firstApi, delayPatch);
      try {
        await control(edit(page), "button", "Save changes").click();
        await updateCommitted;
        await page.evaluate(() => history.back());
        const warning = page.getByRole("alertdialog");
        await control(warning, "button", "Continue editing").click();
        assert.equal(new URL(page.url()).pathname, firstPath);
        assert.equal(await control(edit(page), "textbox", "Scope").inputValue(), draft);
        assert.equal(await edit(page).locator('button[type="submit"]').isDisabled(), true);
        assert.equal(patches, 1);
        releasePatch();
        await edit(page).waitFor({ state: "hidden" });
        pass("Browser Back during a pending edit keeps the draft until the actual write completes", { patches });
      } finally {
        releasePatch();
        if (patches > 0) await responded;
        await page.unroute(firstApi, delayPatch);
      }
      const latest = await api(firstPath, 200);
      assert.equal(latest.scope, draft);
      assert.equal(latest.revision, first.revision + 1);
      const conflict = tab.waitForResponse(response => response.url() === firstApi && response.request().method() === "PATCH");
      await control(edit(tab), "button", "Save changes").click();
      assert.equal((await conflict).status(), 409);
      await edit(tab).getByRole("alert").getByText("This record changed or is archived. Close this dialog and refresh the page.").waitFor();
      assert.equal(await control(edit(tab), "textbox", "Scope").inputValue(), "Stale second-tab scope");
      assert.deepEqual(await api(firstPath, 200), latest);
      await control(edit(tab), "combobox", "Display language").selectOption("zh-CN");
      assert.equal(await control(tab, "textbox", "范围").inputValue(), "Stale second-tab scope");
      await tab.getByText("该记录已修改或归档。请关闭窗口并刷新页面。", { exact: true }).waitFor();
      await images.capture(tab, "two-tabs-stale-revision.png");
      pass("Second tab rejects stale PATCH and preserves draft across locale change", { status: 409, revision: latest.revision });

      await control(tab, "combobox", "显示语言").selectOption("en-US");
      tab.once("dialog", dialog => dialog.accept());
      await tab.goto(origin + secondPath);
      await control(tab, "button", "Edit project").click();
      await control(edit(tab), "textbox", "Scope").fill("Independent second project change");
      await control(page, "button", "Edit project").click();
      await control(edit(page), "textbox", "Scope").fill("Independent first project change");
      await Promise.all([page, tab].map(view => control(edit(view), "button", "Save changes").click()));
      await Promise.all([page, tab].map(view => edit(view).waitFor({ state: "hidden" })));
      const [updatedFirst, updatedSecond] = await Promise.all([api(firstPath, 200), api(secondPath, 200)]);
      assert.equal(updatedFirst.scope, "Independent first project change");
      assert.equal(updatedSecond.scope, "Independent second project change");
      assert.equal(updatedFirst.revision, latest.revision + 1);
      assert.equal(updatedSecond.revision, second.revision + 1);
      pass("Parallel saves in separate tabs retain both distinct records", { revisions: [updatedFirst.revision, updatedSecond.revision] });
    } finally {
      await tab.close({ runBeforeUnload: false });
    }

    const knowledge = firstPath + "/knowledge";
    await api(knowledge + "/documents", 201, "POST", {
      title: "Synthetic replenishment guidance", file_name: "replenishment.txt",
      file_base64: Buffer.from("Replenishment uses a blue marker for receiving discrepancies.").toString("base64"),
    });
    await control(page, "link", "Knowledge").click();
    const search = control(page, "region", "Search document text");
    const searchBox = control(search, "searchbox", "Search terms");
    const runSearch = async query => {
      await searchBox.fill(query);
      await control(search, "button", "Search").click();
    };
    const oldSearch = origin + "/api/v1" + knowledge + "/search?q=missingmarker";
    let startSearch;
    const oldStarted = new Promise(resolve => { startSearch = resolve; });
    let releaseSearch;
    const holdSearch = new Promise(resolve => { releaseSearch = resolve; });
    let endSearch;
    const oldEnded = new Promise(resolve => { endSearch = resolve; });
    await page.route(oldSearch, async route => {
      startSearch();
      await holdSearch;
      try {
        await route.abort("failed");
      } catch (error) {
        assert.match(String(error), /Route is already handled/);
      } finally {
        endSearch();
      }
    });
    try {
      await runSearch("missingmarker");
      await oldStarted;
      await runSearch("replenishment");
      const citation = search.getByText(/^Synthetic replenishment guidance · Revision /);
      await citation.waitFor();
      releaseSearch();
      await oldEnded;
      assert.equal(await search.getByRole("alert").count(), 0);
      assert.equal(await citation.count(), 1);
      await control(page, "link", "Discovery").click();
      await control(page, "heading", "Discovery").waitFor();
      await control(page, "link", "Knowledge").click();
      assert.equal(await searchBox.inputValue(), "");
      pass("Consecutive searches accept the new result and ignore an obsolete network failure after cancellation");
    } finally {
      releaseSearch();
      await oldEnded;
      await page.unroute(oldSearch);
    }

    await control(page, "link", "Back to projects").click();
    await control(page, "button", "New project").click();
    const draft = "响应丢失 · Synthetic committed project";
    const create = control(page, "dialog", "New project");
    await control(create, "textbox", "Project name").fill(draft);
    let requests = 0;
    let committed;
    let notifyCreated;
    const reached = new Promise(resolve => { notifyCreated = resolve; });
    let releaseCreate;
    const holdCreate = new Promise(resolve => { releaseCreate = resolve; });
    await page.route(projectsApi, async route => {
      if (route.request().method() !== "POST") return route.continue();
      requests++;
      const response = await route.fetch();
      assert.equal(response.status(), 201);
      committed = await response.json();
      notifyCreated();
      await holdCreate;
      await route.abort("failed");
    });
    try {
      await control(create, "button", "Create project").evaluate(button => { button.click(); button.click(); });
      await reached;
      await control(create, "combobox", "Display language").selectOption("zh-CN");
      const chinese = control(page, "dialog", "新建项目");
      releaseCreate();
      await chinese.getByText("无法确认保存结果。再次提交前，请打开记录或查看列表核对结果。", { exact: true }).waitFor();
      await control(chinese, "combobox", "显示语言").selectOption("en-US");
      await create.getByText("The save could not be confirmed. Open the record or check the list before submitting again.", { exact: true }).waitFor();
      assert.equal(requests, 1);
      assert.equal(await control(create, "button", "Create project").isDisabled(), true);
      assert.equal(await control(create, "textbox", "Project name").inputValue(), draft);
      await control(create, "combobox", "Display language").selectOption("zh-CN");
      await chinese.getByText("无法确认保存结果。再次提交前，请打开记录或查看列表核对结果。", { exact: true }).waitFor();
      assert.equal(await control(chinese, "textbox", "项目名称").inputValue(), draft);
      assert.equal(await control(chinese, "button", "创建项目").isDisabled(), true);
      assert.equal(requests, 1);
      const persisted = (await api("/projects", 200)).filter(record => record.name === draft);
      assert.deepEqual(persisted, [committed]);
      await images.capture(page, "committed-response-lost-zh.png");
      assert.equal(committed.id, await api("/projects/" + committed.id, 200).then(record => record.id));
      const pendingKey = "retail-workbench.pending-project-creation";
      const fingerprint = createHash("sha256").update(committed.id + "\0" + draft).digest("hex");
      assert.equal(await page.evaluate(key => localStorage.getItem(key), pendingKey), committed.id + "." + fingerprint);
      const secondTab = await page.context().newPage();
      await secondTab.goto(origin + "/projects");
      const secondTabCreate = control(secondTab, "dialog", "新建项目");
      await control(secondTab, "button", "新建项目").click();
      await control(secondTabCreate, "button", "核对并恢复项目创建").waitFor();
      await secondTab.close({ runBeforeUnload: false });
      page.once("dialog", dialog => dialog.accept());
      await page.reload();
      await control(page, "button", "新建项目").click();
      assert.equal(await control(chinese, "textbox", "项目名称").inputValue(), "");
      await control(chinese, "button", "核对并恢复项目创建").click();
      await chinese.waitFor({ state: "hidden" });
      assert.equal(requests, 1);
      assert.equal(await page.locator("#active-project").inputValue(), committed.id);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), pendingKey), null);
      pass("Real post-commit project creation loss remains recoverable in a second tab and across reload", { requests, id: committed.id });
    } finally {
      releaseCreate();
      await page.unroute(projectsApi);
    }

    await page.locator('#locale-picker').selectOption('en-US');
    const [rubric] = await api(firstPath + "/rubric/versions", 200);
    const assessment = await api(firstPath + "/assessments", 201, "POST", {
      name: "Synthetic approval assessment", rubric_version: rubric.version, answers: {}, priorities: {},
    });
    const variant = { initial_cost: "100", recurring_costs: [], recurring_benefits: [], inventory: null };
    const scenario = await api(firstPath + "/scenarios", 201, "POST", {
      name: "Synthetic approval scenario", currency: "USD", horizon_years: 1,
      assumptions: "", risks: "", variants: { LOW: variant, BASE: variant, HIGH: variant },
    });
    const exportsPath = firstPath + "/exports";
    const draftReport = await api(exportsPath, 201, "POST", {
      assessment_id: assessment.id, assessment_revision: assessment.current_revision.revision,
      scenario_id: scenario.id, scenario_revision: scenario.current_revision.revision, risks: [],
    });
    const approveUrl = origin + "/api/v1" + exportsPath + "/" + draftReport.id + "/approve";
    const reportsUrl = origin + firstPath + "/reports";
    const secondTab = await page.context().newPage();
    const approval = view => control(view, "dialog", "Approve report");
    const beginApproval = async view => {
      await view.goto(reportsUrl);
      await control(view, "button", "Approve report").click();
      await control(approval(view), "textbox", "Reviewer").fill("Synthetic recovery reviewer");
      await control(approval(view), "textbox", "Approval reason").fill("Verify approval result after response loss.");
    };
    const { promise: committedApproval, resolve: approvalCommitted } = Promise.withResolvers();
    const { promise: holdApproval, resolve: releaseApproval } = Promise.withResolvers();
    const approvalSends = [];
    const interceptApproval = async route => {
      const id = route.request().headers()['write-operation-id'];
      approvalSends.push(id);
      const response = await route.fetch();
      assert.equal(response.status(), 201);
      approvalCommitted({ id, report: await response.json() });
      await holdApproval;
      await route.abort("failed");
    };
    await page.context().route(approveUrl, interceptApproval);
    try {
      await Promise.all([page, secondTab].map(beginApproval));
      await control(approval(page), "button", "Approve report").click();
      const { id, report } = await committedApproval;
      assert.match(id, /^[\da-f-]{36}$/);
      await control(approval(secondTab), "button", "Approve report").click();
      await approval(secondTab).getByText("A matching save is already in progress. Wait for its result.", { exact: true }).waitFor();
      assert.deepEqual(approvalSends, [id]);
      releaseApproval();
      const uncertain = "The save could not be confirmed. Open the record or check the list before submitting again.";
      await approval(page).getByText(uncertain, { exact: true }).waitFor();
      await control(approval(secondTab), "button", "Approve report").click();
      await approval(secondTab).getByText(uncertain, { exact: true }).waitFor();
      assert.deepEqual(approvalSends, [id]);
      assert.equal(await control(approval(secondTab), "textbox", "Reviewer").inputValue(), "Synthetic recovery reviewer");
      await page.evaluate(() => localStorage.setItem(`retail-workbench.write-operation.${crypto.randomUUID()}`, '{'));
      page.once("dialog", dialog => dialog.accept());
      secondTab.once("dialog", dialog => dialog.accept());
      await Promise.all([page.reload(), secondTab.reload()]);
      const recovery = control(secondTab, "region", "Check unconfirmed saves");
      await control(recovery, "button", "Check result").click();
      await recovery.getByText("The workbench committed this operation. Refresh its record or list to see the saved result.", { exact: true }).waitFor();
      const receipt = await api("/write-operations/" + id, 200);
      assert.deepEqual(receipt, { state: "committed", resource_id: report.id, revision: report.version });
      const exports = await api(exportsPath, 200);
      assert.deepEqual(exports.filter(entry => entry.status === "APPROVED"), [report]);
      await control(secondTab, "article", "Approved · Report version 2").getByText("Synthetic recovery reviewer", { exact: true }).waitFor();
      await images.capture(secondTab, "approval-reconciled-second-tab.png");
      await control(recovery, "button", "Result reviewed").click();
      await control(page, "region", "Check unconfirmed saves").waitFor({ state: "hidden" });
      assert.deepEqual(approvalSends, [id]);
      pass("Real approval response loss and concurrent Edge tabs retain one approved report and reconcile one operation", {
        sends: approvalSends.length, operation: id, report: report.id, version: report.version,
      });
    } finally {
      releaseApproval();
      await page.context().unroute(approveUrl, interceptApproval);
      await secondTab.close({ runBeforeUnload: false });
    }
  }),
), { webDirectory });
await save({ ...browser, screenshots: images.hashes });
