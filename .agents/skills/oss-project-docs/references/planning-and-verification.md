# Planning and verification

[简体中文](planning-and-verification.zh-CN.md) · English

## Plan and generate

1. Establish the baseline from `git status --short` and the task's commit or diff. Inventory public workflows, entry points, runtime and dependency locks, route registration, migrations, export and recovery paths, and corresponding tests. Confirm platform and release limits in `README.md` and `SECURITY.md`.
2. Read the current `docs-site/doc-plan.json` and its repository-owned schema or validator before editing. For each page capture its stable identifier, source path, title, audience, journey, purpose, category, evidence files and symbols, tests, dependencies, diagram sources or derived outputs, verification state, and publication state. Keep dependencies within the public repository and use exact repository-relative paths. Add a coverage row for each major workflow and link it to a user explanation, usage guide, reference, and relevant architecture.
3. Separate learning by doing (tutorial), accomplishing a goal (how-to), lookup (reference), and design rationale (explanation). Establish the public page purpose before writing. Keep README a short entry point and preserve the established site navigation.
4. Verify versioned commands against `scripts/windows-runtime.lock.json`, `docs/INSTALLATION.md`, the CLI parser, or the command actually run in an isolated environment. Source API references from the FastAPI registration and database references from actual SQLite migrations. Generate derived files with the repository scripts. Use a temporary data directory, the runtime in the installation guide, and synthetic data. Capture original evidence for boundary behavior and disclose what the generated contracts omit.
5. For new pages, update the DocPlan, add navigation where appropriate, and link to the nearest prerequisite and next action. Put short procedures and definitions beside the user action. Pair diagrams and screenshots with meaningful alt text or a text description. Maintain equivalent scope statements in the English and Chinese entry points.

## Audit and verify

Audit a page against its source mappings and current behavior. Inspect the implementation before evaluating a claim. Tests support observed behavior within their scope. Distinguish planned work, shipped behavior, test limitations, and owner-approved decisions. Record an uncertain claim as `UNKNOWN` in prose or `NOT_VERIFIED` in verification metadata. Remove claims with no useful evidence or way to verify them.

From `docs-site/`, follow its local README and pinned toolchain. Use the scripts declared in `docs-site/package.json` for the build, freshness check, and full quality gate. Run the repository's reference consistency check when API or migration evidence changes. Without the required application runtime, report that comparison as unexecuted and preserve the checked-in reference contract. Run the external link check with the repository's controlled timeout and report transient failures separately from reproducible missing links.

For UI or navigation changes, review affected built pages in desktop and mobile sizes, both color themes, with keyboard navigation. For changes to shared layout or collection data, verify the homepage, navigation, search, asset URLs at the configured subpath, and an example of each affected content type. Report any skipped or failed check and the reason.

## Freshness states

| State | Reader meaning |
| --- | --- |
| `CURRENT` | The tracked evidence matches its last review. |
| `STALE` | A tracked input changed and the page or derived output requires review. |
| `NEEDS_REVIEW` | A mapping, baseline, or reviewer decision needs attention. |
| `NOT_APPLICABLE` | A check is inapplicable within a recorded scope. |
| `NOT_VERIFIED` | Required evidence has yet to be verified. |

An unchanged hash is freshness evidence within the recorded mapping. Check claim accuracy and mapping completeness separately. Refresh a tracked baseline after review of the affected page and artifacts.
