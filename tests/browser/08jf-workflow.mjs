import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { control, screenshots, submit, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , pythonArgument, edge, directory] = process.argv;
assert(pythonArgument && edge && directory, "Use node 08jf-workflow.mjs <python> <edge> <evidence-dir>");
const python = path.resolve(pythonArgument);
const { pass, save } = transcript("Task 08J final bilingual business journeys", directory);
const images = screenshots(python, directory);
const provider = { RETAIL_WORKBENCH_PROVIDER: "fixture" };
const root = new URL("../../", import.meta.url);
const zh = "zh-CN";
const en = "en-US";
const otherLocale = locale => locale === zh ? en : zh;
const documentLanguage = locale => locale === en ? "en" : locale;

function journey(page, locale) {
  const text = (english, chinese) => locale === zh ? chinese : english;
  const field = (view, role, english, chinese) => control(view, role, text(english, chinese));
  const visible = (view, english, chinese) => view.getByText(text(english, chinese), { exact: true }).waitFor();
  const fill = async (view, values) => {
    for (const [english, chinese, value, role = "textbox"] of values) {
      const input = field(view, role, english, chinese);
      if (role === "combobox" || role === "listbox") await input.selectOption(value);
      else await input.fill(value);
    }
  };
  const open = async (view, english, chinese, suffix = "") => {
    await field(view, "button", english, chinese).click();
    const form = control(page, "dialog", text(english, chinese) + suffix);
    await form.waitFor();
    return form;
  };
  const go = (english, chinese) => field(page, "link", english, chinese).click();
  const saveForm = (form, english, chinese, route, options) =>
    submit(page, form, text(english, chinese), route, options);
  const check = (step, name, detail = {}) => pass(name, { locale, step, ...detail });
  return { page, locale, text, field, visible, fill, open, go, saveForm, check };
}

const rowFor = (page, name) => page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });

async function responseFor(page, route, method, act, status = 201) {
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === "/api/v1" + route &&
    response.request().method() === method);
  await act();
  const response = await pending;
  assert.equal(response.status(), status, `${method} ${route}: ${await response.text()}`);
  return { data: await response.json(), language: response.request().headers()["accept-language"] };
}

async function download(page, link, file) {
  const pending = page.waitForEvent("download");
  await link.click();
  const bytes = await readFile(await (await pending).path());
  assert.equal(bytes.length, file.byte_count);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256);
  return bytes;
}

async function createDirectoryRecords(ui) {
  const { page, text, field, visible, fill, open, go, saveForm, check } = ui;
  const customerName = text("Synthetic specialty operator", "合成专卖零售企业");
  const projectName = text("Synthetic specialty replenishment", "合成专卖门店补货示范");
  const scope = text("Review daily stock counts at 20 pilot stores.", "核对二十家试点门店的每日库存。");
  await go("Customers", "客户");
  const customerForm = await open(page, "New customer", "新建客户");
  await fill(customerForm, [["Customer name", "客户名称", customerName]]);
  const customer = await saveForm(customerForm, "Create customer", "创建客户", "/customers");
  assert.equal(customer.name, customerName);
  check(1, "Create customer");

  await go("Projects", "项目");
  const projectForm = await open(page, "New project", "新建项目");
  await fill(projectForm, [["Project name", "项目名称", projectName]]);
  const project = await saveForm(projectForm, "Create project", "创建项目", "/projects");
  const base = "/projects/" + project.id;
  await field(rowFor(page, projectName), "link", "Open project", "打开项目").click();
  await control(page, "heading", projectName).waitFor();
  check(2, "Create and open project");

  const scopeForm = await open(page, "Edit project", "编辑项目");
  await fill(scopeForm, [
    ["Customer", "客户", customer.id, "combobox"], ["Scope", "范围", scope],
    ["Exclusions", "排除范围", text("Exclude payroll.", "不含薪资。")],
    ["Store count", "门店数量", "20", "spinbutton"], ["Systems", "系统", text("Synthetic POS", "合成收银系统")],
    ["Assumptions", "假设", text("Count daily.", "按天盘点。")],
  ]);
  const saved = await saveForm(scopeForm, "Save changes", "保存更改", base, { status: 200, method: "PATCH" });
  assert.deepEqual([saved.customer_id, saved.scope, saved.store_count], [customer.id, scope, 20]);
  await visible(page, scope, scope);
  check(3, "Assign customer and save project scope");

  const memberName = text("Synthetic inventory lead", "合成库存负责人");
  const memberForm = await open(page, "New stakeholder", "新建干系人");
  await fill(memberForm, [["Stakeholder name", "干系人姓名", memberName],
    ["Role", "角色", text("Store operations", "门店运营")], ["Notes", "备注", scope]]);
  const member = await saveForm(memberForm, "Create stakeholder", "创建干系人", base + "/stakeholders");
  assert.deepEqual([member.project_id, member.name], [project.id, memberName]);
  await rowFor(page, memberName).waitFor();
  check(4, "Add a scoped stakeholder");
  return { base, project: saved, member };
}

