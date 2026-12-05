import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";

export function control(view, role, name) {
  return view.getByRole(role, { name, exact: true });
}

export async function submit(page, dialog, label, route, { status = 201, method = "POST" } = {}) {
  const pending = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/v1" + route && response.request().method() === method,
  );
  await control(dialog, "button", label).click();
  const response = await pending;
  const body = await response.json();
  assert.equal(response.status(), status, JSON.stringify(body));
  await dialog.waitFor({ state: "hidden" });
  return body;
}

export function transcript(suite, directory, filename = "browser-run.jsonl") {
  const rows = [];
  return {
    pass(check, detail) {
      const row = { check, result: "PASS", ...detail };
      rows.push(row);
      console.log(JSON.stringify(row));
    },
    async save(details) {
      const summary = {
        suite, status: "PASS", checks: rows.length,
        node: process.version, platform: process.platform, architecture: process.arch, ...details,
      };
      console.log(JSON.stringify(summary));
      await mkdir(directory, { recursive: true });
      const jsonl = [...rows, summary].map(row => JSON.stringify(row)).join("\n") + "\n";
      await writeFile(path.join(directory, filename), jsonl);
    },
  };
}

export function screenshots(python, directory) {
  const hashes = {};
  return {
    hashes,
    async capture(page, filename) {
      await mkdir(directory, { recursive: true });
      const image = await page.screenshot({ animations: "disabled" });
      const destination = path.join(directory, filename);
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
        input: image.toString("base64"), encoding: "utf8", windowsHide: true,
      });
      assert.equal(saved.status, 0, saved.error?.message ?? saved.stderr);
      const expected = createHash("sha256").update(image).digest("hex");
      assert.equal(saved.stdout.trim(), expected, "Screenshot bytes changed while saving " + filename);
      hashes[filename] = expected;
    },
  };
}

export async function withBrowser(edge, origin, env, operation, { storedLocale = "en-US" } = {}) {
  const browser = await chromium.launch({
    executablePath: path.resolve(edge), headless: true, args: ["--disable-background-networking"], env,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 }, locale: "en-US", serviceWorkers: "block",
    });
    if (storedLocale) {
      await context.addInitScript(locale => {
        if (!localStorage.getItem("retail-workbench.locale")) localStorage.setItem("retail-workbench.locale", locale);
      }, storedLocale);
    }
    const offOrigin = [];
    const webSockets = [];
    const pageErrors = [];
    const httpErrors = [];
    const frontendAssets = new Set();
    await context.route("**/*", async route => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin === origin) {
        if (requestUrl.pathname.startsWith("/assets/")) frontendAssets.add(requestUrl.pathname);
        await route.continue();
      } else {
        offOrigin.push(requestUrl.origin);
        await route.abort();
      }
    });
    await context.routeWebSocket("**/*", socket => {
      webSockets.push(socket.url());
      return socket.close({ code: 1008, reason: "Unused by packaged app" });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    page.on("pageerror", error => pageErrors.push(error.message));
    page.on("response", response => {
      if (response.status() >= 400) httpErrors.push([new URL(response.url()).pathname, response.status()]);
    });
    await operation(page);
    assert.deepEqual({ offOrigin, webSockets, pageErrors, httpErrors }, {
      offOrigin: [], webSockets: [], pageErrors: [], httpErrors: [],
    });
    const assets = [...frontendAssets].sort();
    assert(assets.some(asset => asset.endsWith(".js")), "The packaged JavaScript must load");
    assert(assets.some(asset => asset.endsWith(".css")), "The packaged CSS must load");
    return {
      edgeVersion: browser.version(), frontendAssets: assets, offOriginPageRequests: offOrigin.length,
      webSocketAttempts: webSockets.length, pageErrors: pageErrors.length, httpErrors: httpErrors.length,
    };
  } finally {
    await browser.close();
  }
}
