# Retail Solution Workbench

A local workbench for retail ERP presales and solution design. Turn discovery evidence into traceable requirements, Fit-Gap decisions, financial scenarios and reviewed proposals.

> **Public Preview.** Retail Solution Workbench is a personal open-source project for an engineering portfolio and demonstrations. It supports single-user local operation on Windows 11 x64 and binds to the loopback interface. Use trusted input files only. This preview is not production-ready and must not be deployed on the public internet. Some active security scenarios remain untested. See [security and runtime notices](SECURITY.md), [Public Preview limitations](docs/security/public-preview-limitations.md), and [Windows installation](docs/INSTALLATION.md).

![Retail Solution Workbench showing a synthetic retail project and its process revision](docs-site/src/assets/workbench-process.png)

*Microsoft Edge running the packaged Workbench with synthetic store-receiving data.*

## What it does

- Trace discovery source revisions and evidence through a retail maturity assessment, requirements and Fit-Gap decisions.
- Compare transparent TCO and ROI scenarios, model AS-IS and TO-BE processes, and assemble reviewed proposals.
- Download versioned reports and approved artifacts where supported, and recover local data from an SQLite snapshot.

The React interface and FastAPI share one loopback origin. SQLite stores the local project, evidence and revision history. [Architecture overview](docs/ARCHITECTURE.md)

## Quick start

From a short, writable source directory on Windows 11 x64, run PowerShell 7.5 or later with SHA3-256 support.

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1
```

Open `http://127.0.0.1:8765/`. The first launch initializes the local database. [Windows installation and recovery](docs/INSTALLATION.md)

## Documentation

- [Documentation website](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/) is the planned GitHub Pages address, pending publication.
- [Build the documentation locally](docs-site/README.md) or read the [workflow guide](docs/USER-GUIDE.md) and [synthetic screenshot inventory](docs/SCREENSHOT-INVENTORY.md) directly from the repository.
- See [development and contributing](CONTRIBUTING.md), the [changelog](CHANGELOG.md) and the [documentation maintenance instructions](.agents/skills/oss-project-docs/SKILL.md).

## Security and license

[Security policy](SECURITY.md) · [MIT license](LICENSE) · [Third-party notices](THIRD-PARTY-NOTICES.md) · [Provenance exceptions](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md)
