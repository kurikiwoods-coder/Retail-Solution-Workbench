English | [简体中文](INSTALLATION.zh-CN.md)

# Installation and recovery

## Windows

Use a writable source directory with Windows 11 x64 and PowerShell 7.5 or later with SHA3-256 support. Run the following from the source root in PowerShell:

~~~powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
~~~

The setup stores its tools under `.runtime/`. It verifies the archive digests in `scripts/windows-runtime.lock.json`. It installs Python wheel versions and SHA-256 hashes from `requirements-windows.lock`, then runs the frozen frontend install and Vite build. Use `./scripts/setup-windows.ps1 -RuntimeOnly` to provision the verified runtimes before setting up dependencies separately.

Open `http://127.0.0.1:8765/` in a browser. Startup applies numbered migrations and creates `workbench.sqlite3` in the selected data directory. With no explicit data directory, the Windows default is `%LOCALAPPDATA%\RetailSolutionWorkbench`.

## Environment

`.env.example` documents process variables. Set them explicitly in the shell if needed.

| Variable | Effect |
| --- | --- |
| `RETAIL_WORKBENCH_DATA_DIR` | Database directory when the CLI has no explicit data directory. |
| `RETAIL_WORKBENCH_JSON_BODY_LIMIT_BYTES` | Positive byte limit for ordinary writes. Default 8,388,608. Document uploads have their own 2 MiB limit. |
| `RETAIL_WORKBENCH_PROVIDER` | Leave empty for manual workflows and local search. `fixture` is the synthetic test mode. `ollama` uses a separately configured local provider. |
| `RETAIL_WORKBENCH_PROVIDER_MODEL` | Required model name for the optional local Ollama mode. |

## Backup and restore

~~~powershell
$python = './.runtime/python/python.exe'
& $python -B -m apps.api check --data-dir ./workbench-data
& $python -B -m apps.api backup --data-dir ./workbench-data --destination ./backups/demo.sqlite3
& $python -B -m apps.api restore --source ./backups/demo.sqlite3 --data-dir ./restored-demo
& $python -B -m apps.api check --data-dir ./restored-demo
~~~

Keep the SQLite backup and its generated `.sha256` sidecar together. Choose new backup filenames and a fresh restore data directory. The restore verifies the digest before publication, migrates the restored copy and reports integrity and foreign-key results. Start the application against the restored directory to inspect it.

The currently verified public installation scope is Windows 11 x64. Use a short, writable checkout path, as used for the clean installation. Earlier deep-target recovery verification used the recovery tool on Windows with the OS long-path policy disabled. Enabled-policy restoration has no test result. Ubuntu/WSL was used for engineering regression and is outside this candidate's installation support scope.

## Troubleshooting

- Use `pwsh` if the default Windows PowerShell cannot verify SHA3-256. Resolve setup errors before starting the app.
- If port 8765 is in use, choose another free local port and open its matching loopback URL.
- If the app UI is unavailable but `/api/v1/health` is reachable, verify `apps/web/dist` exists and rerun setup to rebuild it.
- For a failed restore, check that the source and sidecar match and use a data directory that does not exist.
