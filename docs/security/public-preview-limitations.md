English | [简体中文](public-preview-limitations.zh-CN.md)

# Public Preview limitations

Retail Solution Workbench is a personal open-source portfolio project for retail ERP presales and solution design. The supported setup is Windows 11 x64 for a single user on one workstation, with the UI and API bound to the local loopback interface. Use trusted local inputs. Keep the API off the public internet and use this preview for local development, testing, and demonstrations. Production deployment is outside the support scope.

## Input and export verification

CSV-06 passed in isolated LibreOffice Calc 24.2.7.2 with formula evaluation enabled. The report export kept all eleven tested fields as text. A separate arithmetic control was recognized as a formula. This result applies to the tested export path and import settings. Microsoft Excel and other viewers were outside the test scope.

Fifteen other active scenarios are `NOT_RUN`:

- ZIP extraction (six cases) covering path traversal, absolute paths, Windows drive paths, duplicates, case-insensitive collisions, and symbolic link entries.
- DOCX/XML import (two cases) covering external entities and external document relationships.
- SVG/HTML rendering (seven cases) covering scripts, event handlers, script URLs, `foreignObject`, embedding, attribute handling, and malformed active markup.

The behavior of these cases under active testing remains unverified. The preview scope accepts this test coverage limit.

## Windows runtimes

| Use | Verified versions |
| --- | --- |
| Application and local build | CPython 3.14.10, SQLite 3.54.1, Node.js 24.23.0, pip 26.3, pnpm 12.23.0 |
| Documentation build | Node.js 26.14.0, npm 11.21.3 |

The checked Python and Node binaries report OpenSSL 3.5.9. The OpenSSL project released 3.5.10 on December 1, 2026 to fix 13 Low-severity issues affecting that version. This project had not verified compatible updated Windows binaries as of December 5, 2026. Node.js also announced High-severity updates for the 24.x and 26.x lines on or shortly after December 9, 2026. The affected patch ranges and impact on this project remained undetermined at the time of review. [OpenSSL 3.5 advisories](https://openssl-library.org/news/vulnerabilities-3.5/) · [Node.js security notice](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

The preview publishes source. The [Windows setup guide](../INSTALLATION.md) describes installing the pinned vendor runtimes. Future runtime updates require verification of the official archive hashes and loaded versions, followed by regression tests for installation, the application, and the documentation build. See the [security policy](../../SECURITY.md) for reporting guidance.
