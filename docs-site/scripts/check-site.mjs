import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import { load } from 'cheerio';
import { parse } from 'yaml';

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
const redirects = new Map();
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
  const $ = load(await readFile(join(dist, file), 'utf8'));
  const redirect = $('meta[http-equiv="refresh"]').attr('content')?.match(/url=(.*)$/i)?.[1];
  if (redirect) redirects.set(slug, redirect);
  else pages.set(slug, $);
}
const plan = JSON.parse(await readFile(join(site, 'doc-plan.json'), 'utf8'));
const planned = new Set(plan.pages.map(({ id }) => routeFor(id)));
const sectionLevels = ($) => $('.sl-markdown-content :is(h2, h3, h4, h5, h6)').toArray().map((node) => node.tagName);
for (const route of [...planned].filter((route) => !route.startsWith('/en/'))) {
  const english = '/en' + route;
  const chinesePage = pages.get(route);
  const englishPage = pages.get(english);
  if (!chinesePage || !englishPage) {
    failures.push('Missing authored locale pair: ' + route);
    continue;
  }
  if (sectionLevels(chinesePage).join(',') !== sectionLevels(englishPage).join(',')) {
    failures.push('Section structure differs between locales: ' + route);
  }
  const code = ($) => $('.sl-markdown-content pre').toArray().map((node) => $(node).text().trim());
  const chineseCode = code(chinesePage);
  const englishCode = code(englishPage);
  if (chineseCode.length !== englishCode.length) failures.push('Code block coverage differs: ' + route);
}
for (const route of [...planned].filter((route) => route.startsWith('/en/'))) {
  if (!planned.has(route.slice(3))) failures.push('Missing Chinese locale pair: ' + route);
}
if (pages.size !== planned.size || [...planned].some((path) => !pages.has(path))) {
  failures.push('Built routes differ from the authored DocPlan: ' + [...pages.keys()].sort().join(', '));
}
for (const [route, target] of redirects) {
  if (!route.startsWith('/zh/') || target !== base + (route.slice(3) || '/') || !pages.has(route.slice(3) || '/')) {
    failures.push('Unexpected legacy redirect: ' + route + ' → ' + target);
  }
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
    if (!target.startsWith(repository + sep) || !await stat(target).catch(() => null)) {
      failures.push('Missing Markdown link from ' + markdownFile + ': ' + href);
    }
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
  if (redirects.has(route)) return;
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

const referencedDiagrams = new Set();
const errorPage = load(await readFile(join(dist, '404.html'), 'utf8'));
const chineseRecovery = errorPage('.sl-markdown-content p:not([lang])');
const englishRecovery = errorPage('.sl-markdown-content p[lang="en"]');
if (errorPage('html').attr('lang') !== 'zh-CN' ||
    !errorPage('h1').text().includes('找不到页面') ||
    !chineseRecovery.text().includes('页面可能已移动') ||
    !englishRecovery.text().includes('Page not found') ||
    errorPage('[data-pagefind-body]').length) {
  failures.push('Missing bilingual or search metadata on the utility 404 page.');
}
for (const [recovery, prefix] of [[chineseRecovery, '/'], [englishRecovery, '/en/']]) {
  for (const path of [prefix, prefix + 'tutorial/first-workflow/']) {
    const href = base + path;
    if (!recovery.find('a[href="' + href + '"]').length) failures.push('Missing utility 404 recovery link: ' + href);
    await checkLink(href, '/404.html');
  }
}
for (const [route, $] of pages) {
  const lang = route.startsWith('/en/') ? 'en' : 'zh-CN';
  if ($('h1').length !== 1 || $('html').attr('lang') !== lang || !$('title').text().trim() ||
      $('body').text().includes('\uFFFD')) {
    failures.push('Missing or ambiguous structural page metadata: ' + route);
  }
  for (const element of $('a[href], img[src], link[rel="stylesheet"][href], script[src]').toArray()) {
    const tag = $(element);
    if (tag.is('img') && !tag.attr('alt')?.trim()) failures.push('Missing image alt text: ' + route + ' ' + tag.attr('src'));
    const link = tag.attr('href') ?? tag.attr('src');
    if (tag.is('img') && link.startsWith(base + '/diagrams/')) referencedDiagrams.add(link.slice(base.length));
    await checkLink(link, route);
  }
}

for (const file of await readdir(join(site, 'diagrams'), { recursive: true })) {
  if (!file.endsWith('.mmd')) continue;
  const path = '/diagrams/' + file.replaceAll('\\', '/').slice(0, -4);
  for (const variant of [path + '.svg', path + '-dark.svg']) {
    if (!referencedDiagrams.has(variant)) failures.push('Unreferenced diagram: ' + variant);
  }
}

const readmes = ['README.md', 'README.zh-CN.md', 'docs-site/README.md', 'docs-site/README.zh-CN.md'];
const readmeHeadings = [];
for (const file of readmes) {
  const markdown = await readFile(join(repository, file), 'utf8');
  readmeHeadings.push([...markdown.matchAll(/^##\s+/gm)].length);
  const source = resolve(repository, file, '..');
  for (const match of markdown.matchAll(/\]\(([^)]+)\)/g)) await checkLink(match[1], '/', source);
}
if (readmeHeadings[0] !== readmeHeadings[1] || readmeHeadings[2] !== readmeHeadings[3]) {
  failures.push('README section coverage differs between locales.');
}
for (const stem of ['bug_report', 'feature_request']) {
  const directory = join(repository, '.github', 'ISSUE_TEMPLATE');
  const contents = await Promise.all([stem + '.yml', stem + '.zh-CN.yml'].map((file) =>
    readFile(join(directory, file), 'utf8').then(parse)));
  const shape = (form) => form.body.map(({ type, id, validations }) => [type, id, validations?.required ?? false]);
  if (JSON.stringify(shape(contents[0])) !== JSON.stringify(shape(contents[1]))) {
    failures.push('Issue form fields differ between locales: ' + stem);
  }
}
const repositoryPairs = [
  'CONTRIBUTING', 'DEVELOPMENT', 'SECURITY', 'SUPPORT', 'CODE_OF_CONDUCT', 'CHANGELOG', 'ROADMAP',
  'LICENSE-COMPATIBILITY-REPORT', 'OPEN-SOURCE-ATTRIBUTION', 'THIRD-PARTY-NOTICES',
  'THIRD-PARTY-PROVENANCE-EXCEPTIONS',
  'docs/ARCHITECTURE', 'docs/INSTALLATION', 'docs/REPRODUCIBILITY', 'docs/SCREENSHOT-INVENTORY',
  'docs/USER-GUIDE', 'docs/security/public-preview-limitations',
  'docs-site/upstream-skills-provenance', 'tests/browser/README',
  '.agents/skills/oss-project-docs/references/maintenance-and-release',
  '.agents/skills/oss-project-docs/references/planning-and-verification',
];
for (const stem of repositoryPairs) {
  const siblings = [stem + '.md', stem + '.zh-CN.md'];
  const contents = await Promise.all(siblings.map((file) => readFile(join(repository, file), 'utf8')));
  const outline = (text) => [...text.matchAll(/^(#{2,6})\s+/gm)].map((match) => match[1]).join(' ');
  if (outline(contents[0]) !== outline(contents[1])) failures.push('Bilingual document outline differs: ' + stem);
  for (const [index, markdown] of contents.entries()) {
    const source = resolve(repository, siblings[index], '..');
    const counterpart = siblings[1 - index].split('/').at(-1);
    if (!markdown.includes('](' + counterpart + ')')) failures.push('Missing language link: ' + siblings[index]);
    for (const match of markdown.matchAll(/\]\(([^)]+)\)/g)) await checkLink(match[1], '/', source);
  }
}

const specification = JSON.parse(await readFile(join(dist, 'reference-files/openapi.json'), 'utf8'));
await SwaggerParser.validate(specification, { resolve: { external: false } });
if (!await isFile(join(dist, 'pagefind/pagefind.js'))) failures.push('Pagefind asset is missing from the static build.');

if (failures.length) throw new Error(failures.join('\n'));
console.log('Checked ' + planned.size + ' authored routes, ' + redirects.size + ' legacy redirects, ' +
  '1 bilingual utility 404, ' + repositoryPairs.length +
  ' repository document pairs, internal links, images, diagram references, README targets and OpenAPI validity.');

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
