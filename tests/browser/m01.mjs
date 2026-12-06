import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const [, , python, edge, evidence] = process.argv;
if (!python || !edge || !evidence) {
  throw new Error("Use npm run m01 -- <python-exe> <edge-exe> <evidence-dir>");
}

const root = fileURLToPath(new URL("../../", import.meta.url));
const browserPath = path.resolve(edge);
const pythonPath = path.resolve(python);
const evidenceDir = path.resolve(evidence);
const scratch = await mkdtemp(path.join(os.tmpdir(), "retail-m01-browser-"));
const dataDir = path.join(scratch, "instance");
const results = [];
const screenshotHashes = {};
const fixture = {
  first: "Synthetic 50-store convenience chain",
  second: "Synthetic 20-store specialty retailer",
};

function record(check, detail) {
  const evidenceRow = { check, result: "PASS", ...detail };
  results.push(evidenceRow);
  console.log(JSON.stringify(evidenceRow));
}

async function saveScreenshot(page, filename) {
  const screenshot = await page.screenshot({ animations: "disabled" });
  const destination = path.join(evidenceDir, filename);
  await writeFile(destination, screenshot);
  assert(screenshot.equals(await readFile(destination)), `Screenshot changed while saving ${filename}`);
  screenshotHashes[filename] = createHash("sha256").update(screenshot).digest("hex");
}

function runtimeEnvironment() {
  const inherited = ["SystemRoot", "WINDIR", "PATH", "PATHEXT", "SystemDrive", "ProgramFiles",
    "ProgramFiles(x86)", "ProgramData", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "NUMBER_OF_PROCESSORS"];
  const env = Object.fromEntries(inherited.flatMap(key =>
    process.env[key] === undefined ? [] : [[key, process.env[key]]],
  ));
  return { ...env, TEMP: scratch, TMP: scratch, PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1" };
}

async function allocateLoopbackPort() {
  const socket = net.createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  socket.close();
  await once(socket, "close");
  return port;
}

async function withServer(operation) {
  const port = await allocateLoopbackPort();
  const origin = `http://127.0.0.1:${port}`;
  const args = ["-m", "apps.api", "serve", "--data-dir", dataDir, "--port", String(port)];
  const server = spawn(pythonPath, args, {
    cwd: root,
    env: runtimeEnvironment(),
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const ended = once(server, "close");
  let output = "";
  for (const stream of [server.stdout, server.stderr]) {
    stream.setEncoding("utf8");
    stream.on("data", part => { output = (output + part).slice(-5000); });
  }
  try {
    await once(server, "spawn");
    let ready = false;
    for (let attempt = 0; attempt < 120 && server.exitCode === null; attempt++) {
      const response = await fetch(`${origin}/api/v1/health`, { signal: AbortSignal.timeout(750) })
        .catch(() => null);
      if (response?.ok && (await response.json()).status === "ok") {
        ready = true;
        break;
      }
      await delay(100);
    }
    assert(ready, `FastAPI failed its loopback health check. ${output.replaceAll(scratch, "<scratch>")}`);
    await operation(origin);
  } finally {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await ended;
  }
}

async function withBrowser(origin, operation) {
  const browser = await chromium.launch({
    executablePath: browserPath,
    headless: true,
    args: ["--disable-background-networking"],
    env: runtimeEnvironment(),
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      locale: "en-US",
      serviceWorkers: "block",
    });
    await context.addInitScript(() => {
      if (!localStorage.getItem("retail-workbench.locale")) localStorage.setItem("retail-workbench.locale", "en-US");
    });
    const offOrigin = [];
    const pageErrors = [];
    const badResponses = [];
    const apiPosts = [];
    await context.route("**/*", async route => {
      const request = route.request();
      if (new URL(request.url()).origin !== origin) {
        offOrigin.push(new URL(request.url()).origin);
        await route.abort();
        return;
      }
      if (request.method() === "POST") apiPosts.push(new URL(request.url()).pathname);
      await route.continue();
    });
    await context.routeWebSocket("**/*", socket => {
      offOrigin.push("WebSocket");
      return socket.close({ code: 1008, reason: "Not used by the packaged app" });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400) {
        badResponses.push([new URL(response.url()).pathname, response.status()]);
      }
    });

    await operation({ page, origin, apiPosts });
    assert.deepEqual(pageErrors, [], "Unhandled browser errors");
    assert.deepEqual(badResponses, [], "Unexpected HTTP response errors");
    assert.deepEqual(offOrigin, [], "Off-origin page request or WebSocket attempt");
    return browser.version();
  } finally {
    await browser.close();
  }
}

const names = {
  create: "New project",
  dialog: "New project",
  input: "Project name",
  submit: "Create project",
  project: "Active project",
  language: "Language",
  theme: "Dark mode",
};

async function measureEmptyInputBoundary(input) {
  assert.equal(await input.inputValue(), "");
  await input.blur();
  const ratio = await input.evaluate(element => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const paint = canvas.getContext("2d", { colorSpace: "srgb" });
    const dialogStyle = getComputedStyle(element.closest('[role="dialog"]'));
    const inputStyle = getComputedStyle(element);
    if (Number.parseFloat(inputStyle.borderTopWidth) === 0) return 1;

    const luminance = () => {
      const [red, green, blue] = paint.getImageData(0, 0, 1, 1).data;
      const linear = value => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
    };
    paint.fillStyle = dialogStyle.backgroundColor;
    paint.fillRect(0, 0, 1, 1);
    const outside = luminance();
    paint.fillStyle = inputStyle.backgroundColor;
    paint.fillRect(0, 0, 1, 1);
    const inside = luminance();
    paint.fillStyle = inputStyle.borderTopColor;
    paint.fillRect(0, 0, 1, 1);
    const border = luminance();
    const contrast = adjacent => (Math.max(adjacent, border) + 0.05) / (Math.min(adjacent, border) + 0.05);
    return Math.min(contrast(outside), contrast(inside));
  });
  assert(ratio >= 3, `Empty project name boundary must reach 3:1 contrast. Measured ${ratio.toFixed(4)}:1`);
  return Number(ratio.toFixed(4));
}

