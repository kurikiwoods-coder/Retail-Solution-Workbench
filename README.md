# Retail Solution Workbench

> **Public Preview.** Retail Solution Workbench is a personal open-source project for an engineering portfolio and demonstrations. It supports single-user local operation on Windows 11 x64 and binds to the loopback interface. Use trusted input files only. This preview is not production-ready and must not be deployed on the public internet. Some active security scenarios remain untested. See [security and runtime notices](SECURITY.md), [Public Preview limitations](docs/security/public-preview-limitations.md), and [Windows installation](docs/INSTALLATION.md).

Retail Solution Workbench is a local-first retail ERP presales and solution design workbench. It turns customer discovery into a traceable chain of requirements, fit-gap decisions, financial assumptions, process diagrams and proposals. It retains evidence and revision history so a reviewer can see what supported a decision and what changed after approval.

The bilingual React interface and FastAPI share one loopback origin. SQLite stores project records and revision history on the workstation. Maturity scoring, Fit-Gap coverage and TCO/ROI calculations are deterministic. Knowledge search uses SQLite FTS5, and human review controls promotion of suggested requirements and approval of exports.

- [Synthetic demonstration screenshots](docs/SCREENSHOT-INVENTORY.md)
- [Documentation website](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/) (planned GitHub Pages address, pending publication)
- [Windows setup and recovery](docs/INSTALLATION.md)
- [Workflow guide](docs/USER-GUIDE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Development and contributions](CONTRIBUTING.md)
- [Third-party notices](THIRD-PARTY-NOTICES.md)

## Quick start on Windows

The supported installation target is Windows 11 x64 with PowerShell 7.5 or later and SHA3-256 support. Run these commands from a short, writable source path:

~~~
./scripts/setup-windows.ps1
./scripts/start-windows.ps1
~~~

Open `http://127.0.0.1:8765/`. First startup initializes the private database. The setup script verifies pinned downloads for CPython 3.14.10, SQLite 3.54.1, Node 24.23.0, pip 26.3 and pnpm 12.23.0, installs locked dependencies and builds the frontend. The browser and API use the same loopback origin.

For a separate demo database, pass `-DataDir .\workbench-data` to the startup script. The setup needs access to the official package sources unless the verified downloads and package artifacts are already available locally. See the [installation guide](docs/INSTALLATION.md) for configuration and CLI backup and restore.

## Workflow

Customer → Project → Maturity Assessment → Requirements → Fit-Gap → TCO/ROI → Process Design → Solution Proposal → Approval → Export

The workspace supports scoped source revisions, evidence locators, change impact, AS-IS and TO-BE diagrams, draft and approved reports, and downloadable CSV, Markdown, HTML, SVG, DOCX and SDoc artifacts where supported by the corresponding module. It is designed for local pre-sales analysis and demonstration.

## Testing and recovery

Run the [backend and browser checks](CONTRIBUTING.md) against disposable data. The [installation guide](docs/INSTALLATION.md) documents the JSON body limit, optional local provider settings, and the CLI commands for creating and restoring an SQLite backup.

## License

Original Workbench code is available under the [MIT License](LICENSE), copyright 2026 kurikiwoods-coder. Third-party works retain their own [notices](THIRD-PARTY-NOTICES.md) and [attribution](OPEN-SOURCE-ATTRIBUTION.md). The [provenance exceptions](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md) record the owner-approved scope for the locked scroll-bar dependency.
