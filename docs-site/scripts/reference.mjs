import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const windowsPython = fileURLToPath(new URL('../../.runtime/python/python.exe', import.meta.url));
const python = process.env.DOCS_PYTHON ?? (existsSync(windowsPython) ? windowsPython : 'python');
const script = fileURLToPath(new URL('./generate-references.py', import.meta.url));
const result = spawnSync(python, ['-B', script, ...process.argv.slice(2)], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
