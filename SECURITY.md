English | [简体中文](SECURITY.zh-CN.md)

# Security

## Supported versions

The 0.1.0 public source preview covers the documented Windows 11 x64 single-user loopback configuration. Use trusted local inputs. CSV-06 passed in isolated LibreOffice Calc with the documented test settings. Fifteen other active archive, DOCX/XML, and SVG/HTML scenarios remain untested. See [Public Preview limitations](docs/security/public-preview-limitations.md) for the exact scope, supported usage, and runtime disclosures.

## Windows runtime notices

The [installation guide](docs/INSTALLATION.md) describes the supported setup. The [runtime lock](scripts/windows-runtime.lock.json) pins CPython 3.14.10 and Node.js 24.23.0. The checked Windows builds both load OpenSSL 3.5.9. The OpenSSL project published 13 Low-severity advisories for versions from 3.5.0 through 3.5.9 and released 3.5.10 on December 1, 2026. As of December 5, 2026, this project had not verified a compatible fixed Windows package for either pinned interpreter. [OpenSSL 3.5 advisories](https://openssl-library.org/news/vulnerabilities-3.5/)

Node.js announced a separate High-severity issue for the 24.x release line on December 2, 2026, with an update planned for December 9, 2026 or shortly after. Affected patch versions and applicability to this preview had not been determined as of December 5, 2026. Node is used to build and test the frontend. The installed application serves the built frontend and API using the Python process over plain loopback HTTP. [Node.js security announcement](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

## Report a vulnerability

Use **Report a vulnerability** on the repository security page if the option is available. Otherwise, contact the project owner through an existing private channel. If you lack a private channel, ask for a security contact in a GitHub issue and include no vulnerability details. Keep those details out of public issues, discussions, and pull requests. Use [Support](SUPPORT.md) for ordinary setup and workflow questions.

Include the candidate version or commit, Windows and runtime versions, affected feature, observed impact and relevant sanitized logs. Omit credentials, customer data, personal paths and database contents. The owner can confirm the report, coordinate remediation and agree on disclosure timing in the private conversation.

Store the database and backups in a private directory. Use trusted inputs for local demonstrations and configure a provider only when authorized to share the relevant project documents.