async function createProject(page, projectName) {
  await page.getByRole("button", { name: names.create, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: names.dialog, exact: true });
  await dialog.getByRole("textbox", { name: names.input, exact: true }).fill(projectName);
  const created = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1/projects" && response.request().method() === "POST",
  );
  await dialog.getByRole("button", { name: names.submit, exact: true }).click();
  assert.equal((await created).status(), 201, "Project creation returns HTTP 201");
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("option", { name: projectName, exact: true }).waitFor({ state: "attached" });
}

try {
  await mkdir(evidenceDir, { recursive: true });
  await withServer(async origin => {
    const version = await withBrowser(origin, async ({ page, apiPosts }) => {
      assert.equal((await page.goto(origin)).status(), 200);
      await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), "en-US");

      const skipLink = page.getByRole("link", { name: "Skip to main content", exact: true });
      await page.keyboard.press("Tab");
      assert.equal(await skipLink.evaluate(element => document.activeElement === element), true);
      const hasFocusStyle = await skipLink.evaluate(element => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== "none" && style.visibility === "visible"
          && rect.right > 0 && rect.bottom > 0 && rect.width > 1 && rect.height > 1;
      });
      assert(hasFocusStyle, "Keyboard-focused skip link is visible");
      await page.keyboard.press("Enter");
      assert.equal(await page.getByRole("main").evaluate(element => document.activeElement === element), true);
      record("Keyboard skip opens the main landmark");

      const projectsLink = page.getByRole("link", { name: "Projects", exact: true });
      await projectsLink.focus();
      await page.keyboard.press("Enter");
      const projectHeading = page.getByRole("heading", { name: "Projects", exact: true });
      await projectHeading.waitFor();
      assert.equal(new URL(page.url()).pathname, "/projects");
      const overviewLink = page.getByRole("link", { name: "Overview", exact: true });
      await overviewLink.click();
      await page.getByRole("heading", { name: "Overview", exact: true }).waitFor();
      await projectsLink.click();
      await projectHeading.waitFor();
      record("Overview and Projects navigation");

      const createButton = page.getByRole("button", { name: names.create, exact: true, disabled: false });
      await createButton.press("Enter");
      const dialog = page.getByRole("dialog", { name: names.dialog, exact: true });
      const input = dialog.getByRole("textbox", { name: names.input, exact: true });
      await dialog.waitFor();
      assert.equal(await input.evaluate(element => document.activeElement === element), true);
      const lightBoundaryContrast = await measureEmptyInputBoundary(input);
      await dialog.getByRole("button", { name: names.submit, exact: true }).click();
      const formError = dialog.getByRole("alert");
      await formError.waitFor();
      assert.equal(await formError.textContent(), "Enter a project name.");
      assert.equal(await input.getAttribute("aria-invalid"), "true");
      assert.equal(apiPosts.length, 0, "An empty form must leave the API unchanged");
      assert(await dialog.isVisible(), "An empty form must stay open");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(await createButton.evaluate(element => document.activeElement === element), true);
      await createButton.click();
      await input.fill(fixture.first);
      await saveScreenshot(page, "project-form-light.png");
      await page.keyboard.press("Escape");
      const discardWarning = page.getByRole("alertdialog", { name: "Unsaved changes", exact: true });
      await discardWarning.getByRole("button", { name: "Discard changes", exact: true }).click();
      await discardWarning.waitFor({ state: "hidden" });
      await dialog.waitFor({ state: "hidden" });
      assert.equal(apiPosts.length, 0, "Discarding an unsaved project must leave the API unchanged");
      record("Accessible form focus, empty input, Escape and restored focus");

      await createProject(page, fixture.first);
      await createProject(page, fixture.second);
      assert.deepEqual(apiPosts, ["/api/v1/projects", "/api/v1/projects"]);
      const switcher = page.getByRole("combobox", { name: names.project, exact: true });
      for (const name of [fixture.first, fixture.second]) {
        await switcher.selectOption({ label: name });
        assert.equal(await switcher.locator("option:checked").textContent(), name);
      }
      const filter = page.getByRole("textbox", { name: "Filter projects", exact: true });
      const firstCell = page.getByRole("cell", { name: fixture.first, exact: true });
      const secondCell = page.getByRole("cell", { name: fixture.second, exact: true });
      await firstCell.waitFor();
      await secondCell.waitFor();
      await filter.fill("specialty");
      await firstCell.waitFor({ state: "hidden" });
      await secondCell.waitFor();
      await filter.clear();
      await firstCell.waitFor();
      record("Two project forms persist through HTTP 201, project selection and table filtering");
      await saveScreenshot(page, "projects-light-en.png");

      const theme = page.getByRole("button", { name: names.theme, exact: true });
      assert.equal(await theme.getAttribute("aria-pressed"), "false");
      await theme.focus();
      await page.keyboard.press("Space");
      assert.equal(await theme.getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator("html").evaluate(html => html.classList.contains("dark")), true);
      await createButton.click();
      await dialog.waitFor();
      const darkBoundaryContrast = await measureEmptyInputBoundary(input);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      record("Empty project name input boundary has at least 3:1 contrast in both themes", {
        lightBoundaryContrast, darkBoundaryContrast,
      });
      await page.getByRole("combobox", { name: names.language, exact: true }).selectOption("zh-CN");
      const chineseProjects = page.getByRole("heading", { name: "项目", exact: true });
      await chineseProjects.waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
      assert.equal((await page.reload()).status(), 200);
      await chineseProjects.waitFor();
      assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
      assert.equal(await page.locator("html").evaluate(html => html.classList.contains("dark")), true);
      await page.getByRole("option", { name: fixture.second, exact: true }).waitFor({ state: "attached" });
      await saveScreenshot(page, "projects-dark-zh.png");
      record("English and Simplified Chinese language, dark mode and reload persistence");
    });
    record("Browser same-origin write session", {
      edgeVersion: version,
      offOriginPageRequests: 0,
      webSocketAttempts: 0,
      pageErrors: 0,
      httpErrors: 0,
    });
  });

  await withServer(async origin => {
    const version = await withBrowser(origin, async ({ page, apiPosts }) => {
      assert.equal((await page.goto(`${origin}/projects`)).status(), 200);
      await page.getByRole("heading", { name: "Projects", exact: true }).waitFor();
      for (const name of Object.values(fixture)) {
        await page.getByRole("option", { name, exact: true }).waitFor({ state: "attached" });
      }
      const projects = await (await fetch(`${origin}/api/v1/projects`)).json();
      assert.deepEqual(projects.map(project => project.name).sort(), Object.values(fixture).sort());
      assert.deepEqual(apiPosts, []);
      record("Both exact project rows readable in a new browser after server restart");
    });
    record("Browser same-origin restart session", {
      edgeVersion: version,
      offOriginPageRequests: 0,
      webSocketAttempts: 0,
      pageErrors: 0,
      httpErrors: 0,
    });
  });
  const summary = {
    suite: "M01 browser foundation", status: "PASS", checks: results.length,
    node: process.version, platform: process.platform, architecture: process.arch,
    screenshotHashes,
  };
  console.log(JSON.stringify(summary));
  const transcript = [...results, summary].map(row => JSON.stringify(row)).join("\n");
  await writeFile(path.join(evidenceDir, "browser-run.jsonl"), transcript + "\n");
} finally {
  await rm(scratch, { recursive: true, force: true, maxRetries: 4 });
}
