# Retail Solution Workbench

## Public documentation

When a change affects public behavior, a user workflow, the API, database schema, configuration, installation, or a security boundary, assess its documentation impact before calling the feature complete.

1. Identify affected pages and evidence with `docs-site/doc-plan.json` and the freshness check in `docs-site/package.json`.
2. Update the necessary pages, examples, reference artifacts and applicable translations.
3. Regenerate affected architecture, sequence, workflow or ER diagrams from verified source.
4. Confirm factual claims against code, tests, generated API contracts, migrations, verified behavior or an owner decision. Record limits and unchecked behavior explicitly.
5. Run the relevant documentation checks and record results. Use the full quality gate at documentation milestones.

Keep changes scoped to affected documentation. Use the [repository documentation skill](.agents/skills/oss-project-docs/SKILL.md) for the evidence and maintenance workflow. Public examples and screenshots use synthetic data. Preserve the Public Preview and security disclosures. Publication requires owner approval.
