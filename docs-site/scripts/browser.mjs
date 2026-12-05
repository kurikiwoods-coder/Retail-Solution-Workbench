import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

export function launchBrowser() {
  const edgePaths = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
    .filter(Boolean)
    .map((directory) => join(directory, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
  const executablePath = process.env.DOCS_BROWSER_EXECUTABLE ??
    (process.platform === 'win32' ? edgePaths.find(existsSync) : undefined);

  return chromium.launch({ executablePath, headless: true });
}
