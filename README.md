[简体中文](README.zh-CN.md) | English

# Retail Solution Workbench

An open-source retail ERP presales and solution design workbench.

[![Windows CI on main](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml/badge.svg?branch=main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml)
[![MIT license](https://img.shields.io/github/license/kurikiwoods-coder/Retail-Solution-Workbench)](LICENSE)

**Public Preview.** For one local user on Windows 11 x64. Use trusted input files and keep the application on loopback.

[Get started](#quick-start) · [Learn a workflow](#tutorials) · [Browse the references](#api-and-database-references) · [Review known limitations](#security-and-known-limitations)

## Introduction

Retail Solution Workbench supports retail ERP presales and solution design on one workstation. It gives consultants, solution architects and evaluators a local workspace for store walkthroughs, stakeholder interviews and pilot planning.

## Purpose

Retail engagements often leave discovery evidence, requirements, costs and decisions in separate files. The workbench connects those records so reviewers can see which evidence supports an assessment, why a capability was selected and which revisions inform a report or proposal. This personal open-source project is available as a source preview.

## Key features

- Manage customers, stakeholders, store scope and project assumptions.
- Record discovery sources and evidence. Import trusted documents into the local knowledge workflow and search for references.
- Assess business maturity with a versioned rubric, evidence and coverage. Register requirements, track changes and link dependencies.
- Review potential product capabilities against requirements and record Fit-Gap classifications and decisions.
- Compare total cost of ownership (TCO), benefits, return on investment (ROI) and payback across scenarios.
- Design AS-IS and TO-BE process revisions, review and approve proposals and reports, and download versioned artifacts.
- Back up and verify the local SQLite database with the CLI and restore it into a fresh directory.

## Application screenshots

![Workbench in Microsoft Edge showing the steps and saved revision of a synthetic store-receiving process](docs-site/src/assets/workbench-process.png)

The screenshot shows the running application with synthetic store-receiving data. [Screenshot gallery](docs/SCREENSHOT-INVENTORY.md) · [Watch the seven-second AS-IS process demo](docs/screenshots/workbench-process-demo.gif)

## Architecture

The browser loads the Vite-built interface and calls the FastAPI JSON API on the same HTTP loopback origin. Python domain services validate project scope and pinned revisions. SQLite stores project records, evidence, attachments and generated artifacts locally. The standard manual workflow needs no model service. Optional Ollama integration uses a separately configured local endpoint. [Repository architecture](docs/ARCHITECTURE.md) · [Architecture guide](docs-site/src/content/docs/en/architecture/system.md) · [System context diagram source](docs-site/diagrams/system-context.mmd)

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

Use Windows 11 x64 and PowerShell 7.5 or later with SHA3-256 support. Clone or download the source to a short, writable path. From that directory run:

~~~powershell
./scripts/setup-windows.ps1
~~~

Setup verifies the pinned runtimes, installs locked dependencies and builds the frontend. The first installation needs access to the official package sources when verified caches are unavailable. [Windows installation, settings and troubleshooting](docs-site/src/content/docs/en/start/installation.md)

## Quick start

From the source directory run:

~~~powershell
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
~~~

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) in Edge. The first launch applies database migrations and creates `workbench.sqlite3` in the selected data directory. Keep the PowerShell window open during use. Follow the first tutorial to create a synthetic project.

## Documentation

The Starlight site defaults to Simplified Chinese, with a complete English section. GitHub Pages publication is pending. Build the site locally or read the source pages on GitHub. [English documentation home](docs-site/src/content/docs/en/index.md) · [Simplified Chinese documentation home](docs-site/src/content/docs/index.md) · [Build the documentation locally](docs-site/README.md)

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
