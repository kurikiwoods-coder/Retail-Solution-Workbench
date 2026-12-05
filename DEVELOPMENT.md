English | [简体中文](DEVELOPMENT.zh-CN.md)

# Development

Use a short writable checkout path on Windows 11 x64 and PowerShell 7.5 or later with SHA3-256 support. The application and documentation have separate toolchains and locks. The [Windows installation guide](docs/INSTALLATION.md) explains the application runtimes, local data directory, and recovery commands. The [documentation guide](docs-site/README.md) describes the Astro and Starlight toolchain.

## Build and check the application

Start in the repository root. Setup installs the locked runtimes and dependencies and builds the frontend.

~~~powershell
./scripts/setup-windows.ps1

$lock = Get-Content -Raw -LiteralPath ./scripts/windows-runtime.lock.json | ConvertFrom-Json
$runtime = (Resolve-Path -LiteralPath ./.runtime).Path
$python = Join-Path $runtime 'python/python.exe'
$node = Join-Path $runtime "node-v$($lock.node.version)-win-x64"
$pnpm = Join-Path $runtime "pnpm-$($lock.pnpm.version)/package/pnpm.exe"
$env:PATH = "$node;$env:PATH"

& $python -B -m unittest discover -s tests -v
& $pnpm --dir apps/web run typecheck
& $pnpm --dir apps/web run build
~~~

For a manual check, start the application with a disposable data directory and use the local browser URL:

~~~powershell
./scripts/start-windows.ps1 -DataDir ./scratch/local-preview -Port 8765
~~~

- For a workflow change, run its backend tests and the corresponding [Edge browser checks](tests/browser/README.md).
- Use synthetic Fixture A for maturity, Fit-Gap, value calculations, and report export. Use Fixture B for process revisions, proposal approval, downloads, and recovery. Give each invocation a fresh work and evidence directory.
- For a schema change, add the next numbered migration and test fresh initialization, upgrade, data preservation, foreign keys, SQLite integrity, backup, and restore. Refresh the database reference and ERD when their source evidence changes.

~~~powershell
$fixtureRoot = Join-Path './scratch' ([guid]::NewGuid().ToString('N'))
& $python -B tests/test_m08_solutions.py --work "$fixtureRoot/fixture-b" --evidence "$fixtureRoot/evidence"
~~~

The [Windows CI workflow](.github/workflows/windows-ci.yml) defines its functional backend selection, pinned typecheck and build, browser checks, and synthetic fixtures. Keep Python, TypeScript, and Markdown changes consistent with the surrounding files. Verify the contracts, UI integration, and persisted data that the change affects.

## Verify documentation

From `docs-site/`, with the locked toolchain and browser configured, run:

~~~powershell
$env:DOCS_PYTHON = (Resolve-Path ../.runtime/python/python.exe).Path
npm run check:reference
npm run verify
~~~

The reference check compares the application schema and migrations with the generated files. The documentation gate checks lint, freshness, all built internal links, diagrams, and selected desktop and mobile browser flows. Inspect visual changes in both themes. Use [the repository skill](.agents/skills/oss-project-docs/SKILL.md) and [DocPlan](docs-site/doc-plan.json) to update only affected documentation after reviewing the source evidence.

## Versioning and release approval

Keep proposed changes under **Unreleased** in the [changelog](CHANGELOG.md). Use the version declared by the relevant package or API, and coordinate any version changes with the owner. Explain compatibility or migration effects in the PR. The current 0.1.0 metadata identifies the source preview, without a stable release tag.

The owner reviews the exact commit, test evidence, changelog, runtime disclosures, and distribution scope before authorizing a release or Pages deployment. The Pages workflow is a separate manual operation. See [Public Preview limitations](docs/security/public-preview-limitations.md) for the validated scope.
