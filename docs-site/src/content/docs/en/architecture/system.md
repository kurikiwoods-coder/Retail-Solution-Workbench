---
title: System architecture and flows
description: Explore the local system boundary, runtime containers, backend components, workflows and SQLite recovery.
---

Select a diagram to open the SVG and zoom in on labels.

## C4 system context

The retail consultant uses the Workbench on one workstation. Data stays in a local SQLite database in the standard manual workflow. The optional Ollama integration uses a separately configured service on loopback. It is disabled by default. Exported files and database backups are local files controlled by the operator.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/system-context.svg"><img src="/Retail-Solution-Workbench/diagrams/system-context.svg" alt="System context showing one operator, one local Workbench, optional local Ollama and private files" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/system-context-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/system-context-dark.svg" alt="System context showing one operator, one local Workbench, optional local Ollama and private files" loading="lazy"></a>
</span>

*C4 context. The dashed connection is available only when an eligible provider workflow is configured.*

## C4 containers

The installed application serves the Vite-built React UI and FastAPI JSON routes from the Python process. The browser and API use the same HTTP loopback origin. FastAPI calls the domain modules and uses SQLite as the application store. Endpoint or process boundaries appear as distinct labeled nodes where relevant.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/containers.svg"><img src="/Retail-Solution-Workbench/diagrams/containers.svg" alt="Browser requests static frontend assets and JSON from a single Python process backed by SQLite" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/containers-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/containers-dark.svg" alt="Browser requests static frontend assets and JSON from a single Python process backed by SQLite" loading="lazy"></a>
</span>

*C4 containers. The built frontend is static content served by the same process as the API.*

## Backend components and local storage

The API applies local Host, Origin and JSON body rules. Module routers call domain services, which validate project scope and revisions before persistence. Search uses project data and FTS5. Renderers produce artifact bytes from structured records. The CLI owns backup, restore and inspection operations. SQLite also stores original knowledge attachment bytes, indexed by project and source revision.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/backend-components.svg"><img src="/Retail-Solution-Workbench/diagrams/backend-components.svg" alt="FastAPI boundary and routers dispatch to domain services, renderers and transactions" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/backend-components-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/backend-components-dark.svg" alt="FastAPI boundary and routers dispatch to domain services, renderers and transactions" loading="lazy"></a>
</span>

*C4 components. The workflow logic and database operations run inside the Python application. See the [SQLite reference and ERD](../../reference/database/).*

## Workflow sequence

Discovery produces evidence tied to source revisions. The Workbench saves assessment and requirement revisions. Fit-Gap and value calculations feed review and reporting. Saved process revisions and pinned references feed the proposal. Approval rechecks the draft and stores its approved version.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/workflow-sequence.svg"><img src="/Retail-Solution-Workbench/diagrams/workflow-sequence.svg" alt="Consultant saves evidence, requirements, decisions and processes, creates a draft and approves the current version" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/workflow-sequence-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/workflow-sequence-dark.svg" alt="Consultant saves evidence, requirements, decisions and processes, creates a draft and approves the current version" loading="lazy"></a>
</span>

*Workflow sequence showing persistence and the approval boundary.*

## Backup and recovery

The CLI snapshots the source with SQLite's backup API, then publishes the inspected snapshot with its digest. Restore reads the sidecar, checks the staged copy, applies migrations, inspects the result, and publishes the database in a new directory.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/backup-restore.svg"><img src="/Retail-Solution-Workbench/diagrams/backup-restore.svg" alt="SQLite backup produces a snapshot and sidecar, and restore validates a staged copy before publication" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/backup-restore-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/backup-restore-dark.svg" alt="SQLite backup produces a snapshot and sidecar, and restore validates a staged copy before publication" loading="lazy"></a>
</span>

*Backup and restore sequence. The source database and published restored copy are separate.*

## Data lifecycle

Sources and revisions produce evidence and derived business decisions. Output versions remain associated with their input state and file digests. Revised inputs may leave an older draft stale, prompting a fresh draft before approval. The migrations are the source of truth for concrete keys and relationships.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/data-lifecycle.svg"><img src="/Retail-Solution-Workbench/diagrams/data-lifecycle.svg" alt="Source revisions link to evidence and business records, which feed draft and approved export versions" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/data-lifecycle-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/data-lifecycle-dark.svg" alt="Source revisions link to evidence and business records, which feed draft and approved export versions" loading="lazy"></a>
</span>

*Data lifecycle. The diagram describes the work products and their dependencies.*

## Retail presales work products

The project links discovery and evidence to maturity answers and requirements. Fit-Gap decisions track the reviewed requirement and capability. Financial scenarios and assessment revisions feed reporting, while requirements and process revisions feed proposal options.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/retail-presales.svg"><img src="/Retail-Solution-Workbench/diagrams/retail-presales.svg" alt="Discovery feeds maturity and requirements; Fit-Gap, value scenarios and process revisions feed reviewed reports or proposals" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/retail-presales-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/retail-presales-dark.svg" alt="Discovery feeds maturity and requirements; Fit-Gap, value scenarios and process revisions feed reviewed reports or proposals" loading="lazy"></a>
</span>

