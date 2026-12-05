import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { launchBrowser } from './browser.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = resolve(root, 'diagrams');
const destination = resolve(root, 'public/diagrams');
const filenames = (await readdir(source)).filter((name) => name.endsWith('.mmd')).sort();
if (!filenames.length) throw new Error('No diagram sources found.');

const bundle = await build({
  absWorkingDir: root,
  stdin: { contents: 'import mermaid from "mermaid"; globalThis.mermaid = mermaid;', resolveDir: root },
  platform: 'browser',
  bundle: true,
  write: false,
});

await mkdir(destination, { recursive: true });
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

    for (const file of filenames) {
      const name = basename(file, '.mmd') + suffix;
      const raw = await readFile(resolve(source, file), 'utf8');
      const title = basename(file, '.mmd').split('-').join(' ');
      const input = raw.startsWith('---') ? raw : '---\ntitle: ' + title + '\n---\n' + raw;
      try {
        const svg = await page.evaluate(async ({ name, input }) => {
          await globalThis.mermaid.parse(input);
          return (await globalThis.mermaid.render(name, input)).svg;
        }, { name, input });
        await writeFile(resolve(destination, name + '.svg'), svg + '\n', 'utf8');
        console.log('Rendered ' + file + ' (' + theme + ')');
      } catch (error) {
        throw new Error('Diagram rendering failed: ' + file + ' (' + theme + ')', { cause: error });
      }
    }
  }
} finally {
  await browser.close();
}
