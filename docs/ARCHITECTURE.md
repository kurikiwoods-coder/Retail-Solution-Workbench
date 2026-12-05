# Architecture

English | [简体中文](ARCHITECTURE.zh-CN.md)

One Python process serves a React and TypeScript UI compiled by Vite, and a FastAPI JSON API under `/api/v1`. Both use loopback and share the same origin in the built application. The frontend controls presentation, routing, locale and forms. Domain validation, calculations, approval and report rendering live on the server. The Windows build includes notices under `dist/licenses/`.

| Directory | Responsibility |
| --- | --- |
| `apps/web/` | Navigation, customer and project views, module forms, revision and approval UI, typed HTTP client. |
| `apps/api/` | Runtime configuration, JSON APIs, upload handlers and static production frontend. |
| `core/` | Domain and persistence logic, versioned graph and impact analysis, document search, report rendering, backup and restore. |
| `migrations/` | Transactional numbered SQLite schema changes. |
| `tests/` | Backend regression and synthetic loopback API and browser workflows. |
| `scripts/` | Pinned Windows setup, startup and archive validation utilities. |

Project data uses SQLite transactions with scoped foreign keys and versioned business records. Document ingestion reads supported local text, Markdown and DOCX, associates extracted text with a source revision, and uses FTS5 to search project-authorized chunks. The optional provider generates reviewable candidates. Human approval controls final decisions.

Fit-Gap and value reports capture revision references and assumptions. Process SVG comes from typed nodes and edges. Solution proposals assemble approved inputs, generated diagrams and locally rendered documents. The app records report versions and output digests. SQLite backup makes a consistent copy and a SHA-256 sidecar. Restore verifies the sidecar, checks and migrates a temporary copy, then publishes into a new directory.

The API includes local Host/Origin controls, a Content Security Policy and separate byte limits for ordinary and document write routes. Use the application as a single-user local workstation.
