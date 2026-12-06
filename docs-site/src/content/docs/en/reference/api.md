---
title: API reference
description: FastAPI routes, request and response schemas, and loopback HTTP behavior.
---

The application registers 90 operations under `/api/v1`. The default address is `http://127.0.0.1:8765`.
The [OpenAPI 3.1 JSON](/Retail-Solution-Workbench/reference-files/openapi.json) is generated offline from the actual FastAPI application.
The installed application does not serve an OpenAPI, Swagger UI or ReDoc route.

## Call the local API

Start the Workbench before calling the health endpoint.

```powershell
Invoke-RestMethod http://127.0.0.1:8765/api/v1/health
```

The response is `{"status":"ok"}`. The supported setup binds to `127.0.0.1`, accepts an HTTP Host of `127.0.0.1` or `localhost` with an optional valid port, and checks a supplied Origin against the same loopback authority.
Requests using POST, PUT, PATCH or DELETE under the API require `Content-Type: application/json`.
Use the project ID in project-scoped routes. When a request schema requires `revision`, use the revision of the record being edited.

The local application has no user accounts, API token or role-based access control. A reviewer name in a report or proposal approval records who the operator names in that workflow.
See the [server entry point](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) and [request middleware and exception handlers](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py).

## Request and response schemas

The OpenAPI download contains type, parameter, status and schema information from the registered routes.
Customer, project and stakeholder responses have concrete Pydantic models. Other responses use object or array schemas where the handlers return a plain `dict` or `list[dict]`.
Refer to the linked endpoint handlers and their core functions for those fields and for state-dependent business rules.
Some Pydantic custom validator logic, such as selecting exactly one proposal option, is enforced at runtime and cannot be expressed by the generated field schemas alone.

The knowledge upload endpoints read a bounded JSON stream and validate it with `DocumentInput` or `DocumentRevisionInput`.
For a new document, send `title`, `file_name`, and `file_base64` with an optional boolean `provider_eligible` that defaults to false.
To revise a document, also send `revision`.
Use trusted TXT, Markdown or DOCX input with a decoded file size at most 2 MiB.
The generated OpenAPI overlays these upload schemas, the file media types and global response rules that FastAPI cannot infer directly.
[Upload handlers](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) · [Knowledge validation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/knowledge.py) · [Proposal validators](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py)

| File response | Runtime media types |
| --- | --- |
| Report exports | `text/csv`, `text/markdown`, `text/html` |
| Trace exports | `text/plain` attachment with an `.sdoc` extension |
| Process diagrams | `image/svg+xml` |
| Proposal files | DOCX, `text/html`, or `image/svg+xml` |

## Document language

Set `Accept-Language: zh-CN` or `Accept-Language: en-US` when creating a report or proposal draft to choose the language of generated headings and labels. With no usable language preference, draft creation uses the legacy English default. Approval inherits the draft's language. Downloads return the stored bytes for the selected version.

Chinese report CSV includes a UTF-8 byte order mark (BOM). The CSV header remains `section,field,value` in both languages. Inputs such as user-entered descriptions and cited source excerpts retain their wording.

## Write receipts

POST and PATCH routes accept an optional `Write-Operation-ID` header containing a UUIDv4. The server binds it to the HTTP method, path, raw request body and any effective settings that affect the operation. These settings include the selected report or proposal draft language, provider language and the legacy project creation ID where applicable.

Use `GET /api/v1/write-operations/{operation_id}` to check the outcome after a missing response. It returns `state`, `resource_id` and `revision` when a receipt exists. The last two fields may be null. A missing receipt returns 404. The original request can still be in progress when a lookup first returns 404.

Submitting the same identity and request again returns HTTP 409 with `operation_committed` for a committed write or `operation_pending` for an unresolved provider request. Using that identity with a different request returns HTTP 409 with `operation_conflict`. Inspect the receipt and current records before deciding what to do next. An unresolved provider request cannot safely be sent a second time with the same identity.

[Write receipt handlers](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/write_operations.py)

## Errors

The middleware and exception handlers documented here return the following envelope.

```json
{"error":{"code":"invalid_request","message":"一个或多个请求字段无效。"}}
```

The server resolves the response language per request from `Accept-Language`, including its quality weights. Localized errors default to Simplified Chinese when the request has no usable preference and include `Content-Language` and `Vary: Accept-Language`. Use the stable `error.code` for application logic. The `error.message` is for display.

| HTTP status | Code or source | Meaning |
| --- | --- | --- |
| 400 | `invalid_host`, `incomplete_request` | The Host failed the local authority check, or the buffered request body was incomplete. |
| 403 | `invalid_origin` | A supplied Origin failed the same-origin check. |
| 404 | `not_found` | A requested record or API route does not exist. |
| 405 | `method_not_allowed` | The route does not handle the HTTP method. |
| 409 | Domain-specific `RecordConflict.code` | A revision or workflow-state constraint prevents the operation. |
| 413 | `request_too_large`, `http_error` | The standard body limit or the knowledge upload limit was exceeded. |
| 415 | `unsupported_media_type` | An API write omitted the required single JSON content-type header. |
| 422 | `invalid_request`, `invalid_knowledge_input` | Payload, path, query or knowledge input validation failed. |
| 500 | `database_error` | A handled SQLite error occurred. |
| 503 | `database_busy` | SQLite reported busy or locked. The response includes `Retry-After: 2`. |