async function assess(ui, base, member) {
  const { page, text, field, visible, fill, open, go, saveForm, check } = ui;
  const sourceTitle = text("Synthetic receiving interview", "合成收货访谈");
  const excerpt = text("Stores reconcile stock daily.", "门店每天对账库存。");
  const locator = text("Interview, paragraph 1", "访谈第 1 段");
  await go("Discovery", "调研");
  const sourceForm = await open(page, "New source", "新建来源");
  await fill(sourceForm, [
    ["Source title", "来源标题", sourceTitle], ["Source type", "来源类型", "INTERVIEW", "combobox"],
    ["Origin", "出处", text("Synthetic pilot", "合成试点")], ["Authorization", "授权状态", "LOCAL_ONLY", "combobox"],
    ["Content", "内容", excerpt], ["Stakeholder", "干系人", member.id, "combobox"],
  ]);
  const source = await saveForm(sourceForm, "Create source", "创建来源", base + "/sources");
  assert.equal(source.current_revision.content, excerpt);
  assert.equal(source.current_revision.stakeholder_id, member.id);
  check(5, "Save discovery interview and stakeholder");

  const evidenceForm = await open(page, "New evidence", "新建证据");
  await fill(evidenceForm, [["Source revision", "来源版本", source.current_revision.id, "combobox"],
    ["Locator", "位置", locator], ["Excerpt", "摘录", excerpt]]);
  const evidence = await saveForm(evidenceForm, "Create evidence", "创建证据", base + "/evidence");
  assert.deepEqual([evidence.locator, evidence.excerpt, evidence.source_revision_id], [locator, excerpt, source.current_revision.id]);
  check(6, "Create evidence pinned to the original source revision");

  await go("Maturity assessment", "成熟度评估");
  const form = await open(page, "New assessment", "新建评估");
  const question = [
    "How reliably can stores see available stock and act on replenishment needs?",
    "各门店能否可靠地掌握可用库存并根据补货需求采取行动？",
  ];
  await fill(form, [["Assessment name", "评估名称", text("Synthetic retail assessment", "合成零售成熟度评估")],
    [...question, "3", "combobox"], ["Evidence · INVENTORY-1", "证据 · INVENTORY-1", evidence.id, "listbox"]]);
  for (const anchor of [
    ["1 · Manual, fragmented records or procedures.", "1 · 记录或流程以人工处理为主，且较为分散。"],
    ["3 · Standardized procedures with partial system integration.", "3 · 流程已标准化，系统已部分集成。"],
    ["5 · Integrated and measured processes with continuous improvement.", "5 · 流程已集成，设有衡量指标并持续改进。"],
  ]) await visible(field(form, "group", "Inventory", "库存"), ...anchor);
  const assessment = await saveForm(form, "Create assessment", "创建评估", base + "/assessments");
  assert.equal(assessment.current_revision.result.dimensions.INVENTORY.score, 3);
  check(7, "Create and calculate maturity assessment");
  assert.deepEqual(assessment.current_revision.answers["INVENTORY-1"], { value: 3, evidence_ids: [evidence.id] });
  check(8, "Save a scored question response and its evidence pin");
  check(9, "Display localized scoring anchors for 1, 3 and 5");
  return { assessment, source, evidence };
}

