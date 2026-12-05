---
title: Develop and contribute
description: Set up the engineering environment, understand the repository and test changes with disposable data.
---

Start with the repository's [contribution process](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CONTRIBUTING.md) and [development commands](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/DEVELOPMENT.md). Read the [code of conduct](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CODE_OF_CONDUCT.md) before contributing.

## Development environment

Start with the [pinned application setup](../../start/installation/) on Windows 11 x64. Build and test from a short checkout path and use synthetic data in separate disposable directories. Keep application dependencies and documentation tools in their respective lockfiles.

| Path | Responsibility |
| --- | --- |
| `apps/web/` | React and TypeScript routes, forms, locale, accessibility and typed HTTP client. |
| `apps/api/` | FastAPI application assembly, configuration and routers, plus the local CLI. |
| `core/` | Domain validation, transactions, revisions, search, artifact rendering and backup. |
| `migrations/` | Numbered SQLite migrations. |
| `tests/` | Backend regression and loopback API/browser checks. |
| `scripts/` | Windows runtime setup, startup and local archive utilities. |
| `docs-site/` | Documentation application, content, references and quality checks. |

## Work on the backend, frontend or schema

Keep input validation and persistence changes aligned with the router contract and its affected UI forms. Use the pinned Python executable for backend work. Before running frontend commands independently from setup, put the pinned Node installation on the current PowerShell process's PATH and invoke the pinned pnpm executable.

```powershell
$python = './.runtime/python/python.exe'
& $python -B -m unittest discover -s tests -v

$lock = Get-Content -Raw -LiteralPath ./scripts/windows-runtime.lock.json | ConvertFrom-Json
$runtime = (Resolve-Path -LiteralPath ./.runtime).Path
$node = Join-Path $runtime "node-v$($lock.node.version)-win-x64"
$env:PATH = "$node;$env:PATH"
$pnpm = Join-Path $runtime "pnpm-$($lock.pnpm.version)/package/pnpm.exe"
& $pnpm --dir apps/web run typecheck
& $pnpm --dir apps/web run build
```

For a schema change, add the next numbered migration and validate fresh initialization and upgrade with disposable data. Check data preservation, integrity and foreign keys, and verify that backup and restore work with the changed schema. Update the database reference and ERD when their underlying evidence changes.

## Test the complete workflow

Install the browser test dependencies from their separate npm lockfile and use the installed Edge browser. Build the frontend before running the loopback suites. Give each runner a fresh evidence directory.

- Use Fixture A to verify discovery, maturity, Fit-Gap, financial calculations and reports.
- Run Fixture B to verify process revisions, solution proposal approval, downloads and recovery.
- Base contributing claims on the test you ran. Keep reported limitations when a test or environment is unavailable.

The Windows application CI installs pinned runtimes and dependencies, runs backend functional and browser suites, builds and typechecks the frontend, and validates both synthetic fixtures. The docs workflow runs the documentation checks independently. See the repository scripts for exact commands.

## Update evidence and documentation with a change

For public behavior, workflow, API, schema, configuration, installation or security changes, use the repository documentation skill and impact assessment. Update the affected pages, diagrams and evidence links. Regenerate affected references, run the docs checks, and review the built pages. In the proposed change include verification steps, any migration or compatibility considerations, and any claimed behavior that still needs verification.

Source and commands: [contributing guide](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CONTRIBUTING.md) · [browser test guide](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/README.md) · [Windows CI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/.github/workflows/windows-ci.yml) · [Fixture B runner](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_m08_solutions.py).
