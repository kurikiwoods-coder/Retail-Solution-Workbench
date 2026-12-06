import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { release, version } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { control, screenshots, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidence] = process.argv;
assert(python && edge && evidence);
const { pass, save } = transcript("Task 08J R4 Edge exit lifecycle and pending writes", evidence);
const images = screenshots(python, evidence);
const webDirectory = fileURLToPath(new URL("../../apps/web/dist", import.meta.url));
const edit = view => control(view, "dialog", "Edit project");
const scope = view => control(edit(view), "textbox", "Scope");
const enter = view => control(view, "button", "Edit project").click();
const navigation = view => view.getByRole("alertdialog");
const afterCloseAnimation = view => navigation(view).waitFor({ state: "detached" });

function arrive() {
  let resolve;
  const wait = new Promise(callback => { resolve = callback; });
  return { wait, resolve };
}

function sqliteProject(env, id) {
  const database = path.join(env.TEMP, "instance", "workbench.sqlite3");
  const options = { env, encoding: "utf8", windowsHide: true };
  const result = spawnSync(path.resolve(python), ["-I", "-c", [
    "import json, pathlib, sqlite3, sys",
    "with sqlite3.connect(pathlib.Path(sys.argv[1]).as_uri() + '?mode=ro', uri=True) as db:",
    "    print(json.dumps(db.execute('select scope, revision from projects where id = ?', (sys.argv[2],)).fetchall()))",
  ].join("\n"), database, id], options);
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  return JSON.parse(result.stdout);
}

async function assertFocused(locator) {
  await locator.evaluate(node => new Promise((resolve, reject) => {
    const deadline = performance.now() + 1000;
    function check() {
      if (node.ownerDocument.activeElement === node) return resolve();
      if (performance.now() >= deadline) return reject(new Error("Expected keyboard focus: " + node.outerHTML));
      requestAnimationFrame(check);
    }
    check();
  }));
}

