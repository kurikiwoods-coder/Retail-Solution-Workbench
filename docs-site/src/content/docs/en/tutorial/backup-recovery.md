---
title: Practice backup and recovery
description: Back up a synthetic SQLite project with an attachment and verify that a fresh restore retains both.
---

From the installed source directory, use a fresh synthetic database and an unused port. The commands below assume `./recovery-lab-data`, `./recovery-lab-restored` and the backup filenames are available.

## Create a project with an attachment

1. In PowerShell 7, run `./scripts/start-windows.ps1 -DataDir ./recovery-lab-data -Port 8765` and open [the app](http://127.0.0.1:8765/). Create and open **Recovery drill** under **Projects**.
2. In a second PowerShell prompt at the same source root, create the trusted synthetic text file:

   ```powershell
   Set-Content -LiteralPath ./recovery-drill.txt -Value 'The stockroom uses a blue marker for open receiving discrepancies.' -Encoding utf8NoBOM
   ```

3. In the project, open **Knowledge** and choose **Upload document**. Enter **Recovery note** as the document title, select `recovery-drill.txt` and leave provider permission off. Search for `stockroom`. Confirm the result identifies the **Recovery note** document and includes the marker sentence. Stop the server with Ctrl+C, leaving the source data in place.

## Back up and verify the digest

Run these commands from the source root.

```powershell
$python = './.runtime/python/python.exe'
& $python -B -m apps.api check --data-dir ./recovery-lab-data
& $python -B -m apps.api backup --data-dir ./recovery-lab-data --destination ./recovery-lab-backups/drill.sqlite3
$declared = (Get-Content -Raw -LiteralPath ./recovery-lab-backups/drill.sqlite3.sha256).Trim()
$measured = (Get-FileHash -LiteralPath ./recovery-lab-backups/drill.sqlite3 -Algorithm SHA256).Hash
if ($declared -ne $measured) { throw 'Backup digest mismatch' }
```

The copied SQLite database includes the uploaded document, its index and any stored versioned export bytes. Keep `drill.sqlite3` and its `.sha256` file together. Keep the original loose file and any exports saved outside the app separately. The sidecar verifies file integrity. Store both files privately.

## Restore to a fresh directory

```powershell
& $python -B -m apps.api restore --source ./recovery-lab-backups/drill.sqlite3 --data-dir ./recovery-lab-restored
& $python -B -m apps.api check --data-dir ./recovery-lab-restored
./scripts/start-windows.ps1 -DataDir ./recovery-lab-restored -Port 8766
```

The backup and restore checks should show both `integrity` and `foreign_keys` as `ok`. Open [the restored app](http://127.0.0.1:8766/), select **Recovery drill**, and repeat the **Knowledge** search for `stockroom`. Check the document title, text and revision match. Stop the server after the exercise. For the shorter operational checklist, see [Back up and restore data](../../guides/recovery/).

<img src="../../../product/retailforge/backup-recovery.webp" alt="A synthetic receiving project listed in the restored 08J workspace" width="1360" height="907" loading="lazy">

The capture shows a separate Original-to-08J migration check with synthetic data. See the [edition comparison](../../project/versions/) for the verified compatibility limits.

Verification: [attachment storage migration](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql) · [backup and restore implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py).
