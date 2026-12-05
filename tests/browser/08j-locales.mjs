import assert from "node:assert/strict";
import { control, screenshots, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, directory] = process.argv;
assert(python && edge && directory, "Use node 08j-locales.mjs <python> <edge> <evidence-dir>");
const { pass, save } = transcript("Task 08-J application locale regression", directory);
const images = screenshots(python, directory);
const sections = [
  ["discovery", "调研", "Discovery"],
  ["maturity", "成熟度评估", "Maturity assessment"],
  ["requirements", "需求", "Requirements"],
  ["capabilities", "产品能力", "Capabilities"],
  ["fit-gap", "适配差距", "Fit-Gap"],
  ["scenarios", "价值测算", "Value scenarios"],
  ["reports", "报告", "Reports"],
  ["traceability", "需求追溯", "Traceability"],
  ["knowledge", "知识库", "Knowledge"],
  ["processes", "流程", "Processes"],
  ["solutions", "解决方案", "Solutions"],
];
const result = await withInstance(python, async ({ withServer, env }) => withServer(async origin => {
  const call = request.bind(null, origin);
  return await withBrowser(edge, origin, env, async page => {
    const firstRequest = page.waitForRequest(req => new URL(req.url()).pathname === "/api/v1/projects");
    await page.goto(origin);
    await control(page, "heading", "概览").waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    assert.equal((await firstRequest).headers()["accept-language"], "zh-CN");

    await control(page, "link", "打开项目").click();
    await control(page, "button", "新建项目").click();
    const draft = control(page, "dialog", "新建项目");
    const name = "双语合成项目";
    await control(draft, "textbox", "项目名称").fill(name);
    const created = page.waitForResponse(response => new URL(response.url()).pathname === "/api/v1/projects" &&
      response.request().method() === "POST");
    await control(draft, "button", "创建项目").click();
    const response = await created;
    assert.equal(response.status(), 201);
    assert.equal(response.request().headers()["accept-language"], "zh-CN");
    const project = await response.json();
    assert.equal(project.name, name);
    const base = "/projects/" + project.id;
    await page.goto(origin + base);
    await control(page, "heading", name).waitFor();
    pass("Fresh profile uses Chinese for initial API request and project creation");

    const picker = page.locator("#locale-picker");
    for (const [locale, index] of [["zh-CN", 1], ["en-US", 2]]) {
      await picker.selectOption(locale);
      assert.equal(await page.locator("html").getAttribute("lang"), locale);
      for (const section of sections) {
        const link = page.locator(`nav a[href="${base}/${section[0]}"]`);
        assert.equal(await link.textContent(), section[index]);
        await link.click();
        await control(page, "heading", section[index]).first().waitFor();
        assert.equal(new URL(page.url()).pathname, `${base}/${section[0]}`);
      }
      await page.getByText(locale === "zh-CN" ? "暂无提案。" : "No proposals yet.", { exact: true }).waitFor();
      await images.capture(page, `workspace-${locale}-desktop.png`);
      await page.reload();
      assert.equal(await picker.inputValue(), locale);
    }
    pass("All eleven project sections use the selected language and preserve it on refresh");

    const localizedRequest = page.waitForRequest(req => new URL(req.url()).pathname === "/api/v1/projects");
    await page.goto(origin + "/projects");
    assert.equal((await localizedRequest).headers()["accept-language"], "en-US");
    const englishName = "Synthetic English ownership";
    await control(page, "button", "New project").click();
    const englishDraft = control(page, "dialog", "New project");
    await control(englishDraft, "textbox", "Project name").fill(englishName);
    const englishCreated = page.waitForResponse(res => new URL(res.url()).pathname === "/api/v1/projects" &&
      res.request().method() === "POST");
    await control(englishDraft, "button", "Create project").click();
    const englishResponse = await englishCreated;
    assert.equal(englishResponse.status(), 201);
    assert.equal(englishResponse.request().headers()["accept-language"], "en-US");

    await page.setViewportSize({ width: 390, height: 844 });
    await images.capture(page, "projects-en-US-mobile-light.png");
    await control(page, "button", "Dark mode").click();
    await control(page, "button", "Toggle sidebar").click();
    await control(page, "dialog", "Workspace navigation").waitFor();
    await page.keyboard.press("Escape");
    await images.capture(page, "projects-en-US-mobile-dark.png");
    await picker.selectOption("zh-CN");
    await control(page, "heading", "项目").waitFor();
    await images.capture(page, "projects-zh-CN-mobile-dark.png");
    await control(page, "button", "深色模式").click();
    await images.capture(page, "projects-zh-CN-mobile-light.png");
    assert.deepEqual(await call(base, 200), project);
    pass("English project creation and both mobile themes in each locale preserve original project data");
  }, { storedLocale: null });
}));
await save({ ...result, screenshotHashes: images.hashes });
