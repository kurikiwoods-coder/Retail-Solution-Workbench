import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { screenshots, withBrowser } from "./browser-evidence.mjs";
import { request, withInstance } from "./m02-runtime.mjs";

const [, , python, edge, axe, evidence] = process.argv;
assert(python && edge && axe && evidence,
  "Use node 08jf-accessibility.mjs <python> <edge> <existing-axe-script> <evidence-dir>");

const projectName = "SyntheticInventoryReplenishmentAndDistributionPilot".repeat(2).slice(0, 85) + " · 合成门店补货";
const sections = ["", "maturity", "requirements", "fit-gap", "traceability", "knowledge",
  "processes", "solutions", "scenarios", "reports"];
const widths = [1440, 820, 390];
const issues = [];
const images = screenshots(python, evidence);
let configurations = 0;

async function audit(page, label) {
  const findings = await page.evaluate(async () => {
    const transitions = document.getAnimations().filter(animation =>
      Number.isFinite(animation.effect?.getComputedTiming().endTime));
    await Promise.allSettled(transitions.map(animation => animation.finished));
    const result = await globalThis.axe.run({
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
    });
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    return {
      overflow,
      violations: result.violations.map(({ id, impact, nodes }) => ({
        id, impact, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      })),
      incomplete: result.incomplete.map(({ id }) => id),
    };
  });
  const ok = findings.overflow <= 1 && findings.violations.length === 0;
  if (!ok) issues.push(label);
  configurations++;
  console.log(JSON.stringify({ label, status: ok ? "PASS" : "FAIL", ...findings }));
}

await withInstance(python, async ({ withServer, env }) => {
  await withServer(async origin => {
    const project = await request(origin, "/projects", 201, "POST", { name: projectName });
    const result = await withBrowser(edge, origin, env, async page => {
      await page.addInitScript({ path: path.resolve(axe) });
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(origin);
        for (const locale of ["zh-CN", "en-US"]) {
          await page.locator("#locale-picker").selectOption(locale);
          for (const theme of ["light", "dark"]) {
            const themeButton = page.locator(".toolbar-preferences button[aria-pressed]");
            if (await themeButton.getAttribute("aria-pressed") !== String(theme === "dark")) {
              await themeButton.click();
            }
            for (const section of ["overview", ...sections]) {
              const route = section === "overview" ? "/" : "/projects/" + project.id + (section ? "/" + section : "");
              await page.goto(origin + route, { waitUntil: "networkidle" });
              assert.equal(await page.locator("html").getAttribute("lang"), locale);
              assert.equal(await themeButton.getAttribute("aria-pressed"), String(theme === "dark"));
              await page.getByRole("main").getByRole("heading", { level: 1 }).waitFor();
              const label = [width, locale, theme, section || "project"].join("-");
              await audit(page, label);
              if (width === 390 && ["", "maturity", "scenarios", "reports"].includes(section) && theme === "dark") {
                await images.capture(page, label + ".png");
              }
            }
          }
        }
      }
      await page.setViewportSize({ width: 390, height: 900 });
      await page.goto(origin + "/projects", { waitUntil: "networkidle" });
      await page.keyboard.press("Tab");
      assert(await page.locator(".skip-link").evaluate(node => node === document.activeElement));
      await page.keyboard.press("Enter");
      assert(await page.getByRole("main").evaluate(node => node === document.activeElement));
      const sidebar = page.locator(".topbar button[aria-expanded]");
      await sidebar.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("dialog").waitFor();
      assert(await page.getByRole("dialog").evaluate(node => node.contains(document.activeElement)));
      await audit(page, "390-en-US-dark-navigation-dialog");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.activeElement?.matches(".topbar button[aria-expanded]"));
      const create = page.getByRole("button", { name: "New project", exact: true });
      await create.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert(await dialog.evaluate(node => node.contains(document.activeElement)));
      await audit(page, "390-en-US-dark-create-dialog");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === "New project");
    }, { storedLocale: null });
    console.log(JSON.stringify({ configurations, failed: issues.length, screenshots: images.hashes, ...result }));
  }, { PYTHONUTF8: "1" });
}, { webDirectory: fileURLToPath(new URL("../../apps/web/dist", import.meta.url)) });

assert.deepEqual(issues, [], "Responsive or accessibility issues were found");