async function requirementsAndFit(ui, base, source, evidence, origin) {
  const { page, text, field, visible, fill, open, go, saveForm, check } = ui;
  const statement = text("Retail stores reconcile stock daily.", "零售门店每日核对库存。");
  const revisedStatement = text("Retail stores reconcile stock and record variance daily.", "零售门店每日核对库存并记录差异。");
  const acceptance = text("Retain daily variance records.", "保留每日盘点差异记录。");
  const fields = (value) => [
    ["Statement", "描述", value], ["Category", "类别", "INVENTORY", "combobox"],
    ["Priority", "优先级", "HIGH", "combobox"], ["Acceptance criterion", "验收标准", acceptance],
    ["Evidence", "证据", evidence.id, "listbox"],
  ];
  await go("Requirements", "需求");
  await visible(page, "No requirements yet", "暂无需求");
  const form = await open(page, "New requirement", "新建需求");
  await fill(form, fields(statement));
  const requirement = await saveForm(form, "Create requirement", "创建需求", base + "/requirements");
  assert.deepEqual(requirement.current_revision.evidence_ids, [evidence.id]);
  const route = base + "/requirements/" + requirement.id;
  const articleFor = value => page.getByRole("article").filter({
    has: control(page, "heading", requirement.uid + " · " + value),
  });
  check(10, "Create requirement with a verified evidence pin");

  const reviseForm = await open(articleFor(statement), "Revise requirement", "修订需求");
  assert.equal(await field(reviseForm, "textbox", "Statement", "描述").inputValue(), statement);
  await fill(reviseForm, [["Statement", "描述", revisedStatement]]);
  const revised = await saveForm(reviseForm, "Save changes", "保存更改", route + "/revisions");
  assert.equal(revised.current_revision.revision, 2);
  const stored = await request(origin, route + "/revisions", 200);
  assert.equal(stored.find(record => record.revision === 1).statement, statement);
  const article = articleFor(revisedStatement);
  await article.getByText(text("Version history", "版本历史"), { exact: true }).click();
  await visible(article, statement, statement);
  check(11, "Revise requirement and display retained historical text");

  const capability = await createCapability(ui, base, source, revisedStatement);
  await go("Fit-Gap", "适配差距");
  const row = page.getByRole("row").filter({ hasText: requirement.uid + " · " + revisedStatement });
  await field(row, "cell", "Unknown", "未知").waitFor();
  await field(row, "button", "Candidates", "候选项").click();
  const region = control(page, "region", requirement.uid + " · " + text("Candidates", "候选项"));
  const suggestions = await responseFor(page, route + "/candidates/suggest", "POST",
    () => field(region, "button", "Suggest candidates", "生成候选项").click(), 200);
  const candidate = suggestions.data.find(item => item.capability_id === capability.id);
  assert.equal(candidate?.origin, "RULE");
  await field(row, "cell", "Unknown", "未知").waitFor();
  check(12, "Generate rule-based Fit-Gap candidate without an automatic classification");
  const reviewForm = await open(region, "Record review", "记录评审");
  await fill(reviewForm, [
    ["Review decision", "评审决定", "APPROVED", "combobox"], ["Classification", "分类", "STANDARD", "combobox"],
    ["Candidates", "候选项", candidate.id, "listbox"],
    ["Reviewer", "评审人", text("Synthetic human reviewer", "合成人工审核人")],
    ["Rationale", "依据", acceptance],
  ]);
  const review = await saveForm(reviewForm, "Save review", "保存评审", route + "/reviews");
  assert.equal(review.status, "APPROVED");
  await field(row, "cell", "Standard", "标准").waitFor();
  check(13, "Approve a Standard Fit-Gap decision through human review");

  await go("Requirements", "需求");
  const dependencyForm = await open(page, "New requirement", "新建需求");
  await fill(dependencyForm, fields(text("Escalate recurring differences.", "上报重复出现的差异。")));
  const dependency = await saveForm(dependencyForm, "Create requirement", "创建需求", base + "/requirements");
  await go("Traceability", "需求追溯");
  const traceForm = await open(page, "New trace link", "新建追溯关系");
  await fill(traceForm, [["Source requirement", "起点需求", dependency.id, "combobox"],
    ["Relationship", "关系类型", "DEPENDS_ON", "combobox"], ["Target requirement", "目标需求", requirement.id, "combobox"]]);
  const trace = await saveForm(traceForm, "Create trace link", "创建追溯关系", base + "/traceability");
  assert.deepEqual([trace.source_requirement_id, trace.source_revision, trace.target_requirement_id, trace.target_revision],
    [dependency.id, 1, requirement.id, 2]);
  await visible(field(page, "region", "Requirement graph", "需求关系图"), "Depends on", "依赖");
  check(14, "Trace a dependency between pinned requirement revisions");
  return { requirement: revised, initialStatement: statement };
}

async function createCapability(ui, base, source, statement) {
  const { page, text, fill, open, go, saveForm } = ui;
  await go("Capabilities", "产品能力");
  const form = await open(page, "New capability", "新建能力");
  await fill(form, [
    ["Product", "产品", text("Synthetic stock platform", "合成库存平台")],
    ["Module", "模块", text("Inventory", "库存")], ["Product version", "产品版本", "1.0"],
    ["Statement", "描述", statement], ["Source revision", "来源版本", source.current_revision.id, "combobox"],
    ["Validity", "有效状态", "ACTIVE", "combobox"], ["Verification", "核验状态", "VERIFIED", "combobox"],
  ]);
  return saveForm(form, "Create capability", "创建能力", base + "/capabilities");
}

