import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import { load } from 'cheerio';

const site = fileURLToPath(new URL('..', import.meta.url));
const repository = resolve(site, '..');
const dist = join(site, 'dist');
const project = 'Retail-Solution-Workbench';
const owner = 'kurikiwoods-coder';
const base = '/' + project;
const origin = 'https://' + owner + '.github.io';
const repoUrl = 'https://github.com/' + owner + '/' + project;
const external = new Set();
const failures = [];
const pages = new Map();
const externalMode = process.argv.includes('--external');

async function isFile(path) {
  return (await stat(path).catch(() => null))?.isFile() ?? false;
}

function localFile(root, path) {
  const decoded = decodeURIComponent(path);
  const target = resolve(root, '.' + (decoded.startsWith('/') ? decoded : '/' + decoded));
  if (target !== root && !target.startsWith(root + sep)) throw new Error('Out-of-scope link: ' + path);
  return target;
}

function routeFor(id) {
  if (id === 'index') return '/';
  if (id.endsWith('/index')) return '/' + id.slice(0, -5);
  return '/' + id + '/';
}

for (const file of await readdir(dist, { recursive: true })) {
  if (!file.endsWith('index.html')) continue;
  const slug = '/' + file.replaceAll('\\', '/').slice(0, -10);
  pages.set(slug, load(await readFile(join(dist, file), 'utf8')));
}
const plan = JSON.parse(await readFile(join(site, 'doc-plan.json'), 'utf8'));
const planned = new Set(plan.pages.map(({ id }) => routeFor(id)));
const fallback = [...planned]
  .filter((path) => path !== '/' && !path.startsWith('/zh/') && !planned.has('/zh' + path))
  .map((path) => '/zh' + path);
const expected = new Set([...planned, ...fallback]);
if (pages.size !== expected.size || [...expected].some((path) => !pages.has(path))) {
  failures.push('Built routes differ from the DocPlan with Starlight locale fallback: ' + [...pages.keys()].sort().join(', '));
}

async function checkLink(href, current, markdownFile = '') {
  if (!href || /^(?:mailto:|data:)/i.test(href)) return;
  if (/^(?:javascript:|file:)/i.test(href)) {
    failures.push('Unexpected URI in ' + current + ': ' + href);
    return;
  }
  if (markdownFile && !/^https?:/i.test(href)) {
    if (href.startsWith('#')) return;
    const path = decodeURIComponent(href.split(/[#?]/, 1)[0]);
    const target = resolve(markdownFile, path);
    if (!target.startsWith(repository + sep) || !await isFile(target)) failures.push('Missing README link: ' + href);
    return;
  }
  const url = new URL(href, origin + base + current);
  const isRepository = url.origin + url.pathname === repoUrl || url.href.startsWith(repoUrl + '/');
  if (isRepository) {
    const objectPath = url.href.slice(repoUrl.length).match(/^\/(?:blob|tree)\/main\/([^#?]+)/)?.[1];
    if (objectPath && !await stat(localFile(repository, objectPath)).catch(() => null)) {
      failures.push('Missing repository link: ' + href);
    }
    return;
  }
  if (url.origin !== origin) {
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) {
      url.hash = '';
      external.add(url.href);
    }
    return;
  }
  if (url.pathname !== base && !url.pathname.startsWith(base + '/')) {
    failures.push('Link escapes deployment base in ' + current + ': ' + href);
    return;
  }
  const path = url.pathname.slice(base.length) || '/';
  const route = path.endsWith('/') ? path : path + '/';
  const page = pages.get(route);
  if (page) {
    const fragment = decodeURIComponent(url.hash.slice(1));
    if (fragment && !page('[id]').toArray().some((element) => page(element).attr('id') === fragment)) {
      failures.push('Missing fragment in ' + current + ': ' + href);
    }
    return;
  }
  if (!await isFile(localFile(dist, path))) failures.push('Missing built link from ' + current + ': ' + href);
}

for (const [route, $] of pages) {
  if ($('h1').length !== 1 || !$('html').attr('lang') || !$('title').text().trim()) {
    failures.push('Missing or ambiguous structural page metadata: ' + route);
  }
  for (const element of $('a[href], img[src], link[rel="stylesheet"][href], script[src]').toArray()) {
    const tag = $(element);
    if (tag.is('img') && !tag.attr('alt')?.trim()) failures.push('Missing image alt text: ' + route + ' ' + tag.attr('src'));
    await checkLink(tag.attr('href') ?? tag.attr('src'), route);
  }
}

for (const file of ['README.md', 'docs-site/README.md']) {
  const markdown = await readFile(join(repository, file), 'utf8');
  const source = resolve(repository, file, '..');
  for (const match of markdown.matchAll(/\]\(([^)]+)\)/g)) await checkLink(match[1], '/', source);
}

const specification = JSON.parse(await readFile(join(dist, 'reference-files/openapi.json'), 'utf8'));
await SwaggerParser.validate(specification, { resolve: { external: false } });
if (!await isFile(join(dist, 'pagefind/pagefind.js'))) failures.push('Pagefind asset is missing from the static build.');

if (failures.length) throw new Error(failures.join('\n'));
console.log('Checked ' + planned.size + ' authored routes, ' + fallback.length + ' language fallbacks, internal paths and fragments, image alt text, README targets and OpenAPI validity.');

if (externalMode) {
  let failed = 0;
  const links = [...external].sort();
  for (let index = 0; index < links.length; index += 4) {
    await Promise.all(links.slice(index, index + 4).map(async (url) => {
      try {
        const response = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(7000) });
        await response.body?.cancel();
        if (!response.ok) failed++;
        console.log(response.status + '\t' + url);
      } catch (error) {
        failed++;
        console.log('UNREACHABLE\t' + url + '\t' + error.message);
      }
    }));
  }
  console.log('External links: ' + links.length + ' checked, ' + failed + ' unresolved. Planned project URLs were checked locally.');
  if (failed) process.exitCode = 2;
}
