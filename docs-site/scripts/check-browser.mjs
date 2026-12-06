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
  const diagrams = page.locator('.themed-diagram');
  for (const diagram of await diagrams.all()) {
    const visible = diagram.locator('img:visible');
    assert.equal(await visible.count(), 1, key + ' has incorrect diagram visibility');
    const expectedDark = expectedTheme === 'dark';
    assert.equal((await visible.getAttribute('src')).endsWith('-dark.svg'), expectedDark, key);
    await visible.scrollIntoViewIfNeeded();
    assert.ok(await visible.evaluate(async (image) => {
      await image.decode();
      return image.naturalWidth > 0 && image.getBoundingClientRect().width > 0;
    }), key + ' has an unreadable diagram asset');
  }
  if (await diagrams.count()) await page.evaluate(() => window.scrollTo(0, 0));
  if (path === '/' || path === '/en/') {
    const gallery = page.locator('.showcase-gallery a');
    assert.equal(await gallery.count(), 2, key + ' screenshot links');
    for (const link of await gallery.all()) {
      const picture = link.locator('img');
      await picture.scrollIntoViewIfNeeded();
      assert.equal(await link.getAttribute('href'), await picture.getAttribute('src'));
      assert.ok(await picture.evaluate(async (picture) => {
        await picture.decode();
        return picture.naturalWidth > 0 && picture.naturalHeight > 0;
      }), key + ' has an unreadable product screenshot');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  const analysis = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const issues = analysis.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) }));
  if (issues.length) failures.push(key + ' ' + JSON.stringify(issues));
  if (capture && ['/', '/architecture/system/', '/reference/database/'].includes(path.replace(/^\/en\//, '/'))) {
    await page.screenshot({ path: join(capture, key.replaceAll('/', '_') + '.png'), fullPage: path === '/', animations: 'disabled' });
  }
  results.push({ key, violations: issues.length });
}

try {
  if (capture) await mkdir(capture, { recursive: true });
  const plan = JSON.parse(await readFile(join(root, 'doc-plan.json'), 'utf8'));
  const bilingual = (paths) => paths.flatMap((path) => [path, '/en' + path]);
  browser = await launchBrowser();
  for (const configuration of [
    { name: 'desktop-light', width: 1440, height: 1000, colorScheme: 'light', paths: plan.pages.map(({ id }) => pathFor(id)) },
    { name: 'desktop-dark', width: 1440, height: 1000, colorScheme: 'dark', paths: bilingual(['/', '/start/downloads/', '/architecture/system/', '/reference/database/']) },
    { name: 'mobile-light', width: 390, height: 844, colorScheme: 'light', paths: bilingual(['/', '/start/downloads/', '/start/installation/', '/reference/database/', '/architecture/system/', '/tutorial/requirements/', '/tutorial/financial-evaluation/', '/tutorial/backup-recovery/']) },
    { name: 'mobile-dark', width: 390, height: 844, colorScheme: 'dark', paths: bilingual(['/', '/start/downloads/', '/tutorial/first-workflow/', '/architecture/system/', '/reference/database/']) },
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
        for (const prefix of ['', '/en']) {
          const start = prefix + '/start/';
          const downloads = start + 'downloads/';
          const versions = prefix + '/project/versions/';
          await open(page, prefix + '/');
          await page.locator('.hero a').filter({ hasText: prefix ? 'Choose a Windows edition' : '选择 Windows 版本' }).click();
          await page.waitForURL(site + downloads);
          const packageGuide = page.locator('.sl-markdown-content');
          const archiveTable = packageGuide.locator('table');
          for (const archive of ['RetailForge-Studio-Original-Windows-x64-07297ba.zip', 'RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip']) {
            await archiveTable.getByText(archive, { exact: true }).waitFor();
            await packageGuide.locator(`a[href$="/retailforge-public-preview-2026-12-06/${archive}"]`).waitFor();
          }
          await packageGuide.locator('a[href$="/project/versions/"]').first().click();
          await page.waitForURL(site + versions);
          await page.locator('.sl-markdown-content a[href$="/start/downloads/"]').click();
          await page.waitForURL(site + downloads);
          await packageGuide.locator('a[href$="/installation/"]').click();
          await page.waitForURL(site + start + 'installation/');
          results.push({ key: name + prefix + '/download-journey', status: 'PASS' });
        }
        for (const [home, query, target] of [
          ['/', '数据库', '/reference/database/'],
          ['/', '成熟度评估', '/tutorial/maturity-assessment/'],
          ['/en/', 'SQLite', '/en/reference/database/'],
        ]) {
          await open(page, home);
          await page.locator('site-search button[data-open-modal]:visible').first().click();
          await page.locator('#starlight__search input').first().fill(query);
          const result = page.locator('.pagefind-ui__result-link[href="' + base + target + '"]').first();
          await result.waitFor({ state: 'visible', timeout: 10000 });
          await result.click();
          await page.waitForURL(site + target);
          results.push({ key: name + home + 'search', query, target, status: 'PASS' });
        }
        if (name === 'desktop-light') {
          const language = page.locator('starlight-lang-select select:visible').first();
          await language.selectOption({ label: '简体中文' });
          await page.waitForURL(site + '/reference/database/');
          await page.locator('starlight-lang-select select:visible').first().selectOption({ label: 'English' });
          await page.waitForURL(site + '/en/reference/database/');
          results.push({ key: name + '/language-switch', status: 'PASS' });
        }
        if (name === 'mobile-light') {
          await open(page, '/');
          const hero = page.locator('.hero');
          const titleBox = await hero.locator('h1').boundingBox();
          const imageBox = await hero.locator('img').boundingBox();
          assert.ok(titleBox && imageBox && titleBox.y < imageBox.y);
          await hero.locator('.mobile-locale-link').click();
          await page.waitForURL(site + '/en/');
          await hero.locator('.mobile-locale-link').click();
          await page.waitForURL(site + '/');
          for (const prefix of ['', '/en']) {
            await open(page, prefix + '/start/installation/');
            await page.locator('button[popovertarget="starlight__sidebar"]:visible').click();
            const link = page.locator('#starlight__sidebar a[href="' + base + prefix + '/tutorial/first-workflow/"]:visible').first();
            await link.click();
            await page.waitForURL(site + prefix + '/tutorial/first-workflow/');
          }
          results.push({ key: name + '/homepage-and-sidebar-navigation', status: 'PASS' });
        }
        await open(page, '/');
        const toggle = page.locator('starlight-theme-select select');
        if (await toggle.isVisible()) {
          await toggle.selectOption('dark');
          assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
          await page.reload({ waitUntil: 'networkidle' });
          assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
        }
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
