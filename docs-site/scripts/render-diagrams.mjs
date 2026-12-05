import assert from 'node:assert/strict';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { launchBrowser } from './browser.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = resolve(root, 'diagrams');
const destination = resolve(root, 'public/diagrams');
async function listDiagrams(directory) {
  return (await readdir(directory)).filter((name) => name.endsWith('.mmd')).sort();
}

function diagramStructure(raw) {
  const body = raw.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '').trim();
  if (body.startsWith('erDiagram')) return body.replace(/\["[^"\n]*"\]/g, '');
  return body
    .replace(/"[^"\n]*"/g, '""')
    .replace(/\|[^|\n]+\|/g, '||')
    .replace(/^(\s*participant \w+ as) .+$/gm, '$1')
    .replace(/: .+$/gm, ':');
}

const chineseSource = resolve(source, 'zh');
const chineseDestination = resolve(destination, 'zh');
const filenames = await listDiagrams(source);
if (!filenames.length) throw new Error('No diagram sources found.');
assert.deepEqual(await listDiagrams(chineseSource), filenames, 'Chinese and English diagram inventories differ');

const pairs = await Promise.all(filenames.map(async (file) => {
  const [english, chinese] = await Promise.all([
    readFile(resolve(source, file), 'utf8'),
    readFile(resolve(chineseSource, file), 'utf8'),
  ]);
  assert.equal(diagramStructure(chinese), diagramStructure(english), file + ' differs in diagram structure between languages');
  assert.match(chinese, /^---\r?\ntitle: .*\p{Script=Han}/u, file + ' needs a Chinese title');
  return { file, english, chinese };
}));

const bundle = await build({
  absWorkingDir: root,
  stdin: { contents: 'import mermaid from "mermaid"; globalThis.mermaid = mermaid;', resolveDir: root },
  platform: 'browser',
  bundle: true,
  write: false,
});

await mkdir(chineseDestination, { recursive: true });
const browser = await launchBrowser();
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.route('**/*', (route) => route.abort());
  const page = await context.newPage();
  await page.setContent('<!doctype html><html lang="en"><meta charset="utf-8"><body></body></html>');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const { theme, suffix } of [
    { theme: 'neutral', suffix: '' },
    { theme: 'dark', suffix: '-dark' },
  ]) {
    await page.evaluate((theme) => globalThis.mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      htmlLabels: false,
      deterministicIds: true,
      theme,
    }), theme);

    for (const { file, english, chinese } of pairs) {
      const name = basename(file, '.mmd');
      for (const { locale, raw, directory } of [
        { locale: 'en', raw: english, directory: destination },
        { locale: 'zh', raw: chinese, directory: chineseDestination },
      ]) {
        const title = name.split('-').join(' ');
        const input = raw.startsWith('---') ? raw : '---\ntitle: ' + title + '\n---\n' + raw;
        const svgId = name + suffix + '-' + locale;
        try {
          const svg = await page.evaluate(async ({ svgId, input }) => {
            await globalThis.mermaid.parse(input);
            return (await globalThis.mermaid.render(svgId, input)).svg;
          }, { svgId, input });
          await writeFile(resolve(directory, name + suffix + '.svg'), svg + '\n', 'utf8');
          console.log('Rendered ' + file + ' (' + locale + ', ' + theme + ')');
        } catch (error) {
          throw new Error('Diagram rendering failed: ' + file + ' (' + locale + ', ' + theme + ')', { cause: error });
        }
      }
    }
  }
} finally {
  await browser.close();
}
