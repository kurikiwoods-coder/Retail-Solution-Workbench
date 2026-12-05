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
| `translate` | Edit an authored translation against its source and glossary | [Bilingual maintenance](references/bilingual.md) |
| `sync-languages` | Audit counterpart sections, source evidence, and technical claims | [Bilingual maintenance](references/bilingual.md) |

## Select and review changes

- **Init or generate.** Run the DocPlan inventory before drafting. Keep tutorials, how-to guides, reference, and explanation separate. New pages need a navigation entry, a source mapping, and expected reader outcomes.
- **Update or audit.** Read `git diff --name-status <base>...HEAD` and `git status --short`. Include staged and unstaged changes when reviewing an in-progress branch. Match changed paths against the DocPlan and follow page dependencies. Inspect the underlying symbols and tests before editing a claim. Record unchanged wording when the evidence still supports it.
- **Diagram.** Use an existing diagram when it answers the reader's question. Keep Mermaid source under `docs-site/diagrams/` and check labels, text explanations, and both themes.
- **Release or verify.** Review the proposed diff for stale claims and accidental runtime changes. Run repository-owned generation and verification steps; refresh reviewed page IDs explicitly. Hand off the tested source scope, failures, and unverified checks for local review.

Run repository-owned scripts locally. Use synthetic data for examples and screenshots. GitHub writes, remote publishing and security testing require their own authorization and verified environment.

## 双语维护

先用 DocPlan 和 Git 差异定位受影响的公开行为，再核对代码、测试、模式和迁移。站点根目录为简体中文，对应英文位于 `en/`。两种语言应在同一次改动中对齐概念、步骤、示例和使用限制，技术标识保持原样。

| 动作 | 完整中文步骤 |
| --- | --- |
| `init`、`generate`、`audit`、`verify` | [规划与核验](references/planning-and-verification.zh-CN.md) |
| `update`、`diagram`、`release` | [维护与发布材料](references/maintenance-and-release.zh-CN.md) |
| `translate`、`sync-languages` | [双语维护](references/bilingual.md#简体中文) |
