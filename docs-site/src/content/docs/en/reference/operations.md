---
title: Configuration, CLI and formats
description: Look up runtime variables, local data operations, outputs and common HTTP error categories.
---

## Runtime variables

Set these variables in the PowerShell process before starting the application. The root `.env.example` is a configuration example.

| Variable | Default and effect |
| --- | --- |
| `RETAIL_WORKBENCH_DATA_DIR` | When the CLI omits `--data-dir`, selects the database directory. The Windows default is `%LOCALAPPDATA%\RetailSolutionWorkbench`. |
| `RETAIL_WORKBENCH_JSON_BODY_LIMIT_BYTES` | `8388608` (8 MiB), a positive integer byte limit for ordinary API writes. |
| `RETAIL_WORKBENCH_PROVIDER` | Empty by default. `fixture` selects synthetic test output. `ollama` uses a separately configured provider on loopback. |
| `RETAIL_WORKBENCH_PROVIDER_MODEL` | Empty by default. Set a supported model name for Ollama mode. |

Document creation and revision use a separate JSON upload path with base64 input and a 2 MiB decoded-file limit. The provider uses selected citation context for eligible inputs. Leave it unset for manual workflows and local search.

## Database CLI

Use the Python runtime provisioned by Windows setup. All four subcommands accept `--data-dir PATH` and `--locale {zh-CN,en-US}`. The locale selects the language of Workbench operation errors and defaults to `zh-CN`.

| Command | Supported arguments and effect |
| --- | --- |
| `python -m apps.api serve` | `--port PORT` defaults to 8765 and accepts 1–65535. Optional `--web-dir PATH` changes the built UI directory. The process binds to `127.0.0.1`. |
| `python -m apps.api check` | Reports SQLite schema information, integrity and foreign-key status for the selected database. |
| `python -m apps.api backup` | Requires `--destination FILE`. Writes a checked database snapshot and a `.sha256` sidecar. |
| `python -m apps.api restore` | Requires `--source FILE` and its adjacent sidecar. Publishes a checked, migrated copy to a new target data directory. |

Successful CLI checks print a JSON object with `schema_version`, `integrity` and `foreign_keys`. Backup adds `sha256` and restore adds `source_sha256`. The CLI exits with code 1 when the operation fails. See the [recovery guide](../../guides/recovery/) for commands using the full Windows runtime path.

## Import and export formats

| Operation | Supported formats |
| --- | --- |
| Knowledge upload | Trusted plain text, Markdown and DOCX. |
| Report export | CSV, Markdown and HTML. |
| Traceability snapshot | SDoc (`RSW-SDOC-1` format). |
| Process preview or download | SVG for the saved AS-IS or TO-BE revision. |
| Solution proposal | DOCX, HTML, AS-IS SVG and TO-BE SVG. |
| Database backup | SQLite snapshot and separate SHA-256 sidecar. The database includes uploaded knowledge attachments and stored versioned export bytes. Loose files and previously downloaded copies stay outside the snapshot. |

Report and proposal downloads are tied to versions. Keep the byte count and digest where the artifact metadata provides them. See [preview safety and support](../../project/preview/) for limits on active-content and spreadsheet verification.

## HTTP errors

The application normally returns an `error` object with `code` and `message` fields. Some domain conflicts carry their own code. Send `Accept-Language: en-US` to request English error messages. The API reference describes language negotiation and fallback.

After an interrupted write, use the operation identity to look up its receipt. Check the write and the affected record before retrying. See [API write receipts](../api/#write-receipts) for the header, states and error codes.

| Status | Meaning and action |
| --- | --- |
| 400 | Invalid loopback Host, or an incomplete buffered request. Check the local URL or retry an interrupted request. |
| 403 | A supplied Origin did not match the Workbench origin. Use the same-origin local application. |
| 404 | The route or project-scoped record is unavailable. Verify the active project and identifiers. |
| 405 | The endpoint does not accept the method. Check the API reference. |
| 409 | The current record or another validation boundary conflicts with the operation. Read the domain code and reload current inputs before retrying. |
| 413 | A write exceeded the applicable body bound. Use a supported size and format. |
| 415 | The unsafe API request needs `application/json`. |
| 422 | Request fields or document input failed validation. Correct the input and resubmit. |
| 500 | Internal SQLite error. Preserve the database and keep diagnostic details private. |
| 503 | Storage can be temporarily busy or the UI may be unbuilt. Read the response. Database lock responses include `Retry-After`. |

Source: [runtime settings](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/config.py) · [CLI parser](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [HTTP boundary](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py) · [document upload rules](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py).
