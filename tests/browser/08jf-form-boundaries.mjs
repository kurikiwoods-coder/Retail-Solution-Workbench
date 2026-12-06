import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { control, transcript, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, evidence] = process.argv;
assert(python && edge && evidence);
const { pass, save } = transcript("Task 08J addendum form and presentation checks", evidence);

const app = new URL("../../apps/web/", import.meta.url);
const requireFromApp = createRequire(new URL("package.json", app));
const { createServer } = await import(pathToFileURL(requireFromApp.resolve("vite")).href);
const vite = await createServer({
  root: fileURLToPath(app), appType: "custom",
  server: { middlewareMode: true, watch: null, ws: false },
});
try {
  const { currencyFormat, formatDate, numberFormat, percentFormat } = await vite.ssrLoadModule("/src/format.ts");
  for (const locale of ["zh-CN", "en-US"]) {
    const currency = currencyFormat(locale, "USD");
    const parts = currency.formatToParts(-130000.123456);
    assert(parts.some(({ type, value }) => type === "currency" && value === "USD"));
    assert(parts.some(({ type, value }) => type === "fraction" && value === "123456"));
    assert(parts.some(({ type }) => type === "minusSign"));
    assert(parts.some(({ type }) => type === "group"));
    assert.equal(numberFormat(locale).format(0), "0");
    const ratio = 0.384615;
    assert.equal(percentFormat(locale, 4).format(ratio), "38.4615%");
    assert.equal(ratio, 0.384615);
    const isoUtc = "2026-12-05T21:00:00Z";
    const isoOffset = "2026-12-05T13:00:00-08:00";
    assert.equal(formatDate(locale, isoUtc, true), formatDate(locale, isoOffset, true));
    assert.equal(formatDate(locale, ""), "");
    pass("Negative USD, precision, grouping, zero, percentage, date offset and missing date", { locale });
  }
} finally {
  await vite.close();
}

const checks = await withInstance(python, ({ withServer, env }) => withServer(async origin =>
  withBrowser(edge, origin, env, async page => {
    const api = request.bind(null, origin);
    const names = [
      ["zh-CN", "新建项目", "项目名称", "创建项目", "门店盘点、补货与调拨。".repeat(8) + " Q4"],
      ["en-US", "New project", "Project name", "Create project", ("Pilot-Warehouse/Replenishment. ".repeat(4)).slice(0, 94) + " 合成"],
    ];
    for (const [locale, title, label, submit, name] of names) {
      await page.goto(origin + "/projects", { waitUntil: "networkidle" });
      await page.locator("#locale-picker").selectOption(locale);
      await control(page, "button", title).click();
      const dialog = control(page, "dialog", title);
      const input = control(dialog, "textbox", label);
      const before = await api("/projects", 200);
      await control(dialog, "button", submit).click();
      assert.equal(await input.evaluate(node => node.validity.valueMissing), true);
      assert.deepEqual(await api("/projects", 200), before);
      await input.fill(name);
      const leaving = page.waitForEvent("dialog");
      const reloading = page.reload();
      const confirmation = await leaving;
      assert.equal(confirmation.type(), "beforeunload");
      await confirmation.accept();
      await reloading;
      await control(page, "button", title).click();
      assert.equal(await control(dialog, "textbox", label).inputValue(), "");
      assert.deepEqual(await api("/projects", 200), before);
      pass("Required input and refresh during unsaved editing leave records untouched", { locale });

      await input.fill(name);
      const endpoint = origin + "/api/v1/projects";
      let writes = 0;
      await page.route(endpoint, async route => {
        if (route.request().method() === "POST") {
          writes++;
          await new Promise(resolve => setTimeout(resolve, 200));
        }
        await route.continue();
      });
      const saved = page.waitForResponse(res => res.url() === endpoint && res.request().method() === "POST");
      await control(dialog, "button", submit).evaluate(node => {
        node.click();
        node.click();
      });
      const response = await saved;
      assert.equal(response.status(), 201);
      const project = await response.json();
      await dialog.waitFor({ state: "hidden" });
      await page.unroute(endpoint);
      assert.equal(writes, 1);
      assert.equal((await api("/projects", 200)).filter(record => record.name === name).length, 1);
      assert.equal(project.name, name);
      assert.equal(project.customer_id, null);
      assert.equal(project.store_count, null);
      assert.equal(project.scope, "");
      pass("Long bilingual text, Unicode, omitted optional data and repeated click", { locale });
      const selectText = (english, chinese) => locale === "zh-CN" ? chinese : english;
      await page.goto(origin + "/customers");
      const createCustomer = selectText("New customer", "新建客户");
      const customerName = selectText("Synthetic customer", "合成客户");
      await control(page, "button", createCustomer).click();
      const customer = control(page, "dialog", createCustomer);
      await control(customer, "textbox", selectText("Customer name", "客户名称")).fill(customerName);
      const customerSaved = page.waitForResponse(res => res.url().endsWith("/api/v1/customers") &&
        res.request().method() === "POST");
      await control(customer, "button", selectText("Create customer", "创建客户")).evaluate(node => {
        node.click();
        node.click();
      });
      assert.equal((await customerSaved).status(), 201);
      await customer.waitFor({ state: "hidden" });
      const customers = await api("/customers", 200);
      assert.equal(customers.filter(record => record.name === customerName).length, 1);
      pass("Rapid shared record dialog submission saves one customer", { locale });
    }
  }, { storedLocale: null }),
  ), { webDirectory: fileURLToPath(new URL("../../apps/web/dist", import.meta.url)) });
await save(checks);
