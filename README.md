[简体中文](README.zh-CN.md) | English

[Original Application Source (main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main) · [08J Bilingual Application Source](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/feature/08j-bilingual-erp)

![RetailForge modular F](docs/assets/brand/retailforge-icon.svg)

# RetailForge Studio

**From Business Complexity to Engineered Solutions.**

An open-source, local-first workspace for retail ERP presales and solution engineering.

**Public Preview.** For one local user on Windows 11 x64. Use trusted input files and keep the application on loopback.

## Downloads

Choose a verified RetailForge Studio Windows source ZIP.

- [**Download Original Edition ZIP**](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-Original-Windows-x64-07297ba.zip) · Source `07297ba`.
- [**Download 08J Bilingual Edition ZIP**](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip) · Source `2b268ec`.

| Public Preview source ZIP | SHA-256 |
| --- | --- |
| Original Edition | `7646116f3e39a5b759bea6c4cee19f4f741c5282b2978cb54c9ac1ebf0ae5ec1` |
| 08J Bilingual Edition | `1b6c10b269fbbeb7f387aef0828912a38fdc6e85ebcddc021c70d7ff355efac6` |

[Historical R8 downloads](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/tag/r8-public-preview-2026-12-06) retain their original archives and SHA-256 values.

[Download Center](docs-site/src/content/docs/en/start/downloads.md) · [Version Comparison](docs-site/src/content/docs/en/project/versions.md) · [Windows Installation](docs-site/src/content/docs/en/start/installation.md) · [GitHub Releases](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases)

[Quick start](#quick-start) · [Tutorials](#tutorials) · [Documentation](#documentation) · [Preview limits](#security-and-known-limitations)

[![Windows CI on main](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml/badge.svg?branch=main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml)
[![MIT license](https://img.shields.io/github/license/kurikiwoods-coder/Retail-Solution-Workbench)](LICENSE)

## Application screenshots

[![RetailForge Studio project workspace with synthetic retail records](docs-site/public/product/retailforge/dashboard-en.webp)](docs-site/public/product/retailforge/dashboard-en.webp)

RetailForge Studio on Windows 11 in Microsoft Edge with synthetic retail data. [Project creation](docs-site/public/product/retailforge/project-creation.webp) · [Requirements and traceability](docs-site/public/product/retailforge/requirements.webp) · [Fit-Gap review](docs-site/public/product/retailforge/fit-gap.webp) · [Process design](docs-site/public/product/retailforge/process-design.webp) · [Proposal review](docs-site/public/product/retailforge/solution-design.webp) · [Report export](docs-site/public/product/retailforge/report-export.webp) · [Chinese workspace](docs-site/public/product/retailforge/dashboard-zh.webp)

[Browse the R8 screenshot gallery](docs/SCREENSHOT-INVENTORY.md) · [Open the seven-second R8 store-receiving demo GIF](docs/screenshots/workbench-process-demo.gif)

## Introduction

RetailForge Studio supports retail ERP presales and solution design on one workstation. Earlier public builds use the name Retail Solution Workbench.

## Purpose

Retail engagements often leave discovery evidence, requirements, costs and decisions in separate files. The workbench connects those records so reviewers can see which evidence supports an assessment, why a capability was selected and which revisions inform a report or proposal. This personal open-source project is available as a source preview.

## Target users

Retail ERP presales consultants, business analysts and solution architects can use the workbench to organize store walkthroughs, stakeholder interviews and pilot decisions.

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

## Edition comparison

| Area | Original Edition | 08J Bilingual Edition |
| --- | --- | --- |
| UI language | English default with a Simplified Chinese option | Simplified Chinese default with expanded English and Chinese coverage |
| Business flow | Discovery, requirements, Fit-Gap, financial scenarios, process design and reviewed exports | The same core workflow with expanded localization for questionnaires, scoring, errors and exports |
| R8 backup schema | SQLite schema 15 | SQLite schema 16 |

[Compare the two editions and their source references](docs-site/src/content/docs/en/project/versions.md).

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

## Backup and recovery

Keep the SQLite backup and its SHA-256 sidecar together. Restore to a fresh directory and verify key records before treating the restore as usable. The R8 cross-edition test migrated an Original backup with synthetic data into 08J. Restoration from 08J to Original is unsupported. For parallel use, assign each edition its own data directory, backup destination and port. [Recovery guide](docs-site/src/content/docs/en/guides/recovery.md)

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

## Development and testing

Start from the source branch of the intended application edition. The existing verification covers Python backend tests, TypeScript, the production frontend build and browser workflows using synthetic inputs. The site checks bilingual routes, links, search and rendered accessibility. [Development setup and test commands](DEVELOPMENT.md) · [Browser workflow checks](tests/browser/README.md)

## Contributing

Use a focused branch and synthetic inputs. Include reproducible verification evidence when opening a pull request and update affected English and Chinese documentation. [Contribution guide](CONTRIBUTING.md) · [Development guide](DEVELOPMENT.md) · [Support](SUPPORT.md) · [Documentation maintenance skill](.agents/skills/oss-project-docs/SKILL.md)

## License

Project-owned Workbench code uses the [MIT License](LICENSE), copyright 2026 kurikiwoods-coder. Third-party components and adapted materials retain their applicable terms. [Third-party notices](THIRD-PARTY-NOTICES.md) · [Provenance exceptions](THIRD-PARTY-PROVENANCE-EXCEPTIONS.md)

## Acknowledgements

The documentation uses Astro Starlight and Mermaid and follows Diátaxis. Workflows from agent-docs and doc-superpowers and structural ideas from Best-README-Template informed the presentation. The community policy adapts Contributor Covenant 2.1. [Documentation provenance](docs-site/upstream-skills-provenance.md) · [Open-source attribution](OPEN-SOURCE-ATTRIBUTION.md)