async function knowledge(ui, base, requirement) {
  const { page, locale, text, field, visible, fill, open, go, saveForm, check } = ui;
  const route = base + "/knowledge";
  const excerpt = text("Stores compare barcode counts.", "各门店核对条码数量。");
  const query = text("barcode counts", "条码数量");
  await go("Knowledge", "知识库");
  const form = await open(page, "Upload document", "上传文档");
  await fill(form, [["Document title", "文档标题", text("Synthetic compliance document", "合成合规文档")]]);
  await form.getByLabel(text("Document file", "文档文件"), { exact: true }).setInputFiles({
    name: "synthetic.txt", mimeType: "text/plain", buffer: Buffer.from(excerpt, "utf8"),
  });
  const eligible = field(form, "checkbox", "Allow this revision to be used by an opted-in model provider",
    "允许在明确选择启用后将此版本用于模型服务");
  assert.equal(await eligible.isChecked(), false);
  await eligible.check();
  const source = await saveForm(form, "Upload document", "上传文档", route + "/documents");
  assert.equal(source.current_revision.format, "TXT");
  check(15, "Import and index a synthetic UTF-8 text document");
  const region = field(page, "region", "Search document text", "检索文档文本");
  const search = field(region, "searchbox", "Search terms", "搜索词");
  await search.fill(query);
  const { data: citations, language } = await responseFor(page, route + "/search", "GET", () => search.press("Enter"), 200);
  assert.equal(language, locale);
  assert.equal(citations[0].text, excerpt);
  assert.equal(citations[0].source_revision_id, source.current_revision.id);
  await visible(region, excerpt, excerpt);
  check(16, "Search indexed text and display the original-language citation");

  const capability = await createCapability(ui, base, source, excerpt);
  await go("Knowledge", "知识库");

  const extraction = field(page, "region", "Candidate extraction", "候选提取");
  const runButton = field(extraction, "button", "Extract candidates", "提取候选项");
  const consent = field(extraction, "checkbox", "Allow this request to send eligible citations to the configured provider",
    "允许本次请求将已授权的引用发送给已配置的模型服务");
  for (const [step, task, id] of [[17, "REQUIREMENT"], [18, "FIT_GAP", requirement.id]]) {
    await fill(extraction, [["Extraction task", "提取类型", task, "combobox"],
      ["Extraction search terms", "提取搜索词", query]]);
    if (id) await fill(extraction, [["Requirement", "需求", id, "combobox"]]);
    assert.equal(await consent.isChecked(), false);
    assert.equal(await runButton.isDisabled(), true);
    await consent.check();
    const { data: run, language } = await responseFor(page, route + "/runs", "POST", () => runButton.click());
    assert.equal(language, locale);
    assert.equal(run.status, "COMPLETED", JSON.stringify(run));
    const [candidate] = run.candidates;
    assert.equal(candidate.citation.source_revision_id, source.current_revision.id);
    if (id) assert.deepEqual([candidate.capability_id, candidate.requirement_revision], [capability.id, 2]);
    check(step, "Run " + task + " candidate workflow with explicit consent", { provider: "deterministic local fixture" });
  }
}

async function processDesign(ui, base, requirement, evidence) {
  const { page, text, field, fill, open, go, saveForm, check } = ui;
  await go("Processes", "流程");
  for (const [step, kind, english, chinese, firstName, secondName] of [
    [20, "AS_IS", "AS-IS", "现状流程", text("Count existing stock", "盘点现有库存"), text("Record discrepancy", "记录差异")],
    [21, "TO_BE", "TO-BE", "目标流程", text("Compare system counts", "核对系统库存"), text("Assign reconciliation", "分配对账工作")],
  ]) {
    const panel = field(page, "region", english, chinese);
    const form = await open(panel, "Create process", "创建流程", " · " + text(english, chinese));
    const title = text(english + " synthetic workflow", "合成" + chinese);
    await fill(form, [["Title", "标题", title]]);
    const first = field(form, "group", "Step 1", "步骤 1");
    await fill(first, [["Step name", "步骤名称", firstName], ["Requirements", "需求", requirement.id, "listbox"],
      ["Evidence", "证据", evidence.id, "listbox"]]);
    await field(form, "button", "Add step", "添加步骤").click();
    await fill(field(form, "group", "Step 2", "步骤 2"), [["Step name", "步骤名称", secondName]]);
    await field(form, "button", "Add transition", "添加流转").click();
    await fill(field(form, "group", "Transition 1", "流转 1"), [
      ["From step", "起点步骤", "step-1", "combobox"], ["To step", "目标步骤", "step-2", "combobox"],
      ["Transition label", "流转标签", text("Variance found", "发现差异")],
    ]);
    const process = await saveForm(form, "Save process revision", "保存流程版本", base + "/processes/" + kind + "/revisions");
    assert.equal(process.revision, 1);
    assert.deepEqual(process.nodes[0].requirements, [{ requirement_id: requirement.id, revision: 2 }]);
    assert.deepEqual(process.nodes[0].evidence_ids, [evidence.id]);
    assert.deepEqual([process.edges[0].source, process.edges[0].target], ["step-1", "step-2"]);
    const alt = text("Process flow diagram", "流程图") + " · " + title;
    await control(panel, "img", alt).waitFor();
    await page.waitForFunction(name => [...document.images].some(image =>
      image.alt === name && image.complete && image.naturalWidth > 0), alt);
    check(step, "Save and render " + english + " process with revision pins");
  }
  check(19, "Design linked process steps and transitions");
}

