# Retail Solution Workbench

A local workbench for retail ERP presales and solution design. Turn store walkthroughs and stakeholder interviews into traceable requirements, Fit-Gap decisions, financial scenarios and reviewed proposals.

[![Windows CI on main](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml/badge.svg?branch=main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml)
[![MIT license](https://img.shields.io/github/license/kurikiwoods-coder/Retail-Solution-Workbench)](LICENSE)

> **Public Preview.** This personal open-source project supports one user on Windows 11 x64 and binds to local loopback. Use trusted inputs. Keep the application off the public internet and out of production. Some active security checks remain untested. [Security policy](SECURITY.md) · [Known limitations and runtime disclosures](docs/security/public-preview-limitations.md)

![Retail Solution Workbench in Edge showing a synthetic store-receiving process, its steps and revision details](docs-site/src/assets/workbench-process.png)

*The running application with synthetic store-receiving data.* [Screenshot gallery](docs/SCREENSHOT-INVENTORY.md) · [Watch a 7-second AS-IS process demo](docs/screenshots/workbench-process-demo.gif)

## What you can do

- Capture discovery evidence and score retail maturity with recorded evidence and coverage.
- Register versioned requirements, link evidence, and review fit against candidate capabilities.
- Compare TCO, benefits, ROI and payback across financial scenarios.
- Save AS-IS and TO-BE process revisions, review proposals, and export versioned reports and artifacts.
- Create and verify a local SQLite backup with the CLI.

## Architecture

The browser loads the Vite-built React and TypeScript interface from the same local HTTP origin as the FastAPI JSON API. Python domain services validate project scope and pinned revisions. SQLite stores project data locally, including evidence, approval history, and generated artifacts. The standard manual workflow uses no model service.

[Architecture overview](docs/ARCHITECTURE.md) · [System context diagram source](docs-site/diagrams/system-context.mmd)

## Install and start

Use Windows 11 x64 and PowerShell 7.5 or later with SHA3-256 support. Clone or download the source to a short, writable path. From the source root run:

~~~powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
~~~

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/). Setup verifies the pinned runtimes, installs locked dependencies and builds the frontend. The first launch creates the SQLite database in the selected data directory. [Windows installation, configuration and recovery](docs/INSTALLATION.md)

## Try a synthetic retail engagement

Create **Northstar Market** and a **Store receiving pilot** project. Record a fictional interview about delivery discrepancies, score retail maturity, and link the evidence to an Inventory requirement. Review a sample capability, compare costs and benefits, then save process revisions and approve a proposal and report before exporting.

[Step-by-step tutorial](docs-site/src/content/docs/tutorial/first-workflow.md) · [Workflow guide](docs/USER-GUIDE.md)

## Documentation and development

Build the [Astro and Starlight documentation website](docs-site/README.md) locally, with English and Chinese entry points. GitHub Pages publication is pending. The docs source contains the tutorials, architecture diagrams and generated API and SQLite references.

See [development setup](DEVELOPMENT.md), [contributing](CONTRIBUTING.md), [support](SUPPORT.md), the [documentation maintenance skill](.agents/skills/oss-project-docs/SKILL.md), and the [roadmap](ROADMAP.md). The roadmap records priorities without a delivery schedule. [Changelog](CHANGELOG.md)

## License

Original Workbench code uses the [MIT License](LICENSE), copyright 2026 kurikiwoods-coder. [Third-party notices](THIRD-PARTY-NOTICES.md) · [Provenance exceptions](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md)
