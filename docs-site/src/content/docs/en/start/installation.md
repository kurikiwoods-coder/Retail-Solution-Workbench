---
title: Install on Windows
description: Install the pinned Workbench runtime, configure a local data directory and open the application.
---

The application preview supports Windows 11 x64 and runs for one user on the local workstation. Use PowerShell 7.5 or later with SHA3-256 support and a short, writable source directory. Use trusted local inputs and keep the database private.

## Install and launch

1. Open the source root in **PowerShell 7** (`pwsh`).
2. Run setup. It verifies downloads against the Windows runtime lock, installs hash-locked Python packages, installs the frontend from its frozen pnpm lockfile, and builds the Vite application. The first run needs access to the official package sources unless the verified downloads and packages are already available locally.
3. Start the Workbench, using a dedicated data directory for this first run.

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
```

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) in Microsoft Edge. Keep the PowerShell window open while using the Workbench. First startup applies the numbered SQLite migrations and creates `workbench.sqlite3`.

| Application tool | Pinned version |
| --- | --- |
| CPython | 3.14.10 |
| SQLite | 3.54.1 |
| Node.js | 24.23.0 |
| pip | 26.3 |
| pnpm | 12.23.0 |

Setup provisions the application tools in `.runtime/`. Use `./scripts/setup-windows.ps1 -RuntimeOnly` to provision the verified tools as a separate step. The application runtime security disclosures apply to these pins.

## Choose a data directory

An explicit `-DataDir` takes precedence over the process environment. With neither `-DataDir` nor `RETAIL_WORKBENCH_DATA_DIR`, Windows uses `%LOCALAPPDATA%\RetailSolutionWorkbench`. Leave the provider unset for the local tutorial. For the available environment variables, see the [operations reference](../../reference/operations/).

## Check your first launch

The Workbench initially uses Simplified Chinese. Use the language selector in the toolbar to switch to English. The browser remembers the selection for later visits to the same address.

The browser should open **Overview**. If port 8765 is occupied, restart with a free `-Port` and open its matching URL. If the [health endpoint](http://127.0.0.1:8765/api/v1/health) reports `{"status":"ok"}` while the UI is unavailable, check for `apps/web/dist` and rerun setup to build it. If SHA3-256 verification fails in Windows PowerShell, run setup in a supported version of `pwsh`.

Continue with [your first retail engagement](../../tutorial/first-workflow/).

Source and verification: [application runtime lock](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/scripts/windows-runtime.lock.json) · [startup script](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/scripts/start-windows.ps1) · [canonical installation guide](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/docs/INSTALLATION.md) · [security and runtime notices](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SECURITY.md).
