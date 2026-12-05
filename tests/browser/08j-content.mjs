import assert from "node:assert/strict";
import maturityCopy from "../../core/maturity_text.json" with { type: "json" };
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, output, webDirectory] = process.argv;
assert(python && edge && output, "Use node 08j-content.mjs <python-exe> <edge-exe> <evidence-dir> [web-dir]");
const { pass, save } = transcript("Task 08-J bilingual assessment and search", output);
const evidence = screenshots(python, output);

const result = await withInstance(python, async ({ withServer, env }) => withServer(async (origin) => {
  const call = request.bind(null, origin);
  const project = await call("/projects", 201, "POST", { name: "双语门店 Bilingual store" });
  const path = "/projects/" + project.id;
  const original = await call(`${path}/rubric/versions/1`, 200);
  const assessment = await call(`${path}/assessments`, 201, "POST", {
    name: "历史评估 Historical assessment", rubric_version: 1, priorities: {},
    answers: { "PROCUREMENT-1": { value: 1 }, "INVENTORY-1": { value: 5 } },
  });
  const excerpt = "仓库库存\tStock";
  await call(`${path}/knowledge/documents`, 201, "POST", {
    title: "双语门店文档", file_name: "库存.txt", file_base64: Buffer.from(excerpt).toString("base64"),
  });
  return await withBrowser(edge, origin, env, async (page) => {
    await page.goto(origin + path + "/maturity");
    const picker = page.locator("#locale-picker");
    for (const [locale, label] of [["zh-CN", "新建评估"], ["en-US", "New assessment"]]) {
      await picker.selectOption(locale);
      await control(page, "button", label).click();
      const form = control(page, "dialog", label);
      for (const question of original.questions) {
        const prompt = maturityCopy.prompts[question.dimension_id][locale];
        const input = control(form, "combobox", prompt);
        await input.waitFor();
        assert.equal(await input.getAttribute("name"), `answer-${question.id}`);
        assert.deepEqual(await input.locator("option").evaluateAll(items => items.map(item => item.value)),
          ["UNKNOWN", "N/A", "1", "2", "3", "4", "5"]);
      }
      for (const [field, copy] of Object.entries(maturityCopy.anchors)) {
        const score = field.at(-1);
        assert.equal(await form.getByText(`${score} · ${copy[locale]}`, { exact: true }).count(), 8);
      }
      await evidence.capture(page, `maturity-${locale}.png`);
      await page.keyboard.press("Escape");
    }
    await picker.selectOption("zh-CN");
    await control(page, "button", "编辑评分标准").click();
    const editor = control(page, "dialog", "编辑评分标准");
    const prompt = editor.locator('[name="prompt-PROCUREMENT-1"]');
    assert.equal(await prompt.inputValue(), original.questions[0].prompt);
    await prompt.fill("门店自定义采购问题");
    const edited = await submit(page, editor, "保存评分标准版本", `${path}/rubric/versions`);
    assert.deepEqual(edited.questions, [{ ...original.questions[0], prompt: "门店自定义采购问题" }, ...original.questions.slice(1)]);
    assert.deepEqual(await call(`${path}/rubric/versions/1`, 200), original);
    assert.deepEqual(await call(`${path}/assessments/${assessment.id}`, 200), assessment);
    pass("All eight Chinese and English questions and anchors preserve option ordering and IDs; editing raw text preserves the prior rubric and assessment");

    await page.goto(origin + path + "/knowledge");
    for (const [locale, label] of [["zh-CN", "搜索词"], ["en-US", "Search terms"]]) {
      await picker.selectOption(locale);
      const box = control(page, "searchbox", label);
      for (const [query, marks] of [["库存", ["库存"]], ["sToCk", ["Stock"]], ["库存 STock", ["库存", "Stock"]], ["库存stock", ["库存\tStock"]]]) {
        await box.fill(query);
        const pending = page.waitForResponse(response => new URL(response.url()).searchParams.get("q") === query);
        await box.press("Enter");
        const response = await pending;
        assert.equal(response.status(), 200);
        const [citation] = await response.json();
        assert.equal(citation.text, excerpt);
        const quote = page.locator("blockquote");
        await quote.locator("mark").last().getByText(marks.at(-1)).waitFor();
        assert.equal(await quote.textContent(), excerpt);
        assert.deepEqual(await quote.locator("mark").allTextContents(), marks);
      }
      await evidence.capture(page, `knowledge-${locale}.png`);
    }
    pass("Chinese, English, mixed and joined searches highlight original citation text in both UI languages");
  });
}), { webDirectory });

await save({ ...result, screenshotHashes: evidence.hashes });
