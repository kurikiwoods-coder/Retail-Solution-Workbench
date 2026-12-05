---
title: Architecture decisions
description: Read decision records for local serving, SQLite, versioned evidence and reviewed exports.
---

These records summarize observable implementation choices in the preview source.

## ADR 001 · Single-user local serving

**Status:** Implemented in the preview.

**Context:** The operator uses the Workbench on one Windows workstation. The installed UI and local API need a consistent origin.

**Decision:** Serve the compiled frontend and FastAPI routes with one Python process on HTTP loopback. The API checks local Host and supplied Origin, requires JSON for unsafe API methods and sets a Content Security Policy on dispatched responses.

**Consequences:** One local URL serves the application. The documented trust boundary is one local user and trusted inputs. Network-facing deployment and multi-user identity are outside the supported configuration.

Evidence: [loopback CLI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [HTTP policy](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py).

## ADR 002 · SQLite store with transactional migrations

**Status:** Implemented in the preview.

**Context:** A project keeps scope, evidence, version histories, derived records and exports on the local machine.

**Decision:** Persist data in a local SQLite database and evolve it with numbered migrations. Apply foreign-key and integrity checks around recovery. Use FTS5 to find indexed chunks from knowledge sources.

**Consequences:** A database file and its verified backup carry private work products. Treat both as sensitive. Migrations and backup/restore tests must accompany relevant schema changes.

Evidence: [migration engine](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [knowledge FTS schema](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql) · [backup behavior](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py).

## ADR 003 · Revision-pinned, human-approved outputs

**Status:** Implemented in the preview.

**Context:** A reviewer needs to identify the evidence and calculations that supported a recommendation or report.

**Decision:** Pin input revisions and evidence when generating outputs. Determine whether inputs still match the draft before approving it. Save approval in an output version that carries its reviewer metadata and file digests.

**Consequences:** New source revisions can invalidate approvals of pending drafts. Users review the change and create a current draft, while prior exported bytes remain associated with their historical version.

Evidence: [report workflow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/reports.py) · [proposal workflow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/solutions.py) · [approval regression](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m08-approval.mjs).
