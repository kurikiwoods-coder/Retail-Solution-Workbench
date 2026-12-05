import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { z } from 'astro/zod';

const repository = fileURLToPath(new URL('../..', import.meta.url));
const site = join(repository, 'docs-site');
const relativePath = z.string().min(1).refine((value) =>
  !value.includes('\\') && !value.includes(':') && value.split('/').every((part) => part && part !== '..' && part !== '.'),
'Expected a file path relative to the repository.');
const pageSchema = z.strictObject({
  id: z.string().regex(/^(index|[a-z0-9-]+(?:\/[a-z0-9-]+)*)$/),
  title: z.string().min(1),
  audience: z.array(z.enum(['user', 'developer', 'contributor', 'maintainer'])).min(1),
  journey: z.string().min(1),
  purpose: z.string().min(1),
  category: z.enum(['landing', 'tutorial', 'how-to', 'reference', 'explanation', 'project']),
  sources: z.array(relativePath),
  tests: z.array(relativePath),
  diagrams: z.array(relativePath),
  artifacts: z.array(relativePath),
  dependsOn: z.array(z.string()),
  verification: z.enum(['VERIFIED', 'NOT_APPLICABLE', 'NOT_VERIFIED']),
  publication: z.enum(['PUBLIC_PREVIEW', 'DRAFT']),
  limitation: z.string().optional(),
});
const planSchema = z.strictObject({ schemaVersion: z.literal(1), pages: z.array(pageSchema).min(1) });

async function json(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

function slugFor(file) {
  return file.replaceAll('\\', '/').replace(/\.mdx?$/, '');
}

const manifestPath = join(site, 'freshness-manifest.json');
const [option, ...reviewedIds] = process.argv.slice(2);
const refresh = option === '--refresh';
if ((option && !refresh) || (refresh && !reviewedIds.length)) {
  throw new Error('Use --refresh <reviewed-page-id> [...] or --refresh --all after a full review.');
}
const refreshAll = refresh && reviewedIds.length === 1 && reviewedIds[0] === '--all';
const plan = planSchema.parse(await json(join(site, 'doc-plan.json')));
const ids = new Set(plan.pages.map(({ id }) => id));
if (ids.size !== plan.pages.length) throw new Error('Duplicate documentation ID in DocPlan.');
if (refresh && !refreshAll && reviewedIds.some((id) => !ids.has(id))) {
  throw new Error('Refresh includes a page ID absent from the DocPlan.');
}

const docs = join(site, 'src/content/docs');
const files = (await readdir(docs, { recursive: true })).filter((name) => /\.mdx?$/.test(name) && name !== '404.md');
const directory = new Map(files.map((name) => [slugFor(name), name]));
if (directory.size !== files.length || directory.size !== ids.size ||
    [...directory.keys()].some((id) => !ids.has(id))) {
  throw new Error('The DocPlan index does not match the source pages.');
}

const previous = await json(manifestPath).catch((error) => {
  if (refreshAll && error.code === 'ENOENT') return {};
  throw error;
});
const next = {};
let blocking = false;
for (const page of plan.pages) {
  const reviewed = refreshAll || reviewedIds.includes(page.id);
  for (const dependency of page.dependsOn) {
    if (dependency === page.id || !ids.has(dependency)) {
      throw new Error('Invalid page dependency: ' + page.id + ' → ' + dependency);
    }
  }
  const file = directory.get(page.id);
  const frontmatter = (await readFile(join(docs, file), 'utf8')).match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const metadata = frontmatter && parse(frontmatter[1]);
  if (!metadata || metadata.title !== page.title || typeof metadata.description !== 'string' || !metadata.description.trim()) {
    throw new Error('Frontmatter title/description do not match DocPlan: ' + file);
  }
  if (page.verification === 'VERIFIED' && page.sources.length === 0) {
    throw new Error('Verified page requires source evidence: ' + page.id);
  }
  if (page.verification === 'NOT_VERIFIED' && !page.limitation) {
    throw new Error('Unverified page requires a limitation: ' + page.id);
  }

  const dependencies = page.dependsOn.map((id) => 'docs-site/src/content/docs/' + directory.get(id).replaceAll('\\', '/'));
  const inputs = [...new Set([...page.sources, ...page.tests, ...page.diagrams, ...page.artifacts, ...dependencies])].sort();
  const paths = ['docs-site/src/content/docs/' + file.replaceAll('\\', '/'), ...inputs];
  const digests = {};
  for (const path of new Set(paths)) {
    const content = await readFile(join(repository, path));
    // Keep text hashes independent of checkout CRLF policy. Binary assets retain raw-byte hashes.
    const isText = /\.(?:css|example|json|lock|md|mdx|mjs|mmd|ps1|py|sql|toml|ts|tsx|txt|ya?ml)$/.test(path) || /(?:^|\/)LICENSE$/.test(path);
    const bytes = isText
      ? content.toString('utf8').replaceAll('\r\n', '\n') : content;
    digests[path] = createHash('sha256').update(bytes).digest('hex');
  }
  const previousPage = previous[page.id];
  const changed = Object.keys(digests).filter((path) => digests[path] !== previousPage?.[path]);
  const removed = Object.keys(previousPage ?? {}).filter((path) => !(path in digests));
  const pageChanged = changed.includes(paths[0]);
  const evidenceChanged = changed.some((path) => path !== paths[0]) || removed.length > 0;
  let status = 'CURRENT';
  if (!reviewed && previousPage && evidenceChanged && !pageChanged) status = 'STALE';
  else if (!reviewed && (!previousPage || pageChanged || evidenceChanged)) status = 'NEEDS_REVIEW';
  else if (page.verification !== 'VERIFIED') status = page.verification;
  blocking ||= status === 'STALE' || status === 'NEEDS_REVIEW';
  if (reviewed) next[page.id] = digests;
  else if (previousPage) next[page.id] = previousPage;
  console.log(status + '\t' + page.id);
  if (!refresh && (changed.length || removed.length)) {
    for (const path of [...changed, ...removed]) console.log('  ' + path);
  }
}

if (!refreshAll && Object.keys(previous).some((id) => !ids.has(id))) {
  console.error('NEEDS_REVIEW: remove retired page entries from the freshness manifest.');
  for (const id of Object.keys(previous).filter((key) => !ids.has(key))) next[id] = previous[id];
  blocking = true;
}
if (refresh) await writeFile(manifestPath, JSON.stringify(next, null, 2) + '\n');
if (blocking) process.exitCode = 1;
