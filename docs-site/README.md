# Documentation application

[简体中文](README.zh-CN.md)

The public documentation is available in [English](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/en/) and [Simplified Chinese](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/).

The Starlight site has an independent npm lockfile. The product still uses the runtime and dependency locks described in the [application installation guide](../docs/INSTALLATION.md).

## Prepare and run locally

Install Node.js 26.14.0 LTS with its bundled npm 11.21.3 from the [official release](https://nodejs.org/en/blog/release/v26.14.0). Use Microsoft Edge on Windows, or install the Playwright-pinned Chromium build for the documentation toolchain. The application’s supported end-user setup remains Windows 11 x64.

```powershell
Set-Location docs-site
npm ci --ignore-scripts --no-audit
npm run dev
```

Open the base path announced by Astro, approximately `http://localhost:4321/Retail-Solution-Workbench/`. The root shows Simplified Chinese and `/en/` shows English. For a Chrome-family binary outside the default install, set `DOCS_BROWSER_EXECUTABLE`. On Linux documentation CI, run `npx --no-install playwright-core install --with-deps chromium` before the build.

Node.js announced a High issue in the 26.x line, with vendor updates planned on or after December 9, 2026. The checked 26.14.0 Windows build includes OpenSSL 3.5.9. The site build uses trusted repository content and emits static files. See the [Node advisory](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) and [OpenSSL 3.5 advisories](https://openssl-library.org/news/vulnerabilities-3.5/).

## Verify a documentation change

```powershell
# Optional: use the application-pinned CPython environment for source regeneration.
$env:DOCS_PYTHON = (Resolve-Path ../.runtime/python/python.exe).Path
npm run check:reference
npm run verify
npm run check:external
```

The reference drift check runs against an empty disposable database. The browser check serves the static build on loopback, blocks off-origin traffic, checks both themes and locales, exercises the search and checks accessibility. Set `DOCS_EVIDENCE_DIR` to save screenshots and the browser report. External link failures are reported separately because network and public-host state can change. GitHub source links are checked against candidate files because the documentation branch can introduce files that have yet to reach the default branch.

Use `doc-plan.json` for coverage, source evidence and page relationships, and `npm run freshness` to find impacted pages. After a scoped factual review, refresh both locales for the affected page IDs, for example `npm run freshness:refresh -- reference/api en/reference/api`. Use `--all` after a full review. For API or database changes, run `npm run generate:reference` first. Diagram sources are under `diagrams/`; build renders them into the site. [Maintenance skill](../.agents/skills/oss-project-docs/SKILL.md) · [Upstream provenance](upstream-skills-provenance.md)

The GitHub Pages deployment workflow runs by manual dispatch from `main` after owner approval and Pages configuration.

[Documentation dependency notices](public/licenses/README.txt).
