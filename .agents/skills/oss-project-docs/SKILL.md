---
name: oss-project-docs
description: Maintain Retail Solution Workbench public documentation from repository evidence. Use for DocPlan, Starlight, README, documentation impact reviews, API or database references, diagrams, and local release documentation.
---

# Retail Solution Workbench documentation

Open `docs-site/doc-plan.json` before making changes. Match the requested outcome to one or more actions below. Use the actual Git diff, code, tests, generated contracts, and owner decisions as evidence. Keep the Public Preview scope and record unverified behavior explicitly.

| Action | Outcome | Procedure |
| --- | --- | --- |
| `init` | Inventory the repository and plan coverage before writing | [Planning and verification](references/planning-and-verification.md) |
| `generate` | Write evidence-backed Starlight pages and produce derived files | [Planning and verification](references/planning-and-verification.md) |
| `update` | Review a change and update affected pages and artifacts | [Maintenance and release](references/maintenance-and-release.md) |
| `audit` | Report factual drift, coverage gaps, and verification limits | [Planning and verification](references/planning-and-verification.md) |
| `diagram` | Refresh affected architecture, sequence, workflow, or ER diagrams | [Maintenance and release](references/maintenance-and-release.md) |
| `release` | Prepare local changelog and migration notes from verified changes | [Maintenance and release](references/maintenance-and-release.md) |
| `verify` | Run the quality gate and report evidence and remaining gaps | [Planning and verification](references/planning-and-verification.md) |

Run repository-owned scripts locally. Use synthetic data for examples and screenshots. GitHub writes, remote publishing and security testing require their own authorization and verified environment.
