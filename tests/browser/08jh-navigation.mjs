import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { control, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidence] = process.argv;
assert(python && edge && evidence);
const { pass, save } = transcript("Task 08J unsaved form and navigation protection", evidence, "navigation.jsonl");

const browser = await withInstance(python, ({ withServer, env }) => withServer(async origin =>
  withBrowser(edge, origin, env, async page => {
    const api = request.bind(null, origin);
    const warning = page.getByRole("alertdialog");
    const location = () => new URL(page.url()).pathname;
    const nav = (name) => control(control(page, "navigation", "Main navigation"), "link", name);
    async function decide(label) {
      await control(warning, "button", label).click();
      await warning.waitFor({ state: "hidden" });
    }
    const keepEditing = (label = "Continue editing") => decide(label);
    const discard = (label = "Discard changes") => decide(label);
    const newProject = control(page, "button", "New project");
    const projectForm = control(page, "dialog", "New project");
    const nameInput = control(projectForm, "textbox", "Project name");

    await page.goto(origin);
    await nav("Projects").click();
    await nav("Customers").click();
    await page.goBack();
    assert.equal(location(), "/projects");
    await newProject.click();
    await nameInput.fill("Synthetic project draft");
    await page.evaluate(() => history.back());
    await keepEditing();
    assert.equal(location(), "/projects");
    assert.equal(await nameInput.inputValue(), "Synthetic project draft");
    await page.evaluate(() => history.forward());
    await keepEditing();
    assert.equal(location(), "/projects");
    assert.equal(await nameInput.inputValue(), "Synthetic project draft");
    await page.evaluate(() => history.forward());
    await discard();
    await page.waitForURL(origin + "/customers");
    await projectForm.waitFor({ state: "hidden" });
    assert.deepEqual(await api("/projects", 200), []);
    await page.goBack();
    await newProject.click();
    await nameInput.fill("Temporary draft");
    await nameInput.fill("");
    await page.goBack();
    assert.equal(location(), "/");
    assert.equal(await warning.count(), 0);
    pass("Back and Forward preserve the draft and history on continue, with discard and value reversion verified");

    await nav("Projects").click();
    await newProject.click();
    await nameInput.fill("待保存 · Synthetic draft");
    await page.keyboard.press("Escape");
    await keepEditing();
    assert.equal(await nameInput.inputValue(), "待保存 · Synthetic draft");
    await control(projectForm, "combobox", "Display language").selectOption("zh-CN");
    const chineseProject = control(page, "dialog", "新建项目");
    assert.equal(await control(chineseProject, "textbox", "项目名称").inputValue(), "待保存 · Synthetic draft");
    await control(chineseProject, "button", "取消").click();
    await keepEditing("继续编辑");
    const native = page.waitForEvent("dialog");
    await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
    const beforeUnload = await native;
    assert.equal(beforeUnload.type(), "beforeunload");
    await beforeUnload.dismiss();
    assert.equal(await control(chineseProject, "textbox", "项目名称").inputValue(), "待保存 · Synthetic draft");
    const created = await submit(page, chineseProject, "创建项目", "/projects");
    assert.equal(created.name, "待保存 · Synthetic draft");
    assert.equal((await api("/projects", 200)).length, 1);
    await page.reload();
    assert.equal(await page.locator("#locale-picker").inputValue(), "zh-CN");
    await page.locator("#locale-picker").selectOption("en-US");
    pass("Escape, Cancel, native refresh cancellation and bilingual input persistence before and after save");

    const base = "/projects/" + created.id;
    const rubricPath = base + "/rubric/versions";
    const [originalRubric] = await api(rubricPath, 200);
    const replacement = await api(rubricPath, 201, "POST", {
      version: originalRubric.version, dimensions: originalRubric.dimensions, questions: originalRubric.questions,
    });
    await page.goto(origin + base + "/maturity");
    await control(page, "button", "New assessment").click();
    const assessment = control(page, "dialog", "New assessment");
    const answer = assessment.locator('select[name^="answer-"]').first();
    const assessmentName = control(assessment, "textbox", "Assessment name");
    await assessmentName.fill("合成评估 · Synthetic assessment");
    await answer.selectOption("3");
    await control(assessment, "combobox", "Display language").selectOption("zh-CN");
    const chineseAssessment = control(page, "dialog", "新建评估");
    assert.equal(await control(chineseAssessment, "textbox", "评估名称").inputValue(), "合成评估 · Synthetic assessment");
    assert.equal(await chineseAssessment.locator('select[name^="answer-"]').first().inputValue(), "3");
    await control(chineseAssessment, "combobox", "显示语言").selectOption("en-US");
    const rubricVersion = assessment.locator('select[name="rubric_version"]');
    await rubricVersion.selectOption(String(originalRubric.version));
    await keepEditing();
    assert.equal(await rubricVersion.inputValue(), String(replacement.version));
    assert.equal(await answer.inputValue(), "3");
    await rubricVersion.selectOption(String(originalRubric.version));
    await discard();
    assert.equal(await rubricVersion.inputValue(), String(originalRubric.version));
    assert.equal(await answer.inputValue(), "UNKNOWN");
    assert.equal(await assessmentName.inputValue(), "合成评估 · Synthetic assessment");
    pass("Changing a rubric version requires consent to discard modified scores and preserves the assessment name");
    await control(assessment, "button", "Cancel").click();
    await discard();
    await assessment.waitFor({ state: "hidden" });
    assert.deepEqual(await api(base + "/assessments", 200), []);

    await control(page, "button", "Edit rubric").click();
    const rubric = control(page, "dialog", "Edit rubric");
    const questionIds = rubric.locator('input[name="question"]');
    const initialIds = await questionIds.evaluateAll(nodes => nodes.map(node => node.value));
    const initialCount = initialIds.length;
    const cancelRubric = () => control(rubric, "button", "Cancel").click();
    const questionButtons = (name) => control(rubric, "button", name);
    await questionButtons("Add question").first().click();
    assert.equal(await questionIds.count(), initialCount + 1);
    await cancelRubric();
    await keepEditing();
    await rubric.waitFor({ state: "visible" });
    assert.equal(await questionIds.count(), initialCount + 1);
    const addedId = (await questionIds.evaluateAll(nodes => nodes.map(node => node.value))).find(id => !initialIds.includes(id));
    const newQuestion = rubric.locator(`input[name="question"][value="${addedId}"]`).locator("..");
    await control(newQuestion, "button", "Remove question").click();
    assert.equal(await questionIds.count(), initialCount);
    await cancelRubric();
    await rubric.waitFor({ state: "hidden" });
    assert.equal(await warning.count(), 0);
    pass("Real assessment scores and input survive locale changes; adding and reverting a rubric question changes guard state");

    const alternate = await api("/projects", 201, "POST", { name: "Synthetic alternative" });
    const requirement = await api(base + "/requirements", 201, "POST", {
      statement: "Reconcile daily inventory.", category: "INVENTORY", priority: "HIGH", in_scope: true,
      acceptance_criterion: "Review variance records.", evidence_ids: [],
    });
    await page.goto(origin + base + "/knowledge");
    const query = control(page, "textbox", "Extraction search terms");
    const upload = control(page, "button", "Upload document");
    const document = control(page, "dialog", "Upload document");
    await query.fill("Synthetic extraction draft");
    const task = page.locator('select[name="task"]');
    const requirementSelect = page.locator('select[name="requirement"]');
    await task.selectOption("FIT_GAP");
    await requirementSelect.selectOption(requirement.id);
    await task.selectOption("REQUIREMENT");
    await requirementSelect.waitFor({ state: "detached" });
    await task.selectOption("FIT_GAP");
    await requirementSelect.waitFor();
    assert.equal(await requirementSelect.inputValue(), requirement.id);
    await task.selectOption("REQUIREMENT");
    pass("Switching knowledge extraction tasks preserves the selected requirement and query draft");
    await upload.click();
    await control(document, "button", "Cancel").click();
    await document.waitFor({ state: "hidden" });
    assert.equal(await warning.count(), 0);
    assert.equal(await query.inputValue(), "Synthetic extraction draft");

    await upload.click();
    await control(document, "textbox", "Document title").fill("Synthetic file");
    const file = document.locator('input[type="file"]');
    await file.setInputFiles({
      name: "synthetic.txt", mimeType: "text/plain", buffer: Buffer.from("Synthetic reorder point for multilingual testing."),
    });
    await control(document, "combobox", "Display language").selectOption("zh-CN");
    const chineseDocument = control(page, "dialog", "上传文档");
    assert.equal(await control(chineseDocument, "textbox", "文档标题").inputValue(), "Synthetic file");
    assert.equal(await chineseDocument.locator('input[type="file"]').evaluate(input => input.files[0].name), "synthetic.txt");
    await control(chineseDocument, "combobox", "显示语言").selectOption("en-US");
    assert.equal(await page.locator('input[name="query"]').inputValue(), "Synthetic extraction draft");
    const uploaded = await submit(page, document, "Upload document", base + "/knowledge/documents");
    assert.equal(uploaded.current_revision.title, "Synthetic file");
    assert.equal(await query.inputValue(), "Synthetic extraction draft");
    await nav("Projects").click();
    await keepEditing();
    assert.equal(location(), base + "/knowledge");
    assert.equal(await query.inputValue(), "Synthetic extraction draft");
    await upload.click();
    await control(document, "textbox", "Document title").fill("Discard this document");
    await control(document, "button", "Cancel").click();
    await discard();
    await document.waitFor({ state: "hidden" });
    assert.equal(await query.inputValue(), "Synthetic extraction draft");
    await control(page, "link", "Capture a requirement manually").click();
    await keepEditing();
    assert.equal(await query.inputValue(), "Synthetic extraction draft");
    const chooser = page.locator("#active-project");
    await chooser.selectOption(alternate.id);
    await keepEditing();
    assert.equal(await chooser.inputValue(), created.id);
    assert.equal(await query.inputValue(), "Synthetic extraction draft");
    await chooser.selectOption(alternate.id);
    await discard();
    await page.waitForURL(origin + "/projects/" + alternate.id + "/knowledge");
    assert.equal(await query.inputValue(), "");
    pass("Inline extraction and document modal keep independent edits across language switching, save and discard");
  }), { RETAIL_WORKBENCH_PROVIDER: "fixture" }),
  { webDirectory: fileURLToPath(new URL("../../apps/web/dist", import.meta.url)) });
await save(browser);
