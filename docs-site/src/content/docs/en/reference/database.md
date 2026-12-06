---
title: Database schema
description: Migrated SQLite data dictionary, declared relationships, and recovery mechanics.
---

Workbench uses one private SQLite file named `workbench.sqlite3`. The migrated schema is version 16 with SQLite application ID `0x52535742`.
The [generated schema catalog](/Retail-Solution-Workbench/reference-files/sqlite-schema.json) contains column types, declared nullability, defaults, ordered primary keys, foreign-key column pairs and actions, index metadata, and the source SQL of stored schema objects.
The catalog is generated from an empty temporary database initialized through the real migration runner.

## Data dictionary

The table lists workspace entities and views. The downloaded catalog includes every column plus SQLite's internal FTS shadow tables. A primary-key column's `pk` field is its one-based position within the key.
Important CHECK predicates, deferred constraints, partial and expression indexes, views and triggers are recorded as SQL in `catalog`.
Use the application and CLI for the stored data lifecycle.

| Object | Kind | Primary key columns in order | Declared foreign-key targets |
| --- | --- | --- | --- |
| `assessment_evidence` | table | `project_id`, `assessment_id`, `revision`, `question_id`, `evidence_id` | `assessment_revisions`, `evidence_snippets` |
| `assessment_revisions` | table | `project_id`, `assessment_id`, `revision` | `assessments`, `rubric_versions` |
| `assessments` | table | `project_id`, `id` | `assessment_revisions`, `projects` |
| `capabilities` | table | `project_id`, `id` | `capability_revisions`, `projects` |
| `capability_revisions` | table | `project_id`, `capability_id`, `revision` | `capabilities`, `source_revisions` |
| `customers` | table | `id` | — |
| `evidence_snippets` | table | `project_id`, `id` | `source_revisions` |
| `fit_gap_candidates` | table | `project_id`, `id` | `capability_revisions`, `requirement_revisions` |
| `fit_gap_invalidations` | table | `project_id`, `review_id` | `fit_gap_reviews` |
| `fit_gap_review_candidates` | table | `project_id`, `review_id`, `candidate_id` | `fit_gap_candidates`, `fit_gap_reviews` |
| `fit_gap_review_capabilities` | view | — | — |
| `fit_gap_review_evidence` | view | — | — |
| `fit_gap_reviews` | table | `project_id`, `id` | `fit_gap_reviews`, `requirement_revisions` |
| `knowledge_attachments` | table | `project_id`, `source_revision_id` | `source_revisions` |
| `knowledge_candidate_reviews` | table | `project_id`, `candidate_id` | `knowledge_candidates` |
| `knowledge_candidates` | table | `project_id`, `id` | `capability_revisions`, `knowledge_chunks`, `knowledge_runs` |
| `knowledge_chunks` | table | `row_id` | `knowledge_attachments` |
| `knowledge_fts` | virtual | — | — |
| `knowledge_runs` | table | `project_id`, `id` | `projects`, `requirement_revisions` |
| `process_revision_evidence` | table | `project_id`, `kind`, `process_revision`, `evidence_id` | `evidence_snippets`, `process_revisions` |
| `process_revision_requirements` | table | `project_id`, `kind`, `process_revision`, `requirement_id` | `process_revisions`, `requirement_revisions` |
| `process_revisions` | table | `project_id`, `kind`, `revision` | `projects` |
| `projects` | table | `id` | `customers` |
| `report_exports` | table | `project_id`, `id` | `assessment_revisions`, `projects`, `scenario_revisions` |
| `report_files` | table | `project_id`, `export_id`, `format` | `report_exports` |
| `requirement_evidence` | table | `project_id`, `requirement_id`, `requirement_revision`, `evidence_id` | `evidence_snippets`, `requirement_revisions` |
| `requirement_revisions` | table | `project_id`, `requirement_id`, `revision` | `requirements`, `stakeholders` |
| `requirements` | table | `project_id`, `id` | `projects`, `requirement_revisions` |
| `rubric_versions` | table | `project_id`, `version` | `projects` |
| `scenario_revisions` | table | `project_id`, `scenario_id`, `revision` | `scenarios` |
| `scenarios` | table | `project_id`, `id` | `projects` |
| `solution_proposal_files` | table | `project_id`, `proposal_id`, `format` | `solution_proposals` |
| `solution_proposals` | table | `project_id`, `id` | `process_revisions`, `projects`, `solution_proposals` |
| `source_revisions` | table | `project_id`, `id` | `sources`, `stakeholders` |
| `sources` | table | `project_id`, `id` | `projects`, `source_revisions` |
| `stakeholders` | table | `project_id`, `id` | `projects` |
| `trace_edge_state` | view | — | — |
| `trace_edges` | table | `project_id`, `id` | `projects`, `requirement_revisions` |
| `trace_exports` | table | `project_id`, `id` | `projects` |
| `trace_requirement_state` | view | — | — |
| `write_operations` | table | `id` | — |