async function proposalInLanguage(ui, base, requirement, evidence, exportLocale) {
  const { page, locale, text, field, fill, open, go, saveForm } = ui;
  await go("Solutions", "解决方案");
  const route = base + "/solutions/proposals";
  const form = await open(page, "Create proposal draft", "创建提案草稿");
  const languagePicker = field(form, "combobox", "Document language", "文档语言");
  assert.equal(await languagePicker.inputValue(), locale);
  await languagePicker.selectOption(exportLocale);
  const title = text("Synthetic stock proposal", "合成库存提案") + " " + exportLocale;
  const scope = text("Use the daily variance ledger.", "使用每日差异台账。");
  await fill(form, [["Title", "标题", title], ["Scope", "范围", scope],
    ["Exclusions", "排除项", text("Exclude payroll.", "不含薪资。")],
    ["Risks", "风险", text("Review adoption at pilot stores.", "评估试点门店采用情况。")],
    ["Dependencies", "依赖", text("Local inventory platform.", "本地库存平台。")],
    ["Assumptions", "假设", text("Daily reviews.", "每日核查。")],
    ["Delivery roadmap", "交付路线图", text("Pilot then review.", "先试点再审查。")],
    ["Acceptance criteria", "验收标准", text("Verify ledger.", "核验台账。")]]);
  const option = field(form, "group", "Solution option 1", "解决方案选项 1");
  await fill(option, [["Option title", "方案名称", text("Ledger pilot", "台账试点")],
    ["Description", "说明", scope], ["Evidence", "证据", evidence.id, "listbox"],
    ["Requirements", "需求", requirement.id, "listbox"]]);
  const draft = await saveForm(form, "Create proposal draft", "创建提案草稿", route);
  assert.equal(draft.status, "DRAFT");
  assert.equal(draft.options[0].selected, true);
  const cardFor = version => control(page, "article", title + " · " + text("Version", "版本") + " " + version);
  const approve = await open(cardFor(draft.version), "Approve proposal", "批准提案");
  const reviewer = text("Synthetic proposal reviewer", "合成提案审核人");
  await fill(approve, [["Reviewer", "审核人", reviewer], ["Approval rationale", "审批依据", scope]]);
  const approved = await saveForm(approve, "Approve proposal", "批准提案", route + "/" + draft.id + "/approve");
  assert.equal(approved.status, "APPROVED");
  const card = cardFor(approved.version);
  await card.getByText(reviewer, { exact: true }).waitFor();
  return { approved, card, scope };
}

async function proposalDownloads(ui, result, exportLocale) {
  const { page, field } = ui;
  const { approved, card, scope } = result;
  const labels = {
    DOCX: ["Download DOCX", "下载 DOCX"], HTML: ["Download HTML", "下载 HTML"],
    AS_IS_SVG: ["Download AS-IS SVG", "下载现状流程 SVG"], TO_BE_SVG: ["Download TO-BE SVG", "下载目标流程 SVG"],
  };
  assert.deepEqual(approved.files.map(({ format }) => format).sort(), Object.keys(labels).sort());
  for (const file of approved.files) {
    const data = await download(page, field(card, "link", ...labels[file.format]), file);
    if (file.format === "HTML") {
      assert(data.toString().includes('<html lang="' + documentLanguage(exportLocale) + '">'));
      assert(data.toString().includes(scope));
    } else if (file.format === "DOCX") assert.equal(data.subarray(0, 2).toString(), "PK");
    else assert.match(data.toString(), /<svg[\s>]/);
  }
}

