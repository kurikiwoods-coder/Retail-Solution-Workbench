[简体中文](README.zh-CN.md) | English

[Original Application Source (main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main) · [08J Bilingual Application Source](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/feature/08j-bilingual-erp)

# Retail Solution Workbench

An open-source workbench for retail ERP presales and solution design. Connect store discovery evidence to requirements, Fit-Gap decisions, financial scenarios and reviewed deliverables.

**Public Preview.** For one local user on Windows 11 x64. Use trusted input files and keep the application on loopback.

## Downloads

- [**Download Original Edition ZIP**](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/r8-public-preview-2026-12-06/Retail-Solution-Workbench-Original-4b05ecd.zip) · Rebuilt from verified GitHub `main` at `4b05ecd`. Historical ZIP identity is unverified.
- [**Download 08J Bilingual Edition ZIP**](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/r8-public-preview-2026-12-06/Retail-Solution-Workbench-08J-Bilingual-d918efd.zip) · Built from verified `d918efd` for English and Simplified Chinese evaluations.

[Download Center](docs-site/src/content/docs/en/start/downloads.md) · [Version Comparison](docs-site/src/content/docs/en/project/versions.md) · [Windows Installation](docs-site/src/content/docs/en/start/installation.md) · [GitHub Releases](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases)

[Quick start](#quick-start) · [Tutorials](#tutorials) · [Documentation](#documentation) · [Preview limits](#security-and-known-limitations)

[![Windows CI on main](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml/badge.svg?branch=main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml)
[![MIT license](https://img.shields.io/github/license/kurikiwoods-coder/Retail-Solution-Workbench)](LICENSE)

## Application screenshots

[![Saved AS-IS stock reconciliation process in the Workbench with its steps, revision and diagram](docs-site/src/assets/workbench-process.png)](docs-site/src/assets/workbench-process.png)

A saved stock reconciliation revision from a real Microsoft Edge session with synthetic data. [Browse nine application screens](docs/SCREENSHOT-INVENTORY.md) · [Open the seven-second store-receiving demo GIF](docs/screenshots/workbench-process-demo.gif)

## Introduction

Retail Solution Workbench supports retail ERP presales and solution design on one workstation. It gives consultants, solution architects and evaluators a local workspace for store walkthroughs, stakeholder interviews and pilot planning.

## Purpose

Retail engagements often leave discovery evidence, requirements, costs and decisions in separate files. The workbench connects those records so reviewers can see which evidence supports an assessment, why a capability was selected and which revisions inform a report or proposal. This personal open-source project is available as a source preview.

## Key features

- **Project scope.** Manage customers, stakeholders, store scope and assumptions.
- **Discovery and knowledge.** Record sources and evidence, import trusted documents and search local references.
- **Assessment and requirements.** Score maturity against a versioned rubric, check coverage and track requirement revisions and dependencies.
- **Fit-Gap.** Evaluate candidate product capabilities against requirements and record classifications and decisions.
- **Financial scenarios.** Compare total cost of ownership (TCO), benefits, return on investment (ROI) and payback.
- **Design and outputs.** Save AS-IS and TO-BE process revisions, approve proposals and reports, and download versioned artifacts.
- **Recovery.** Verify a local SQLite backup and restore it to a fresh directory with the CLI.

## Architecture

**Local request path** · Browser UI → FastAPI on loopback → Python domain services → SQLite

The Vite-built UI and JSON API share a local HTTP origin. Domain services check project scope and pinned revisions before persisting records, evidence, attachments and artifacts in SQLite. The standard manual workflow uses these local components. Optional Ollama integration uses a separately configured local endpoint. [Repository architecture](docs/ARCHITECTURE.md) · [Architecture guide](docs-site/src/content/docs/en/architecture/system.md) · [System context diagram source](docs-site/diagrams/system-context.mmd)

## Business workflow

Create **Northstar Market** and a **Store receiving pilot** project. Record a fictional interview about delivery discrepancies, grade the retail maturity assessment and link the same evidence to an Inventory requirement. Review a sample capability, compare the pilot's costs and benefits, and save current and proposed process revisions. Approve a proposal and a report from the reviewed inputs before downloading the approved outputs.

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend | React, TypeScript and Vite |
| Backend and CLI | FastAPI and Python |
| Storage | SQLite, with numbered migrations |
| Documentation | Astro, Starlight and Mermaid |
| Browser checks | Microsoft Edge and Playwright |

## Installation

Use Windows 11 x64 and PowerShell 7.5 or later with SHA3-256 support. Choose an edition in the [Download Center](docs-site/src/content/docs/en/start/downloads.md), verify its SHA-256, and extract or check out its exact application source to a short, writable path. Run setup from that directory.

~~~powershell
./scripts/setup-windows.ps1
~~~

Setup verifies the pinned runtimes, installs locked dependencies and builds the frontend. The first installation needs access to the official package sources when verified caches are unavailable. [Windows installation, settings and troubleshooting](docs-site/src/content/docs/en/start/installation.md)

## Quick start

After installation, start the application from the source directory.

~~~powershell
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
~~~

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) in Edge and leave PowerShell running. The first launch applies migrations and creates `workbench.sqlite3` in the selected data directory. Follow the [first presales tutorial](#tutorials) to create a synthetic project.

## Documentation

The documentation is live on GitHub Pages in [English](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/en/) and [Simplified Chinese](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/). You can also [read the source pages](docs-site/src/content/docs/) or [build the site locally](docs-site/README.md).

## Tutorials

- [Your first retail presales project](docs-site/src/content/docs/en/tutorial/first-workflow.md) · [Business maturity assessment](docs-site/src/content/docs/en/tutorial/maturity-assessment.md)
- [Requirements and traceability](docs-site/src/content/docs/en/tutorial/requirements.md) · [Fit-Gap assessment](docs-site/src/content/docs/en/tutorial/fit-gap.md)
- [Financial evaluation](docs-site/src/content/docs/en/tutorial/financial-evaluation.md) · [Solution proposal](docs-site/src/content/docs/en/tutorial/solution-proposal.md)
- [Report export](docs-site/src/content/docs/en/tutorial/report-export.md) · [Backup and recovery](docs-site/src/content/docs/en/tutorial/backup-recovery.md)

## API and database references

[FastAPI operations and schemas](docs-site/src/content/docs/en/reference/api.md) · [SQLite schema, relationships and migrations](docs-site/src/content/docs/en/reference/database.md) · [Configuration, CLI and export formats](docs-site/src/content/docs/en/reference/operations.md)

## Security and known limitations

The preview supports single-user loopback operation on Windows 11 x64 with trusted inputs. Keep the preview out of production and the API off the public internet. Some active security checks remain untested. Keep the database and backups private. Consult the runtime disclosures and verify backup restoration before relying on a copy. [Security policy and Windows runtime disclosures](SECURITY.md) · [Public Preview scope](docs-site/src/content/docs/en/project/preview.md)

## Roadmap

The project tracks documentation publication, local installation and recovery, runtime maintenance and reproducible issues. The maintainer reviews priorities before scheduling work. [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

## Contributing

Use a focused branch and synthetic inputs. Include reproducible verification evidence when opening a pull request and update affected English and Chinese documentation. [Contribution guide](CONTRIBUTING.md) · [Development guide](DEVELOPMENT.md) · [Support](SUPPORT.md) · [Documentation maintenance skill](.agents/skills/oss-project-docs/SKILL.md)

## License

Project-owned Workbench code uses the [MIT License](LICENSE), copyright 2026 kurikiwoods-coder. Third-party components and adapted materials retain their applicable terms. [Third-party notices](THIRD-PARTY-NOTICES.md) · [Provenance exceptions](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md)

## Acknowledgements

The documentation uses Astro Starlight and Mermaid and follows Diátaxis. Workflows from agent-docs and doc-superpowers and structural ideas from Best-README-Template informed the presentation. The community policy adapts Contributor Covenant 2.1. [Documentation provenance](docs-site/upstream-skills-provenance.md) · [Open-source attribution](OPEN-SOURCE-ATTRIBUTION.md)
