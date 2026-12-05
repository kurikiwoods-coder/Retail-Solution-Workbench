import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { launchBrowser } from './browser.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const base = '/Retail-Solution-Workbench';
const capture = process.env.DOCS_EVIDENCE_DIR;
const mime = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
}));
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const name = path.endsWith('/') ? path + 'index.html' : path;
  const file = resolve(dist, '.' + name.slice(base.length));
  if (!path.startsWith(base + '/') || !file.startsWith(dist + sep) || !(await stat(file).catch(() => null))?.isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': mime.get(extname(file)) ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
});
await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
const origin = 'http://127.0.0.1:' + server.address().port;
const site = origin + base;
const results = [];
const failures = [];
let browser;

function pathFor(id) {
  return id === 'index' ? '/' : '/' + id.replace(/\/index$/, '') + '/';
}

async function open(page, path) {
  const response = await page.goto(site + path, { waitUntil: 'networkidle' });
  assert.equal(response.status(), 200, path);
  await page.locator('h1').waitFor({ state: 'visible' });
  await page.evaluate(async () => document.fonts.ready);
}

async function inspect(page, path, key, expectedTheme) {
  await open(page, path);
  assert.equal(await page.locator('html').getAttribute('data-theme'), expectedTheme, key);
  const geometry = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(geometry.content <= geometry.width + 2, key + ' horizontal overflow ' + JSON.stringify(geometry));
  const analysis = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const issues = analysis.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
  if (issues.length) failures.push(key + ' ' + JSON.stringify(issues));
  if (capture && ['/', '/zh/', '/architecture/system/', '/reference/database/'].includes(path)) {
    await page.screenshot({ path: join(capture, key.replaceAll('/', '_') + '.png'), fullPage: path === '/', animations: 'disabled' });
  }
  results.push({ key, violations: issues.length });
}

try {
  if (capture) await mkdir(capture, { recursive: true });
  const plan = JSON.parse(await readFile(join(root, 'doc-plan.json'), 'utf8'));
  browser = await launchBrowser();
  for (const configuration of [
    { name: 'desktop-light', width: 1440, height: 1000, colorScheme: 'light', paths: plan.pages.map(({ id }) => pathFor(id)) },
    { name: 'desktop-dark', width: 1440, height: 1000, colorScheme: 'dark', paths: ['/', '/architecture/system/', '/reference/database/'] },
    { name: 'mobile-light', width: 390, height: 844, colorScheme: 'light', paths: ['/', '/zh/', '/start/installation/', '/reference/database/'] },
    { name: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark', paths: ['/', '/zh/tutorial/first-workflow/'] },
  ]) {
    const { name, width, height, colorScheme, paths } = configuration;
    const context = await browser.newContext({ viewport: { width, height }, colorScheme, serviceWorkers: 'block' });
    await context.route('**/*', (route) => {
      return route.request().url().startsWith(origin + '/') ? route.continue() : route.abort();
    });
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => failures.push(name + ': ' + error.message));
      page.on('response', (response) => {
        if (response.status() >= 400 && response.url().startsWith(site)) {
          failures.push(name + ' returned HTTP ' + response.status() + ': ' + new URL(response.url()).pathname);
        }
      });
      for (const path of paths) await inspect(page, path, name + path, colorScheme);
      if (name === 'desktop-light' || name === 'mobile-light') {
        await open(page, '/');
        await page.getByRole('button', { name: 'Search', exact: true }).click();
        const search = page.locator('#starlight__search input').first();
        await search.fill('SQLite');
        const result = page.locator('.pagefind-ui__result-link[href*="/reference/database/"]').first();
        await result.waitFor({ state: 'visible', timeout: 10000 });
        await result.click();
        await page.waitForURL('**/reference/database/**');
        await open(page, '/');
        const toggle = page.locator('starlight-theme-select select');
        if (await toggle.isVisible()) {
          await toggle.selectOption('dark');
          assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
          await page.reload({ waitUntil: 'networkidle' });
          assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
        }
        results.push({ key: name + '/search', query: 'SQLite', target: '/reference/database/', status: 'PASS' });
      }
    } finally {
      await context.close();
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
  console.log('Browser checks passed: ' + JSON.stringify(results));
} finally {
  if (capture) await writeFile(join(capture, 'browser-report.json'), JSON.stringify({ browser: browser?.version(), results, failures }, null, 2) + '\n');
  await browser?.close();
  await new Promise((done) => server.close(done));
}
