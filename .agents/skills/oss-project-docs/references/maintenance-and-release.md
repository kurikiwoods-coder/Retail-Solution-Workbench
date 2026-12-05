# Maintenance and release

[简体中文](maintenance-and-release.zh-CN.md) · English

## Update from a code change

- Compare the task's base to the new tree and inspect relevant working-tree changes. Include renamed and deleted sources, tests, settings, migrations and artifact inputs. Read `docs-site/doc-plan.json` and the freshness report to locate affected pages. Follow dependencies and review nearby content when the change crosses a boundary.
- Check the exact affected claim against source and tests. Amend only the applicable statements, examples, diagrams, references and translations. If wording still applies, record the justification in the task handoff and refresh the reviewed evidence through the repository's freshness procedure.
- Review mappings for new, removed or relocated pages. For example, a new environment option should lead to its configuration and installation entries. A SQL foreign-key change should lead to the database dictionary and ERD. A UI label-only change may affect instructions and screenshots while the database and API references retain their current scope.
- Run the scoped checks and the complete documentation quality gate for a milestone. Hand off affected pages, evidence, regenerated artifacts, and any unresolved accuracy questions.

## Diagram updates

Find the source-controlled diagram mapped in the DocPlan under `docs-site/diagrams/`. Confirm every actor, component, message and relationship against the current source. Use C4 context for the workstation operator, Workbench and external systems, container views for the frontend, API and data store, and a component view for responsibilities inside a container. Use a sequence diagram for observed calls and recovery transitions. For ERDs use the repository's migration-derived generator, including the constraints represented by the actual database.

Render through the docs-site tooling declared in `package.json`. Inspect the diagram output and its description, including labels, reading order, and legibility at the supported page widths. Regenerate the affected artifact and update the plan when source inputs or diagram identifiers change.

## Release documentation

Use the exact reviewed base and candidate commits to build a list of verified changes. For each public change record its user impact, support scope and required migration, environment changes or recovery steps when applicable. Omit unsupported roadmap dates and unreproduced outcomes. Keep unresolved security and runtime items consistent with `SECURITY.md` and the owner decision.

Write or amend the relevant changelog, release notes draft, upgrade instructions and cross-links. Preserve version or release status established by the owner. Present the source range, evidence, validation and remaining risks. Drafting these files ends at the local review checkpoint.