async function finance(ui, base) {
  const { page, text, field, fill, open, go, saveForm, check } = ui;
  await go("Value scenarios", "价值测算");
  const name = text("Synthetic retail value", "合成零售价值测算");
  const form = await open(page, "New scenario", "新建场景");
  await fill(form, [["Scenario name", "场景名称", name],
    ["Assumptions", "假设", text("Undiscounted cash flows.", "不折现现金流。")],
    ["Risks", "风险", text("Adoption may vary.", "采用率可能波动。")]]);
  const baseGroup = field(form, "group", "Base", "基准");
  const cost = field(baseGroup, "textbox", "Initial cost", "初始成本");
  await cost.fill("-100000");
  assert.equal(await cost.evaluate(input => input.validity.patternMismatch), true);
  await cost.fill("100000");
  for (const [english, chinese, benefit] of [["Low", "低值", "50000"], ["Base", "基准", "60000"], ["High", "高值", "70000"]]) {
    const group = field(form, "group", english, chinese);
    await fill(group, [["Initial cost", "初始成本", "100000"]]);
    const costs = field(group, "group", "Recurring costs", "经常性成本");
    await field(costs, "button", "Add cost", "添加成本").click();
    await fill(costs, [["Line name", "项目名称", text("Maintenance", "维护")], ["Annual amounts", "年度金额", "10000"]]);
    const benefits = field(group, "group", "Recurring benefits", "经常性收益");
    await field(benefits, "button", "Add benefit", "添加收益").click();
    await fill(benefits, [["Line name", "项目名称", text("Efficiency", "效率改善")], ["Annual amounts", "年度金额", benefit]]);
  }
  await fill(baseGroup, [["Annual COGS", "年度销售成本", "3650000"], ["Inventory days reduced", "库存周转天数减少量", "5"]]);
  const benefits = field(baseGroup, "group", "Recurring benefits", "经常性收益");
  await fill(benefits, [["Annual amounts", "年度金额", "60000, 60000"]]);
  await field(form, "button", "Create scenario", "创建场景").click();
  await form.getByRole("alert").filter({ hasText: text("Check the values", "请检查输入") }).waitFor();
  await fill(benefits, [["Annual amounts", "年度金额", "60000"]]);
  const scenario = await saveForm(form, "Create scenario", "创建场景", base + "/scenarios");
  const model = scenario.current_revision.results;
  assert.equal(Number(model.BASE.tco), 130000);
  check(23, "Calculate BASE TCO with the Fixture A input values", { currency: "USD", value: 130000 });
  assert.equal((Number(model.BASE.roi_ratio) * 100).toFixed(4), "38.4615");
  assert.equal(Number(model.BASE.payback_years), 2);
  check(24, "Calculate BASE ROI and payback", { roi: "38.4615%", paybackYears: 2 });
  const article = control(page, "article", name);
  for (const variant of [["Low", "低值"], ["Base", "基准"], ["High", "高值"]]) {
    await field(article, "rowheader", ...variant).waitFor();
  }
  const baseRow = field(article, "rowheader", "Base", "基准").locator("..");
  for (const value of ["USD 130,000.00", "38.4615%", text("2 years", "2 年")]) await control(baseRow, "cell", value).waitFor();
  assert(Number(model.LOW.roi_ratio) < Number(model.BASE.roi_ratio));
  assert(Number(model.BASE.roi_ratio) < Number(model.HIGH.roi_ratio));
  check(25, "Compare LOW, BASE and HIGH in one localized model");
  return scenario;
}

async function reportInLanguage(ui, base, assessment, scenario, exportLocale) {
  const { page, locale, text, field, fill, open, go, saveForm } = ui;
  await go("Reports", "报告");
  const path = base + "/exports";
  const form = await open(page, "Create draft report", "创建报告草稿");
  const picker = field(form, "combobox", "Document language", "文档语言");
  assert.equal(await picker.inputValue(), locale);
  await picker.selectOption(exportLocale);
  const risk = text("Synthetic rollout risk.", "合成上线风险。");
  await fill(form, [["Assessment revision", "评估版本", assessment.id, "combobox"],
    ["Scenario revision", "测算版本", scenario.id, "combobox"], ["Additional risks, one per line", "其他风险，每行一项", risk]]);
  const draft = await saveForm(form, "Create draft report", "创建报告草稿", path);
  assert.deepEqual([draft.status, draft.assessment_id, draft.scenario_id], ["DRAFT", assessment.id, scenario.id]);
  const draftArticle = field(page, "article", "Draft · Report version 1", "草稿 · 报告版本 1")
    .filter({ has: page.locator('a[href="/api/v1' + path + '/' + draft.id + '/files/html"]') });
  return { path, draft, draftArticle, risk };
}

async function reportDownloads(ui, record, article, locale, risk) {
  const { page } = ui;
  assert.deepEqual(record.files.map(({ format }) => format).sort(), ["csv", "html", "md"]);
  for (const [label, format] of [["CSV", "csv"], ["Markdown", "md"], ["HTML", "html"]]) {
    const file = record.files.find(entry => entry.format === format);
    const bytes = await download(page, control(article, "link", label), file);
    if (format === "html") {
      assert(bytes.toString().includes('<html lang="' + documentLanguage(locale) + '">'));
      assert(bytes.toString().includes(risk));
    }
  }
}

function snapshot(origin, base, known) {
  const routes = [
    "", "/stakeholders/" + known.member.id, "/sources/" + known.source.id, "/evidence/" + known.evidence.id,
    "/assessments/" + known.assessment.id, "/requirements/" + known.requirement.id + "/revisions",
    "/fit-gap", "/traceability", "/knowledge/documents", "/knowledge/candidates",
    "/processes/AS_IS/revisions", "/processes/TO_BE/revisions",
    "/scenarios/" + known.scenario.id, "/exports/" + known.report.id, "/solutions/proposals/" + known.proposal.id,
  ];
  return Promise.all(routes.map(route => request(origin, base + route, 200)));
}

