---
title: Edition comparison and 08J changes
description: Compare the previous source with the 08J bilingual preview and see where the verified behavior changed.
---

## Pick an edition

Choose 08J for a new bilingual retail presales evaluation. If you need the earlier environment, keep your existing installation and data directory. The historical R8 archives were built from Original commit `4b05ecd54c0f2` and 08J commit `d918efde0910`.

| Topic | Original Edition | 08J Bilingual Edition |
| --- | --- | --- |
| Source of the current package | [`07297ba434b3`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/07297ba434b305187d78757ab0103bf2b49e9de5), branch `main` | [`2b268ec0b51b`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/2b268ec0b51be822f051a778af0fc3104982cd29), branch `feature/08j-bilingual-erp` |
| Package | Verified Windows source archive of the Original Edition | Verified Windows source archive of the 08J Bilingual Edition |
| Windows tools | Source pins CPython 3.14.10, SQLite 3.54.1, Node.js 24.23.0 and pnpm 12.23.0 | Installation verified the same pinned runtimes |
| UI language | English default, Simplified Chinese switch and saved browser preference | Simplified Chinese default for fresh preferences and expanded localization across business workflows |
| Questionnaire | Versioned rubric, scoring and coverage | Bilingual system-managed questionnaire labels. Historical rubric revision and user-entered evidence are preserved |
| API and CLI | Earlier error messages and contracts | Locale-aware error messages with stable API fields and codes. CLI locale parameter for operation messages |
| Optional AI | Local provider workflow with source citations and review | Localized prompt instructions for supported candidate types. Original excerpts and human review retained |
| Deliverables | Versioned reports and proposals | Language-aware report and proposal output. Formats are listed in [technical reference](../../reference/operations/) |
| Backup and data | SQLite schema 15. Historical source includes local backup and recovery | SQLite schema 16, write receipts and stronger backup staging, verification and recovery |

## What changed in 08J

- **Interface and questionnaire.** 08J extends the earlier language selector and localizes system-managed rubric text. Switch using the top toolbar and open an existing assessment to check the preserved rubric revision. See the [maturity tutorial](../../tutorial/maturity-assessment/).
- **API and save outcome.** 08J lets a client select the error language and inspect a write receipt after an uncertain response. Use the existing Workbench UI to check the saved result before retrying.
- **Candidate suggestions.** With the optional local provider configured, supported candidate-generation instructions follow the request locale. A reviewer evaluates the suggested requirement or Fit-Gap item using its original citation. See the [workbench guide](../../guides/workbench/).
- **Outputs.** Choose the document language when creating outputs. An approved report offers Markdown, HTML and CSV. A solution proposal offers DOCX, HTML and saved process SVGs. Use the [report export](../../tutorial/report-export/) and [proposal](../../tutorial/solution-proposal/) tutorials.
- **Reliability.** 08J adds protection for pending form writes, recovery of uncertain results and stronger local backup staging. Keep backups and sidecars and follow the [recovery guide](../../guides/recovery/) when evaluating the release.

## Install and validate

Use [the download center](../../start/downloads/) to verify your chosen package. Both editions ran simultaneously with distinct ports and data directories. Keep separate application, data and backup directories for each edition.

Restoring a synthetic Original Edition backup in 08J migrated SQLite from schema 15 to 16, preserved the project records and attachment bytes, and passed integrity and foreign-key checks. Original Edition rejected the 08J schema 16 backup, preserved the input and left the target directory absent.

Before migrating, keep the Original Edition SQLite snapshot and SHA-256 sidecar, restore a copy into a fresh directory and verify your key records. Use Original Edition and its backup for rollback. Sharing one database across editions is unsupported.

The [preview boundaries](../preview/) apply to local use. Office programs can infer types when opening CSV directly. Import CSV as UTF-8 and set identifier columns to Text. Native XLSX export is outside this preview.

## Edition reference files

[Original API reference](../../reference/api/) · [Original database reference](../../reference/database/)

The following snapshots were generated and independently checked against [08J source commit `d918efde0910`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/d918efde0910d8b1e5ba27e9a055bb6242222c10).

- [08J OpenAPI JSON, 90 operations](../../../reference-files/openapi-08j.json)
- [08J SQLite schema JSON, version 16](../../../reference-files/sqlite-schema-08j.json)

For 08J implementation details, see its [schema 16 migration](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/d918efde0910d8b1e5ba27e9a055bb6242222c10/migrations/0016_write_operations.sql), [scoring rubric text](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/d918efde0910d8b1e5ba27e9a055bb6242222c10/core/maturity_text.json), and [installation and recovery walkthrough](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/d918efde0910d8b1e5ba27e9a055bb6242222c10/docs/INSTALLATION.md).