*Retail presales work products. See the [sample engagement](../../tutorial/first-workflow/) and [calculation methods](../../explanation/methods/).*

## Maturity assessment

The assessment pins a rubric version. Only numeric answers contribute to weighted scores. Unknown answers count as applicable for coverage, and not-applicable answers are excluded from the denominator.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/maturity-assessment.svg"><img src="/Retail-Solution-Workbench/diagrams/maturity-assessment.svg" alt="Rubric and evidence feed numeric scores and answered-over-applicable coverage in a saved assessment revision" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/maturity-assessment-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/maturity-assessment-dark.svg" alt="Rubric and evidence feed numeric scores and answered-over-applicable coverage in a saved assessment revision" loading="lazy"></a>
</span>

*Maturity results retain the rubric, evidence links, answers, and scoring outcome. See the [maturity assessment tutorial](../../tutorial/maturity-assessment/).*

## Requirement traceability and Fit-Gap

Trace edges and candidate reviews pin requirement revisions. A reviewed decision can become stale when a pinned input changes. The matrix computes classification and coverage from the current records.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/requirements-fit-gap.svg"><img src="/Retail-Solution-Workbench/diagrams/requirements-fit-gap.svg" alt="Evidence supports a versioned requirement with trace edges and candidate review, and stale reviews produce Unknown classification" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/requirements-fit-gap-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/requirements-fit-gap-dark.svg" alt="Evidence supports a versioned requirement with trace edges and candidate review, and stale reviews produce Unknown classification" loading="lazy"></a>
</span>

*See the tutorials for [requirement traceability](../../tutorial/requirements/) and [Fit-Gap review](../../tutorial/fit-gap/).*

## TCO, ROI and payback

Value scenarios compare costs and benefits over a common horizon. The application uses annual net cash flows to calculate payback and reports optional inventory capital release separately from ROI.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/financial-evaluation.svg"><img src="/Retail-Solution-Workbench/diagrams/financial-evaluation.svg" alt="Shared financial assumptions feed cost and benefit totals, ROI and annual cash-flow payback, and separately reported inventory release" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/financial-evaluation-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/financial-evaluation-dark.svg" alt="Shared financial assumptions feed cost and benefit totals, ROI and annual cash-flow payback, and separately reported inventory release" loading="lazy"></a>
</span>

*See the [financial evaluation tutorial](../../tutorial/financial-evaluation/) for worked amounts and expected output.*

## Project-scoped API write

The diagram follows a normal project-scoped JSON write. After the HTTP policy and request validation, the route calls a domain service that validates the project and record references before persisting the change.

When the request carries a write operation identity, the final receipt commits in the same transaction as the business change. The receipt can confirm the outcome after an interrupted response.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/api-request.svg"><img src="/Retail-Solution-Workbench/diagrams/api-request.svg" alt="The React interface submits JSON to FastAPI, which calls a domain service to persist the project record in SQLite" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/api-request-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/api-request-dark.svg" alt="The React interface submits JSON to FastAPI, which calls a domain service to persist the project record in SQLite" loading="lazy"></a>
</span>

*Project-scoped API write. See the [API reference](../../reference/api/) and the module-specific state rules there.*

## Trusted input and export

The knowledge workflow extracts supported text and stores a local document revision and searchable chunks. A selected citation can become project evidence. Reports and proposals are generated separately from their selected records and can be reviewed and downloaded as supported formats.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/import-export.svg"><img src="/Retail-Solution-Workbench/diagrams/import-export.svg" alt="Trusted local document text becomes a source revision and citations, and selected project evidence can feed reviewed artifacts" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/import-export-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/import-export-dark.svg" alt="Trusted local document text becomes a source revision and citations, and selected project evidence can feed reviewed artifacts" loading="lazy"></a>
</span>

*Trusted input and artifact export. The [operations reference](../../reference/operations/) lists formats and usage boundaries.*

## Report and proposal approval

A draft records its source revisions. When a relevant input changes, stale checks can block approval and require a fresh draft. Approval creates a linked, reviewed version with artifact digests. The earlier draft and output versions retain their recorded history.

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/output-approval.svg"><img src="/Retail-Solution-Workbench/diagrams/output-approval.svg" alt="Generate a draft; revise a pinned input to make it stale, or approve the current draft as a child version" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/output-approval-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/output-approval-dark.svg" alt="Generate a draft; revise a pinned input to make it stale, or approve the current draft as a child version" loading="lazy"></a>
</span>

*Report and proposal approval. See [architecture decisions](../decisions/) for the revision model.*

Source: [application assembly](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py) · [CLI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [database transactions](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [backup and restore](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py) · [SQLite migrations](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main/migrations).
