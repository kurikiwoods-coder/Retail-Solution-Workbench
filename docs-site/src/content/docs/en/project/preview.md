---
title: Preview, support and licensing
description: Check the supported platform, preview boundaries, security reporting and software notices.
---

## What the preview covers

RetailForge Studio is a source preview for retail ERP presales and solution design. Earlier archives use the Retail Solution Workbench name. The supported installation scope is Windows 11 x64 with the [documented pinned runtime](../../start/installation/), a single local user, and a loopback-bound application. Use trusted inputs. Production deployment and direct public internet access are outside the support scope.

| Environment | Status |
| --- | --- |
| Windows 11 x64 with a short, writable checkout | Supported preview configuration. |
| Windows Server hosted application CI | Engineering verification environment. |
| Linux and WSL | Engineering regression environment outside the supported end-user installation scope. |
| Other platforms and Windows restoration with OS long-path policy enabled | Not verified for end-user support. |

## Preview scope and next decisions

The preview contains the implemented discovery, maturity, Fit-Gap, value, knowledge, traceability, process, report and solution workflows. The repository [changelog](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CHANGELOG.md) records the source snapshot and hardening changes under **Unreleased**. The [roadmap](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/ROADMAP.md) records priorities. There is no committed future feature schedule or stable release date. See [support](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SUPPORT.md) for how to ask a question or report an issue.

CSV-06 passed in isolated LibreOffice Calc with the tested import settings. Fifteen other active archive, DOCX/XML, and SVG/HTML scenarios remain untested. The pinned Windows builds use OpenSSL 3.5.9. The application and documentation Node.js builds have unresolved vendor security concerns. See the [Public Preview limitations](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/docs/security/public-preview-limitations.md) for the tested scope, runtime versions and vendor references.

## Frequently asked questions

**Do I need an AI provider?** No. The Workbench supports manual discovery and local knowledge search with the provider unset. The optional workflow sends eligible citation context to a locally configured Ollama endpoint and retains human review.

**Where are the records stored?** The application uses `workbench.sqlite3` in the selected data directory. The CLI exports a checked backup with a separate SHA-256 sidecar. Protect both files.

**Can I share an approved export?** Share only records you are authorized to distribute. Preserve the artifact's version and digest when you need to verify the exact file.

**Is this ready for production or internet hosting?** The current scope is the Windows 11 x64 single-user loopback preview. Keep the API private and use only trusted inputs.

## Security reporting

Send findings privately to the project owner through the existing contact channel when one is available. If the repository enables private vulnerability reporting, use **Security → Advisories**. See the [security policy](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SECURITY.md) for contact options. Include the affected version or commit, runtime, feature and sanitized observations. Keep customer data, credentials and local paths out of reports.

## License and attribution

Project-owned source uses the MIT License, copyright 2026 kurikiwoods-coder. Dependencies retain their notices and attribution. The repository includes a package-specific owner-approved exception for the exact source revision mapping of `react-remove-scroll-bar@2.3.8`.

Records: [MIT license](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE) · [third-party notices](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/THIRD-PARTY-NOTICES.md) · [provenance exception](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/THIRD-PARTY-PROVENANCE-EXCEPTIONS.md) · [security and runtime notices](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SECURITY.md).

[Documentation website notices](/Retail-Solution-Workbench/licenses/README.txt).