Look up per-operation domain conflicts in the route's linked implementation and the tests relevant to the operation.
The OpenAPI file describes generated success schemas and common HTTP guards. Domain conflicts, database exceptions and unhandled internal errors remain runtime concerns.

## Endpoint index

| Method | Path | Success status | Handler |
| --- | --- | --- | --- |
| `GET` | `/api/v1/customers` | 200 | [`list_customers`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `POST` | `/api/v1/customers` | 201 | [`create_customer`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `GET` | `/api/v1/customers/{customer_id}` | 200 | [`get_customer`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `PATCH` | `/api/v1/customers/{customer_id}` | 200 | [`edit_customer`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `POST` | `/api/v1/customers/{customer_id}/archive` | 200 | [`archive_customer`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `GET` | `/api/v1/health` | 200 | [`health`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py) |
| `GET` | `/api/v1/projects` | 200 | [`list_projects`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `POST` | `/api/v1/projects` | 201 | [`create_project`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `GET` | `/api/v1/projects/{project_id}` | 200 | [`get_project`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `PATCH` | `/api/v1/projects/{project_id}` | 200 | [`edit_project`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `POST` | `/api/v1/projects/{project_id}/archive` | 200 | [`archive_project`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `GET` | `/api/v1/projects/{project_id}/assessments` | 200 | [`list_assessments`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/assessments` | 201 | [`create_assessment`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/assessments/{assessment_id}` | 200 | [`get_assessment`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/assessments/{assessment_id}/revisions` | 200 | [`list_assessment_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/assessments/{assessment_id}/revisions` | 201 | [`revise_assessment`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/capabilities` | 200 | [`list_capabilities`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/capabilities` | 201 | [`create_capability`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/capabilities/{capability_id}` | 200 | [`get_capability`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/capabilities/{capability_id}/revisions` | 200 | [`list_capability_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/capabilities/{capability_id}/revisions` | 201 | [`revise_capability`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/evidence` | 200 | [`list_evidence`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/evidence` | 201 | [`create_evidence`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/evidence/{evidence_id}` | 200 | [`get_evidence`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/evidence/{evidence_id}/archive` | 200 | [`archive_evidence`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/exports` | 200 | [`list_exports`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/reports.py) |
| `POST` | `/api/v1/projects/{project_id}/exports` | 201 | [`create_export`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/reports.py) |
| `GET` | `/api/v1/projects/{project_id}/exports/{export_id}` | 200 | [`get_export`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/reports.py) |
| `POST` | `/api/v1/projects/{project_id}/exports/{export_id}/approve` | 201 | [`approve_export`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/reports.py) |
| `GET` | `/api/v1/projects/{project_id}/exports/{export_id}/files/{format_name}` | 200 | [`get_file`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/reports.py) |
| `GET` | `/api/v1/projects/{project_id}/fit-gap` | 200 | [`fit_gap_matrix`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/knowledge/candidates` | 200 | [`list_candidates`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge_candidates.py) |
| `POST` | `/api/v1/projects/{project_id}/knowledge/candidates/{candidate_id}/review` | 201 | [`review_candidate`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge_candidates.py) |
| `POST` | `/api/v1/projects/{project_id}/knowledge/citations/{chunk_id}/evidence` | 201 | [`create_evidence`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `GET` | `/api/v1/projects/{project_id}/knowledge/documents` | 200 | [`list_documents`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `POST` | `/api/v1/projects/{project_id}/knowledge/documents` | 201 | [`create_document`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `POST` | `/api/v1/projects/{project_id}/knowledge/documents/{source_id}/archive` | 200 | [`archive_document`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `GET` | `/api/v1/projects/{project_id}/knowledge/documents/{source_id}/revisions` | 200 | [`list_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `POST` | `/api/v1/projects/{project_id}/knowledge/documents/{source_id}/revisions` | 201 | [`revise_document`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `GET` | `/api/v1/projects/{project_id}/knowledge/provider` | 200 | [`provider_info`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge_candidates.py) |
| `GET` | `/api/v1/projects/{project_id}/knowledge/runs` | 200 | [`list_runs`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge_candidates.py) |
| `POST` | `/api/v1/projects/{project_id}/knowledge/runs` | 201 | [`run_provider`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge_candidates.py) |
| `GET` | `/api/v1/projects/{project_id}/knowledge/search` | 200 | [`search`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) |
| `GET` | `/api/v1/projects/{project_id}/processes/{kind}/revisions` | 200 | [`list_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/processes.py) |
| `POST` | `/api/v1/projects/{project_id}/processes/{kind}/revisions` | 201 | [`create_revision`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/processes.py) |
| `GET` | `/api/v1/projects/{project_id}/processes/{kind}/revisions/{revision}` | 200 | [`get_revision`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/processes.py) |
| `GET` | `/api/v1/projects/{project_id}/processes/{kind}/revisions/{revision}/diagram.svg` | 200 | [`get_diagram`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/processes.py) |
| `GET` | `/api/v1/projects/{project_id}/requirements` | 200 | [`list_requirements`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/requirements` | 201 | [`create_requirement`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/requirements/{requirement_id}` | 200 | [`get_requirement`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/candidates` | 200 | [`list_candidates`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/candidates` | 201 | [`create_candidate`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/candidates/suggest` | 200 | [`suggest_candidates`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/reviews` | 200 | [`list_reviews`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/reviews` | 201 | [`create_review`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/revisions` | 200 | [`list_requirement_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `POST` | `/api/v1/projects/{project_id}/requirements/{requirement_id}/revisions` | 201 | [`revise_requirement`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/requirements.py) |
| `GET` | `/api/v1/projects/{project_id}/rubric/versions` | 200 | [`list_rubrics`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/rubric/versions` | 201 | [`revise_rubric`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/rubric/versions/{version}` | 200 | [`get_rubric`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/scenarios` | 200 | [`list_scenarios`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/scenarios.py) |
| `POST` | `/api/v1/projects/{project_id}/scenarios` | 201 | [`create_scenario`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/scenarios.py) |
| `GET` | `/api/v1/projects/{project_id}/scenarios/{scenario_id}` | 200 | [`get_scenario`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/scenarios.py) |
| `GET` | `/api/v1/projects/{project_id}/scenarios/{scenario_id}/revisions` | 200 | [`list_scenario_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/scenarios.py) |
| `POST` | `/api/v1/projects/{project_id}/scenarios/{scenario_id}/revisions` | 201 | [`revise_scenario`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/scenarios.py) |
| `GET` | `/api/v1/projects/{project_id}/scenarios/{scenario_id}/revisions/{revision}` | 200 | [`get_scenario_revision`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/scenarios.py) |
| `GET` | `/api/v1/projects/{project_id}/solutions/proposals` | 200 | [`list_proposals`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py) |
| `POST` | `/api/v1/projects/{project_id}/solutions/proposals` | 201 | [`create_proposal`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py) |
| `GET` | `/api/v1/projects/{project_id}/solutions/proposals/{proposal_id}` | 200 | [`get_proposal`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py) |
| `POST` | `/api/v1/projects/{project_id}/solutions/proposals/{proposal_id}/approve` | 201 | [`approve_proposal`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py) |
| `GET` | `/api/v1/projects/{project_id}/solutions/proposals/{proposal_id}/files/{format_name}` | 200 | [`get_file`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py) |
| `GET` | `/api/v1/projects/{project_id}/sources` | 200 | [`list_sources`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/sources` | 201 | [`create_source`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/sources/{source_id}` | 200 | [`get_source`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/sources/{source_id}/archive` | 200 | [`archive_source`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/sources/{source_id}/revisions` | 200 | [`list_source_revisions`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `POST` | `/api/v1/projects/{project_id}/sources/{source_id}/revisions` | 201 | [`revise_source`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/sources/{source_id}/revisions/{revision}` | 200 | [`get_source_revision`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/discovery.py) |
| `GET` | `/api/v1/projects/{project_id}/stakeholders` | 200 | [`list_stakeholders`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `POST` | `/api/v1/projects/{project_id}/stakeholders` | 201 | [`create_stakeholder`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `GET` | `/api/v1/projects/{project_id}/stakeholders/{stakeholder_id}` | 200 | [`get_stakeholder`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `PATCH` | `/api/v1/projects/{project_id}/stakeholders/{stakeholder_id}` | 200 | [`edit_stakeholder`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `POST` | `/api/v1/projects/{project_id}/stakeholders/{stakeholder_id}/archive` | 200 | [`archive_stakeholder`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/projects.py) |
| `GET` | `/api/v1/projects/{project_id}/traceability` | 200 | [`graph`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/traceability.py) |
| `POST` | `/api/v1/projects/{project_id}/traceability` | 201 | [`create_edge`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/traceability.py) |
| `GET` | `/api/v1/projects/{project_id}/traceability/exports` | 200 | [`list_exports`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/trace_exports.py) |
| `POST` | `/api/v1/projects/{project_id}/traceability/exports` | 201 | [`create_export`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/trace_exports.py) |
| `GET` | `/api/v1/projects/{project_id}/traceability/exports/{export_id}/file` | 200 | [`get_file`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/trace_exports.py) |
| `GET` | `/api/v1/projects/{project_id}/traceability/impact/{requirement_id}` | 200 | [`change_impact`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/traceability.py) |
| `GET` | `/api/v1/write-operations/{operation_id}` | 200 | [`get_write_operation`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/write_operations.py) |
