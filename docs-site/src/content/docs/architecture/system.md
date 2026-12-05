---
title: System architecture and flows
description: Explore the local system boundary, runtime containers, backend components, workflows and SQLite recovery.
---

## C4 system context

The retail consultant uses the Workbench on one workstation. Data stays in a local SQLite database in the standard manual workflow. The optional Ollama integration uses a separately configured service on loopback. It is disabled by default. Exported files and database backups are local files controlled by the operator.

<img src="/Retail-Solution-Workbench/diagrams/system-context.svg" alt="System context showing one operator, one local Workbench, optional local Ollama and private files" loading="lazy">

*C4 context. The dashed connection is available only when an eligible provider workflow is configured.*

## C4 containers

The installed application serves the Vite-built React UI and FastAPI JSON routes from the Python process. The browser and API use the same HTTP loopback origin. FastAPI calls the domain modules and uses SQLite as the application store. Endpoint or process boundaries appear as distinct labeled nodes where relevant.

<img src="/Retail-Solution-Workbench/diagrams/containers.svg" alt="Browser requests static frontend assets and JSON from a single Python process backed by SQLite" loading="lazy">

*C4 containers. The built frontend is static content served by the same process as the API.*

## Backend components

The API applies local Host, Origin and JSON body rules. Module routers call domain services, which validate project scope and revisions before persistence. Search uses project data and FTS5. Renderers produce artifact bytes from structured records. The CLI owns backup, restore and inspection operations.

<img src="/Retail-Solution-Workbench/diagrams/backend-components.svg" alt="FastAPI boundary and routers dispatch to domain services, renderers and transactions" loading="lazy">

*C4 components. The workflow logic and database operations run inside the Python application.*

## Workflow sequence

Discovery produces evidence tied to source revisions. The Workbench saves assessment and requirement revisions. Fit-Gap and value calculations feed review and reporting. Saved process revisions and pinned references feed the proposal. Approval rechecks the draft and stores its approved version.

<img src="/Retail-Solution-Workbench/diagrams/workflow-sequence.svg" alt="Consultant saves evidence, requirements, decisions and processes, creates a draft and approves the current version" loading="lazy">

*Workflow sequence showing persistence and the approval boundary.*

## Backup and recovery

The CLI snapshots the source with SQLite's backup API, then publishes the inspected snapshot with its digest. Restore reads the sidecar, checks the staged copy, applies migrations, inspects the result, and publishes the database in a new directory.

<img src="/Retail-Solution-Workbench/diagrams/backup-restore.svg" alt="SQLite backup produces a snapshot and sidecar, and restore validates a staged copy before publication" loading="lazy">

*Backup and restore sequence. The source database and published restored copy are separate.*

## Data lifecycle

Sources and revisions produce evidence and derived business decisions. Output versions remain associated with their input state and file digests. Revised inputs may leave an older draft stale, prompting a fresh draft before approval. The migrations are the source of truth for concrete keys and relationships.

<img src="/Retail-Solution-Workbench/diagrams/data-lifecycle.svg" alt="Source revisions link to evidence and business records, which feed draft and approved export versions" loading="lazy">

*Data lifecycle. The diagram describes the work products and their dependencies.*

Source: [application assembly](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py) · [CLI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [database transactions](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [backup and restore](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py) · [SQLite migrations](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main/migrations).