async function crossLanguage(ui, origin, base, records) {
  const { page, locale, check } = ui;
  const { requirement, initialStatement, evidence, assessment, scenario } = records;
  const before = await snapshot(origin, base, records);
  const picker = page.locator("#locale-picker");
  for (const target of [otherLocale(locale), locale]) {
    await picker.selectOption(target);
    const other = journey(page, target);
    assert.equal(await page.locator("html").getAttribute("lang"), target);
    await other.go("Requirements", "需求");
    const article = page.getByRole("article").filter({
      has: control(page, "heading", requirement.uid + " · " + requirement.current_revision.statement),
    });
    const form = await other.open(article, "Revise requirement", "修订需求");
    assert.equal(await other.field(form, "textbox", "Statement", "描述").inputValue(), requirement.current_revision.statement);
    assert.deepEqual(await other.field(form, "listbox", "Evidence", "证据").evaluate(input =>
      [...input.selectedOptions].map(option => option.value)), [evidence.id]);
    await page.keyboard.press("Escape");
    await article.getByText(other.text("Version history", "版本历史"), { exact: true }).click();
    await other.visible(article, initialStatement, initialStatement);
    await page.reload();
    assert.equal(await picker.inputValue(), target);
    await control(page, "heading", requirement.uid + " · " + requirement.current_revision.statement).waitFor();
  }
  const alternateLocale = otherLocale(locale);
  const alternateReport = await reportInLanguage(ui, base, assessment, scenario, alternateLocale);
  await reportDownloads(ui, alternateReport.draft, alternateReport.draftArticle, alternateLocale, alternateReport.risk);
  const alternateProposal = await proposalInLanguage(ui, base, requirement, evidence, alternateLocale);
  await proposalDownloads(ui, alternateProposal, alternateLocale);
  assert.deepEqual(await snapshot(origin, base, records), before);
  check("cross-language", "Switch both ways, edit without saving, view original history, refresh and select alternate document languages");
  return alternateReport;
}

async function interactionStates(ui, origin, base, records, alternateReport) {
  const { page, text, field, visible, fill, open, go, saveForm, check } = ui;
  const scenario = records.scenario;
  const name = scenario.current_revision.name;
  const scope = field(page, "region", "Value scenarios", "价值测算");
  const article = control(scope, "article", name);
  const requestPath = "/api/v1" + base + "/scenarios";
  const loading = Promise.withResolvers();
  await page.route(url => url.pathname === requestPath, async route => {
    await loading.promise;
    await route.abort("failed");
  }, { times: 1 });
  try {
    await go("Value scenarios", "价值测算");
    await visible(scope.getByRole("status"), "Loading…", "正在加载…");
  } finally {
    loading.resolve();
  }
  await visible(scope.getByRole("alert"), "Could not load the records. Try again.", "无法加载记录，请重试。");
  await field(scope, "button", "Try again", "重试").click();
  await article.waitFor();
  assert.equal(await scope.getByRole("alert").count(), 0);
  check("interaction", "Show a localized loading state and recover from an interrupted API read", {
    failure: "simulated transport interruption",
  });

  const form = await open(article, "Create revision", "创建新版本");
  const risks = text("Training is planned at all pilot stores.", "所有试点门店均已安排培训。");
  await fill(form, [["Risks", "风险", risks]]);
  const scenarioRoute = base + "/scenarios/" + scenario.id;
  const updated = await saveForm(form, "Create revision", "创建新版本", scenarioRoute + "/revisions");
  assert.equal(updated.current_revision.revision, scenario.current_revision.revision + 1);
  assert.deepEqual(updated.current_revision.results, scenario.current_revision.results);
  await go("Reports", "报告");
  const { path: reportRoute, draft } = alternateReport;
  const stale = field(page, "article", "Stale · Report version 1", "已失效 · 报告版本 1")
    .filter({ has: page.locator('a[href="/api/v1' + reportRoute + '/' + draft.id + '/files/html"]') });
  await stale.waitFor();
  assert.equal(await field(stale, "button", "Approve report", "批准报告").count(), 0);
  const pinned = await request(origin, reportRoute + "/" + records.report.id, 200);
  assert.deepEqual(pinned, records.report);
  assert.deepEqual(await request(origin, scenarioRoute + "/revisions/1", 200), scenario.current_revision);
  check("interaction", "Mark a dependent draft stale after a scenario revision and preserve the original approved report");
}

