English | [简体中文](CONTRIBUTING.zh-CN.md)

# Contributing

Open a [GitHub issue](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/issues/new/choose) for a reproducible bug or a proposal that changes project scope. Use [Support](SUPPORT.md) for setup and workflow questions, and follow the [security policy](SECURITY.md) for suspected vulnerabilities.

## Prepare a change

1. Start from the branch appropriate for the change. Use names such as `docs/clarify-restore`, `fix/report-export`, or `feat/workflow-name`.
2. Follow the [pinned development setup](DEVELOPMENT.md). Use synthetic examples and disposable data directories. Keep customer records, tokens, local configuration, database copies, and generated artifacts out of commits.
3. Keep the diff focused. Follow the code style of adjacent files, keep migrations numbered and ordered, and preserve upstream attribution when touching reused code.
4. Use short, imperative commit subjects with a type prefix, for example `docs: clarify the restore check` or `fix: retain the selected report revision`.

## Open a pull request

Explain the motivating workflow or issue, the scope of the change, and what a reviewer can reproduce. Include commands and actual results, plus a synthetic screenshot when the visible workflow changes. Describe any API, schema, dependency, installation, data handling, or compatibility impact.

Use the [documentation maintenance skill](.agents/skills/oss-project-docs/SKILL.md) and DocPlan to check documentation impact. Update affected guides, examples, references, diagrams, and translations, then run the checks in the [documentation guide](docs-site/README.md). Review the diff before requesting review. Leave unverified scenarios visible in the PR.

Changes need maintainer review before merge. A documentation PR can start as a draft while its evidence is collected. See [Development](DEVELOPMENT.md) for verification, versioning, and release preparation. See the [code of conduct](CODE_OF_CONDUCT.md) for participation standards.
