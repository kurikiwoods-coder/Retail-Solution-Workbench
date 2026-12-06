# RetailForge Studio architecture guide

[简体中文](README.zh-CN.md) · English

RetailForge Studio runs as a single-user workstation application. Follow [the existing architecture overview](../ARCHITECTURE.md) for the code map. The diagrams below reference the runtime observed in the verified editions.

| Concern | What to inspect |
| --- | --- |
| System and runtime | The [container diagram](../../docs-site/diagrams/containers.mmd) shows the browser, one Python process and SQLite. FastAPI serves the compiled React and TypeScript interface and the JSON API from one loopback origin. |
| Data flow | The [data lifecycle](../../docs-site/diagrams/data-lifecycle.mmd) follows sourced evidence through requirements, review, scenarios and approved output versions. |
| Module relationships | The [backend component map](../../docs-site/diagrams/backend-components.mmd) identifies the domain and persistence boundaries. Configuration and HTTP entry points live in `apps/api/`. |
| Windows startup | [Setup](../../scripts/setup-windows.ps1) provisions pinned dependencies and builds the frontend. [Startup](../../scripts/start-windows.ps1) selects the local data directory and the loopback port before starting the Python process. |
| Data storage | The [database reference](../../docs-site/src/content/docs/en/reference/database.md) describes versioned SQLite tables. Review edition-specific schemas in the [version comparison](../../docs-site/src/content/docs/en/project/versions.md). |
| Export | The [output approval sequence](../../docs-site/diagrams/output-approval.mmd) shows how reviewed revisions and digests relate to generated artifacts. [Import and export](../../docs-site/diagrams/import-export.mmd) shows the file boundaries. |
| Backup and recovery | The [recovery sequence](../../docs-site/diagrams/backup-restore.mmd) documents the snapshot, SHA-256 sidecar, temporary restore and final destination. Use different directories and ports for parallel editions. |
| Security boundary | Follow the [preview limitations](../security/public-preview-limitations.md). Use trusted files, keep the service on loopback and configure an external provider only when the data may be shared with it. |

See the [Windows installation guide](../INSTALLATION.md) and [developer guide](../../DEVELOPMENT.md) for commands, test methodology and prerequisites.