async function journeyRun(page, origin, locale) {
  const ui = journey(page, locale);
  const { field, fill, open, saveForm, check } = ui;
  assert.equal((await page.goto(origin)).status(), 200);
  await page.locator("#locale-picker").selectOption(locale);
  const { base, project, member } = await createDirectoryRecords(ui);
  const { assessment, source, evidence } = await assess(ui, base, member);
  const { requirement, initialStatement } = await requirementsAndFit(ui, base, source, evidence, origin);
  await knowledge(ui, base, requirement);
  await processDesign(ui, base, requirement, evidence);
  const proposal = await proposalInLanguage(ui, base, requirement, evidence, locale);
  check(22, "Create and approve a proposal pinned to both process revisions");
  const scenario = await finance(ui, base);
  const { path, draft, draftArticle, risk } = await reportInLanguage(ui, base, assessment, scenario, locale);
  check(26, "Generate a draft report in the selected document language");
  const form = await open(draftArticle, "Approve report", "批准报告");
  const reviewer = ui.text("Synthetic report reviewer", "合成报告审核人");
  await fill(form, [["Reviewer", "审核人", reviewer], ["Approval reason", "批准理由", risk]]);
  const report = await saveForm(form, "Approve report", "批准报告", path + "/" + draft.id + "/approve");
  assert.deepEqual([report.status, report.series_id], ["APPROVED", draft.series_id]);
  const article = field(page, "article", "Approved · Report version 2", "已批准 · 报告版本 2");
  await article.getByText(reviewer, { exact: true }).waitFor();
  check(27, "Approve the report and preserve its report series and input pins");
  await reportDownloads(ui, report, article, locale, risk);
  check(28, "Download and independently hash report CSV, Markdown and HTML");
  await images.capture(page, "reports-" + locale + ".png");
  await ui.go("Solutions", "解决方案");
  await proposalDownloads(ui, proposal, locale);
  check(29, "Download and independently hash proposal DOCX, HTML and both SVG files");
  await images.capture(page, "solutions-" + locale + ".png");
  const records = { project, member, assessment, source, evidence, requirement, initialStatement, scenario, report, proposal: proposal.approved };
  const alternateReport = await crossLanguage(ui, origin, base, records);
  await interactionStates(ui, origin, base, records, alternateReport);
  records.snapshot = await snapshot(origin, base, records);
  return records;
}

function cli(env, locale, command, args) {
  const result = spawnSync(python, ["-B", "-m", "apps.api", command, "--locale", locale, ...args], {
    cwd: root, env, encoding: "utf8", windowsHide: true,
  });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  return JSON.parse(result.stdout);
}

await mkdir(directory, { recursive: true });
await withInstance(python, async ({ withServer, env }) => {
  const projects = new Map();
  const active = {};
  let writer;
  await withServer(async (origin, pid) => {
    writer = pid;
    for (const locale of [zh, en]) {
      active[locale] = await withBrowser(edge, origin, env, async page => {
        projects.set(locale, await journeyRun(page, origin, locale));
      }, { storedLocale: null });
    }
  }, provider);
  assert.notEqual(projects.get(zh).project.id, projects.get(en).project.id);
  const restart = await withServer(async (origin, pid) => {
    assert.notEqual(pid, writer);
    for (const [locale, known] of projects) {
      const base = "/projects/" + known.project.id;
      assert.deepEqual(await snapshot(origin, base, known), known.snapshot);
      pass("Application restart preserves original records, reviewed decisions and numerical results", { locale });
    }
    return withBrowser(edge, origin, env, async page => {
      const known = projects.get(zh);
      await page.goto(origin + "/projects/" + known.project.id + "/requirements");
      await control(page, "heading", known.requirement.uid + " · " + known.requirement.current_revision.statement).waitFor();
    }, { storedLocale: zh });
  }, provider);
  const recoveries = {};
  for (const [locale] of projects) {
    const backup = path.join(env.TEMP, "backups", "business-" + locale + ".sqlite3");
    const made = cli(env, locale, "backup", ["--data-dir", path.join(env.TEMP, "instance"), "--destination", backup]);
    const digest = createHash("sha256").update(await readFile(backup)).digest("hex");
    assert.equal(made.sha256, digest);
    assert.equal((await readFile(backup + ".sha256", "utf8")).trim(), digest);
    await withInstance(python, async restored => {
      const data = path.join(restored.env.TEMP, "instance");
      const result = cli(restored.env, locale, "restore", ["--source", backup, "--data-dir", data]);
      assert.equal(result.source_sha256, digest);
      const verified = cli(restored.env, locale, "check", ["--data-dir", data]);
      recoveries[locale] = { sha256: digest, ...verified };
      await restored.withServer(async origin => {
        for (const known of projects.values()) {
          assert.deepEqual(await snapshot(origin, "/projects/" + known.project.id, known), known.snapshot);
        }
      }, provider);
    });
    pass("Back up, verify checksum, restore and reopen both saved projects", { locale, step: 30, entryPoint: "CLI and API" });
  }
  await save({ active, restart, recoveries, screenshots: images.hashes });
});
