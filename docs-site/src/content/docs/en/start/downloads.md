---
title: Choose a Windows edition
description: Compare the historical edition and the 08J bilingual source package, verify the archive, and keep their data separate.
---

## Choose an edition

Choose a RetailForge Studio Public Preview source ZIP. [Historical R8 downloads](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/tag/r8-public-preview-2026-12-06) retain their original files and digests.

<div class="feature-grid">
  <section>
    <h3>Original Edition</h3>
    <p>For the original workflow, built from the <code>main</code> merge commit <code>07297ba</code>.</p>
    <p><a href="https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-Original-Windows-x64-07297ba.zip">Download Original Edition ZIP</a></p>
  </section>
  <section>
    <h3>08J Bilingual Edition</h3>
    <p>For local evaluations in English or Simplified Chinese, built from the 08J merge commit <code>2b268ec</code>.</p>
    <p><a href="https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip">Download 08J Bilingual Edition ZIP</a></p>
  </section>
</div>

See the [edition comparison and 08J changes](../../project/versions/) before choosing an edition for existing data. The identity and bytes of any historical installer remain unverified.

## Verify the archive

| Item | Original Edition | 08J Bilingual Edition |
| --- | --- | --- |
| Application version | `0.1.0` · Original `07297ba` | `0.1.0` · 08J `2b268ec` |
| Source | `07297ba434b305187d78757ab0103bf2b49e9de5` | `2b268ec0b51be822f051a778af0fc3104982cd29` |
| Archive | `RetailForge-Studio-Original-Windows-x64-07297ba.zip`, 1,601,406 bytes | `RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip`, 1,706,720 bytes |
| Environment | Windows 11 x64, PowerShell 7.5+ with SHA3-256, and access to pinned dependency sources | Same requirements |
| Initial UI language | English with a Simplified Chinese option | Simplified Chinese with an English option |
| Main workflows | Project records, requirements and report generation | Same core workflows with expanded bilingual coverage for questionnaires, scoring, errors and exports |

Both archives are source-based Public Preview packages. The Windows setup scripts pin CPython 3.14.10, SQLite 3.54.1, Node.js 24.23.0, pip 26.3 and pnpm 12.23.0. Use trusted input files and keep both instances on loopback. [Preview boundaries and runtime limitations](../../project/preview/).

Compare the complete SHA-256 for your ZIP before extracting it.

- **Original Edition** `7646116f3e39a5b759bea6c4cee19f4f741c5282b2978cb54c9ac1ebf0ae5ec1`
- **08J Bilingual Edition** `1b6c10b269fbbeb7f387aef0828912a38fdc6e85ebcddc021c70d7ff355efac6`

```powershell
Get-FileHash -LiteralPath ./RetailForge-Studio-Original-Windows-x64-07297ba.zip -Algorithm SHA256
Get-FileHash -LiteralPath ./RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip -Algorithm SHA256
```

## Install and open your edition

1. Extract the ZIP into a new, writable folder. Open PowerShell 7.5+ in that folder.
2. Follow the [Windows setup guide](../installation/) to provision the pinned runtimes and build the app.
3. Run the commands for your edition from its own extracted folder. Keep each terminal open while you work.

Original Edition on port `8764`.

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./data-original -Port 8764
```

08J Bilingual Edition on port `8765`.

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./data-08j -Port 8765
```

Open the local interface at `http://127.0.0.1:8764/` for Original or `http://127.0.0.1:8765/` for 08J. Visit `/api/v1/health` on the same origin and confirm `{"status":"ok"}`. Use the toolbar to switch languages. The browser remembers each origin's preference.

For 08J, try [the sample retail engagement](../../tutorial/first-workflow/) and [provider configuration](../../reference/operations/#runtime-variables). Manual work and local search work with the optional provider unset.

## Keep data and backups separate

Keep each edition in its own application folder. Give each an explicit, distinct data directory and save backups in separate locations. The default Windows data directory can be shared when no override is provided. Two local processes also need different ports. Use only settings supported by the verified scripts for each edition.

Before upgrading, back up the existing database and keep its SHA-256 sidecar. Use the [recovery guide](../../guides/recovery/) to restore with the same edition into a new directory and verify key records. See the [edition comparison](../../project/versions/) for cross-edition limits. Preserve the original copy and recovery output until verification is complete.

## Verified compatibility

The editions ran simultaneously on separate loopback ports with separate SQLite databases. Uploaded synthetic attachments are stored as SQLite blobs and remained isolated. A disposable Original Edition backup migrated from schema 15 to 08J schema 16 with project records and attachment bytes preserved. SQLite integrity and foreign-key checks passed. The Original Edition rejected the reverse restore of a schema 16 backup and created no destination. Both source backups retained their original SHA-256 values. This test covers one synthetic forward migration. Keep production and shared database use outside the scope of this local preview.
