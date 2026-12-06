---
title: Back up and restore data
description: Create a checked SQLite snapshot and restore it to a fresh data directory.
---

Run the following commands from the application source root after [Windows installation](../../start/installation/). Choose a private backup location and a fresh restore data directory. Use the [backup and recovery tutorial](../../tutorial/backup-recovery/) for a practice run with a synthetic document.

Add `--locale en-US` to a database command for English operation errors. With the option omitted, those errors use Simplified Chinese. Successful commands keep the same JSON keys in both languages.

## Create and check a backup

```powershell
$python = './.runtime/python/python.exe'
& $python -B -m apps.api check --data-dir ./workbench-data
& $python -B -m apps.api backup --data-dir ./workbench-data --destination ./backups/pilot.sqlite3
```

Keep `pilot.sqlite3` and `pilot.sqlite3.sha256` together. The backup command uses SQLite's backup API, inspects the snapshot and calculates its digest. It publishes the sidecar before the database and refuses to overwrite either file. If an interruption leaves only the sidecar, choose a new filename on the next backup. The digest checks file integrity and does not establish who created the backup. Store both files with the same privacy controls as the original data. The snapshot contains uploaded knowledge attachments and stored artifact bytes in SQLite. Keep any source files or downloads stored elsewhere separately.

## Restore and inspect the copy

```powershell
& $python -B -m apps.api restore --source ./backups/pilot.sqlite3 --data-dir ./restored-pilot
& $python -B -m apps.api check --data-dir ./restored-pilot
./scripts/start-windows.ps1 -DataDir ./restored-pilot -Port 8766
```

The restore reads a bounded sidecar, copies the database into staging, verifies the SHA-256, checks and migrates the staged database, then publishes it. The command requires a data directory that does not exist. Open [http://127.0.0.1:8766/](http://127.0.0.1:8766/) and check the expected projects and records. If you uploaded a knowledge attachment, repeat a known search and confirm the expected document and revision. On failure, read the CLI error and verify that the selected backup and sidecar match before trying again.

Source and verification: [backup and restore implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py) · [database checks](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [checksum regression](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_backup_sidecar.py) · [solution fixture and recovery](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_m08_solutions.py).