## Entity relationship diagram

[Open the full-size ERD](/Retail-Solution-Workbench/diagrams/database-erd.svg).

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/database-erd.svg"><img src="/Retail-Solution-Workbench/diagrams/database-erd.svg" alt="SQLite entity relationship diagram showing tables, ordered key fields and foreign-key references" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/database-erd-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/database-erd-dark.svg" alt="SQLite entity relationship diagram showing tables, ordered key fields and foreign-key references" loading="lazy"></a>
</span>

Edges are generated from SQLite-declared foreign keys. A composite edge is labelled with its ordered child columns.
Crow's feet distinguish unconditional unique child references from references that can recur under the diagram's key rules. The catalog also records conditional uniqueness. If a child foreign-key column can be null the parent is optional. Dashed edges denote references outside the child's primary key.
The schema catalog supplies foreign-key actions and DDL. Views and FTS shadow tables are omitted from the diagram.

## Important constraints

- Customers and projects hold editable records with revision numbers. Discovery sources, assessments, requirements and capabilities hold heads linked to a revision in migration 0008. These head relationships are deferred so both rows can be written in one transaction.
- Fit-Gap review history has a unique sequence and unique successor per predecessor. Triggers reject updates and deletes to review rows. Trace edges carry explicit source and target requirement revisions and reject a self-reference.
- Search indexes knowledge chunks in the FTS5 virtual table `knowledge_fts` using the `unicode61` tokenizer. Application SQL writes the FTS row with the chunk row ID and joins by that ID on retrieval. That association is implemented in code and does not appear as a declared foreign key.
- Report and solution file tables store format, content and SHA-256 information. A solution proposal snapshot is valid JSON, pins the AS-IS and TO-BE revisions, and enforces different fields for draft and approved rows. Proposal and file triggers protect those stored records from in-place change.
- Migration 0016 adds `write_operations`. A receipt records the operation UUID, request fingerprint, state and optional result identifier and revision. It does not store the request body or the full response. The final receipt and its application changes commit together. An operation that calls the provider can also have a committed `pending` receipt before that external call finishes.

[Discovery migration](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0004_discovery_and_maturity.sql) · [Revision heads](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0008_revision_heads.sql) · [Review sequencing](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0009_fit_gap_review_sequence.sql) · [Traceability](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0010_traceability.sql) · [FTS](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql) · [Knowledge storage](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/knowledge.py) · [Solution proposals](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0015_solution_proposals.sql)

## Migration history

The migration runner requires consecutive numbered scripts, sets `user_version` after each script, and verifies the application identity and foreign keys.
Migration 0008 rebuilds four head tables and temporarily toggles foreign-key enforcement for that migration while still running the foreign-key consistency check before completion.
Later connections enable foreign keys normally. The generator checks schema version, integrity, foreign keys and relationship metadata in an empty migrated database.
[Migration runner](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py)

- [`0001_projects.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0001_projects.sql)
- [`0002_project_revision.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0002_project_revision.sql)
- [`0003_customer_and_project_scope.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0003_customer_and_project_scope.sql)
- [`0004_discovery_and_maturity.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0004_discovery_and_maturity.sql)
- [`0005_requirements_and_fit_gap.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0005_requirements_and_fit_gap.sql)
- [`0006_value_scenarios.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0006_value_scenarios.sql)
- [`0007_reports.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0007_reports.sql)
- [`0008_revision_heads.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0008_revision_heads.sql)
- [`0009_fit_gap_review_sequence.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0009_fit_gap_review_sequence.sql)
- [`0010_traceability.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0010_traceability.sql)
- [`0011_trace_exports.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0011_trace_exports.sql)
- [`0012_knowledge.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql)
- [`0013_knowledge_candidates.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0013_knowledge_candidates.sql)
- [`0014_processes.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0014_processes.sql)
- [`0015_solution_proposals.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0015_solution_proposals.sql)
- [`0016_write_operations.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0016_write_operations.sql)

## Backup and restore

The CLI takes a SQLite online snapshot, checks it, and publishes the SHA-256 sidecar before the backup database. It refuses to overwrite either file. Restore requires a new data directory.
It validates the sidecar and digest, checks the database, applies pending migrations, and checks it again before the restored file is published.
The caller chooses when to switch the application to that restored directory.
[Backup and restore implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py)