const browser = await withInstance(python, ({ withServer, env }) => withServer(async origin =>
  withBrowser(edge, origin, env, async page => {
    const context = page.context();
    const api = request.bind(null, origin);
    const record = await api("/projects", 201, "POST", { name: "Synthetic exit project", scope: "Committed original" });
    const projectRoute = "/projects/" + record.id;
    const projectUrl = origin + projectRoute;
    const projectApi = origin + "/api/v1" + projectRoute;
    const track = prepared => prepared.evaluate(() => {
      window.r4Lifecycle = [];
      document.addEventListener("visibilitychange", () => window.r4Lifecycle.push(document.visibilityState));
      document.addEventListener("freeze", () => window.r4Lifecycle.push("freeze"));
      document.addEventListener("resume", () => window.r4Lifecycle.push("resume"));
    });

    await page.goto(projectUrl);
    await enter(page);
    const dirtyTab = await context.newPage();
    await dirtyTab.goto(projectUrl);
    await enter(dirtyTab);
    await scope(dirtyTab).click();
    await scope(dirtyTab).press("End");
    await scope(dirtyTab).press("Space");
    await scope(dirtyTab).fill("未提交 · Synthetic tab draft");
    const nativeDialogs = [];
    let dialog = dirtyTab.waitForEvent("dialog", { timeout: 5000 });
    await dirtyTab.close({ runBeforeUnload: true });
    const cancelled = await dialog;
    nativeDialogs.push(cancelled.type());
    assert.equal(cancelled.type(), "beforeunload");
    await cancelled.dismiss();
    assert.equal(dirtyTab.isClosed(), false);
    assert.equal(await scope(dirtyTab).inputValue(), "未提交 · Synthetic tab draft");
    assert.deepEqual(sqliteProject(env, record.id), [[record.scope, record.revision]]);
    dialog = dirtyTab.waitForEvent("dialog", { timeout: 5000 });
    const dirtyClosed = dirtyTab.waitForEvent("close", { timeout: 5000 });
    await dirtyTab.close({ runBeforeUnload: true });
    const accepted = await dialog;
    nativeDialogs.push(accepted.type());
    assert.equal(accepted.type(), "beforeunload");
    await accepted.accept();
    await dirtyClosed;
    assert.equal(dirtyTab.isClosed(), true);
    assert.deepEqual(sqliteProject(env, record.id), [[record.scope, record.revision]]);
    pass("Native dirty tab close prompts, cancellation preserves the draft, and acceptance closes without writing", { nativeDialogs });

    const cleanTab = await context.newPage();
    await cleanTab.goto(projectUrl);
    await enter(cleanTab);
    await scope(cleanTab).click();
    const cleanDialogs = [];
    cleanTab.on("dialog", async warning => {
      cleanDialogs.push(warning.type());
      await warning.accept();
    });
    const cleanClosed = cleanTab.waitForEvent("close", { timeout: 5000 });
    await cleanTab.close({ runBeforeUnload: true });
    await cleanClosed;
    assert.deepEqual(cleanDialogs, []);
    pass("Native clean tab closes without a prompt after user interaction");

    await scope(page).fill("Synthetic lifecycle draft");
    await track(page);
    const backgroundTab = await context.newPage();
    await backgroundTab.goto(projectUrl);
    await backgroundTab.bringToFront();
    const beforeFreeze = await page.evaluate(() => ({ state: document.visibilityState, events: window.r4Lifecycle }));
    const cdp = await context.newCDPSession(page);
    await cdp.send("Page.setWebLifecycleState", { state: "frozen" });
    await delay(150);
    await cdp.send("Page.setWebLifecycleState", { state: "active" });
    await page.bringToFront();
    const afterFreeze = await page.evaluate(() => ({ state: document.visibilityState, events: window.r4Lifecycle }));
    await backgroundTab.close();
    await cdp.detach();
    assert.equal(await scope(page).inputValue(), "Synthetic lifecycle draft");
    assert.deepEqual(sqliteProject(env, record.id), [[record.scope, record.revision]]);
    pass("Background tab and Edge CDP lifecycle round trip preserve the in-memory draft without writing", {
      actualTabBackgroundObservation: beforeFreeze, afterRestore: afterFreeze,
      freezeEventObserved: afterFreeze.events.includes("freeze"), resumeEventObserved: afterFreeze.events.includes("resume"),
    });

    await scope(page).fill(record.scope);
    await control(edit(page), "button", "Cancel").click();
    await edit(page).waitFor({ state: "hidden" });
    await control(page, "link", "Back to projects").click();
    await page.goBack();
    await control(page, "link", "Back to projects").click();
    await page.goBack();
    await enter(page);
    await scope(page).fill("Synthetic discard with keyboard");
    await scope(page).press("Escape");
    let warning = navigation(page);
    await warning.waitFor();
    assert.equal(await warning.getAttribute("aria-modal"), "true");
    assert.equal(await warning.getAttribute("role"), "alertdialog");
    assert.equal(await warning.evaluate(node => node.getAttribute("aria-labelledby") && document.getElementById(node.getAttribute("aria-labelledby")).textContent), "Unsaved changes");
    assert.equal(await warning.evaluate(node => node.getAttribute("aria-describedby") && document.getElementById(node.getAttribute("aria-describedby")).textContent), "Your changes will be lost if you leave this editor.");
    const keep = control(warning, "button", "Continue editing");
    const discard = control(warning, "button", "Discard changes");
    await assertFocused(keep);
    await page.keyboard.press("Shift+Tab");
    await assertFocused(discard);
    await page.keyboard.press("Tab");
    await assertFocused(keep);
    const backgroundHidden = await page.locator('[role="dialog"][data-slot="dialog-content"]').evaluate(node => Boolean(node.closest('[aria-hidden="true"]')));
    assert.equal(backgroundHidden, true);
    await page.keyboard.press("Escape");
    await afterCloseAnimation(page);
    await assertFocused(scope(page));
    assert.equal(await scope(page).inputValue(), "Synthetic discard with keyboard");
    await scope(page).press("Escape");
    await assertFocused(keep);
    await page.keyboard.press("Enter");
    await afterCloseAnimation(page);
    await assertFocused(scope(page));
    pass("English confirmation restores focus, traps focus within the modal, and supports Escape and Enter");

    await control(edit(page), "combobox", "Display language").selectOption("zh-CN");
    const chineseEdit = control(page, "dialog", "编辑项目");
    const chineseScope = control(chineseEdit, "textbox", "范围");
    await chineseScope.press("Escape");
    warning = navigation(page);
    const chineseKeep = control(warning, "button", "继续编辑");
    const chineseDiscard = control(warning, "button", "放弃修改");
    await assertFocused(chineseKeep);
    await images.capture(page, "r4-navigation-confirm-zh.png");
    await page.keyboard.press("Space");
    await afterCloseAnimation(page);
    await assertFocused(chineseScope);
    assert.equal(await chineseScope.inputValue(), "Synthetic discard with keyboard");
    await chineseScope.press("Escape");
    await assertFocused(chineseKeep);
    await page.keyboard.press("Tab");
    await assertFocused(chineseDiscard);
    await page.keyboard.press("Enter");
    await chineseEdit.waitFor({ state: "hidden" });
    assert.deepEqual(sqliteProject(env, record.id), [[record.scope, record.revision]]);
    await page.locator("#locale-picker").selectOption("en-US");
    pass("Chinese confirmation supports Space, repeated keyboard activation and discard without persisting edits");

    await control(page, "link", "Back to projects").click();
    const projectLink = page.locator(`a[href="${projectRoute}"]`).first();
    await projectLink.click();
    await page.waitForURL(projectUrl);
    await enter(page);
    const submitted = "已提交 · Synthetic delayed PATCH";
    await scope(page).fill(submitted);
    const committed = arrive();
    const releasePatch = arrive();
    const responseFinished = arrive();
    let patches = 0;
    const delayPatch = async route => {
      if (route.request().method() !== "PATCH") return route.continue();
      patches++;
      try {
        const response = await route.fetch();
        assert.equal(response.status(), 200);
        committed.resolve();
        await releasePatch.wait;
        await route.fulfill({ response });
      } finally {
        responseFinished.resolve();
      }
    };
    await page.route(projectApi, delayPatch);
    try {
      await control(edit(page), "button", "Save changes").click();
      await Promise.race([committed.wait, delay(8000, undefined, { ref: false }).then(() => assert.fail("PATCH did not commit"))]);
      const expected = [[submitted, record.revision + 1]];
      assert.deepEqual(sqliteProject(env, record.id), expected);
      await control(edit(page), "combobox", "Display language").selectOption("zh-CN");
      assert.equal(await chineseScope.inputValue(), submitted);
      await page.evaluate(() => history.back());
      await warning.getByText("正在保存", { exact: true }).waitFor();
      await warning.getByText(/已提交的保存可能仍在处理/).waitFor();
      await assertFocused(chineseKeep);
      await page.keyboard.press("Space");
      await afterCloseAnimation(page);
      assert.equal(page.url(), projectUrl);
      assert.equal(await chineseScope.inputValue(), submitted);
      await control(chineseEdit, "combobox", "显示语言").selectOption("en-US");
      await page.evaluate(() => history.back());
      await warning.getByText("Save in progress", { exact: true }).waitFor();
      await warning.getByText(/A submitted save may still finish or may have already finished/).waitFor();
      await assertFocused(keep);
      await images.capture(page, "r4-pending-write-warning-en.png");
      await page.keyboard.press("Tab");
      const leave = control(warning, "button", "Leave and check the result later");
      await assertFocused(leave);
      await page.keyboard.press("Space");
      await page.waitForURL(origin + "/projects");
      await control(page, "heading", "Projects").waitFor();
      await assertFocused(page.locator("#content"));
      releasePatch.resolve();
      await responseFinished.wait;
      assert.equal(await edit(page).count(), 0);
      assert.equal(await page.getByRole("alert").count(), 0);
      assert.deepEqual(sqliteProject(env, record.id), expected);
      assert.equal(patches, 1);
      await projectLink.click();
      await page.waitForURL(projectUrl);
      await enter(page);
      assert.equal(await scope(page).inputValue(), submitted);
      await control(edit(page), "button", "Cancel").click();
      pass("Committed PATCH stays durable when the user leaves with browser Back before the response in real Edge", {
        revision: record.revision + 1, patches, destination: "/projects",
        continuePreservedDraft: true, noObsoleteFeedback: true, pendingLanguageSwitch: true,
      });
    } finally {
      releasePatch.resolve();
      if (patches) await responseFinished.wait;
      await page.unroute(projectApi, delayPatch);
    }
  }), { webDirectory }));

await save({ ...browser, osVersion: version(), osRelease: release(), screenshots: images.hashes });
