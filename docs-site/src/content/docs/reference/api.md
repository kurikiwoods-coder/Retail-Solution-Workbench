---
title: API 参考
description: FastAPI 路由、请求与响应模式、本机回环 HTTP 行为。
---

应用在 `/api/v1` 下注册 90 项操作。默认地址为 `http://127.0.0.1:8765`。
[OpenAPI 3.1 JSON](/Retail-Solution-Workbench/reference-files/openapi.json)由实际 FastAPI 应用离线生成。已安装应用不提供 OpenAPI、Swagger UI 或 ReDoc 路由。

## 调用本地 API

启动工作台后调用健康检查。

```powershell
Invoke-RestMethod http://127.0.0.1:8765/api/v1/health
```

响应为 `{"status":"ok"}`。支持的配置监听 `127.0.0.1`，HTTP Host 接受 `127.0.0.1` 或 `localhost`，可附有效端口。若请求提供 Origin，应用按同一回环来源校验。
API 下的 POST、PUT、PATCH、DELETE 需要 `Content-Type: application/json`。项目范围路由需要项目 ID。若模式要求 `revision`，应使用正在编辑记录的修订号。

本地应用不提供用户账户、API 令牌或角色访问控制。报告或提案审批中的评审人是操作人员填写的工作流记录。
[服务入口](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [请求中间件与异常处理](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py)

## 请求与响应模式

OpenAPI 下载列出已注册路由的类型、参数、状态和模式信息。客户、项目、干系人响应有具体的 Pydantic 模型。其他处理函数返回普通 `dict` 或 `list[dict]` 时，模式只能描述为对象或数组。字段与依赖状态的业务规则请查端点和核心函数。自定义校验规则会在运行时执行，例如提案只能选择一个选项，生成的字段模式无法单独表达。

知识上传端点读取有界 JSON 流，以 `DocumentInput` 或 `DocumentRevisionInput` 校验。新文档提供 `title`、`file_name`、`file_base64`，可选布尔值 `provider_eligible` 默认为 false。修订还需提供 `revision`。使用可信 TXT、Markdown 或 DOCX，解码文件上限 2 MiB。
生成的 OpenAPI 补注 FastAPI 无法直接推导的上传模式、媒体类型和全局响应规则。
[上传处理](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py) · [知识校验](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/knowledge.py) · [提案校验](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/solutions.py)

| 文件响应 | 运行时媒体类型 |
| --- | --- |
| 报告导出 | `text/csv`、`text/markdown`、`text/html` |
| 追溯导出 | 扩展名为 `.sdoc` 的 `text/plain` 附件 |
| 流程图 | `image/svg+xml` |
| 提案文件 | DOCX、`text/html` 或 `image/svg+xml` |

## 文档语言

创建报告草稿或提案草稿时，可以设置 `Accept-Language: zh-CN` 或 `Accept-Language: en-US`，指定系统生成的标题和标签使用的语言。没有可用的语言偏好时，草稿沿用旧版的英文默认值。审批沿用草稿语言。下载返回相应版本已保存的字节。

中文报告 CSV 含 UTF-8 字节顺序标记（BOM）。两种语言的 CSV 表头均为 `section,field,value`。用户填写的说明及引用的来源摘录等输入保留原文。

## 写入回执

POST 和 PATCH 路由接受可选的 `Write-Operation-ID` 标头，其值为 UUIDv4。服务端将该标识绑定到 HTTP 方法、路径、原始请求体和影响操作的实际设置。适用的设置包括所选的报告或提案草稿语言、提供方语言和旧版项目创建 ID。

响应丢失时，可用 `GET /api/v1/write-operations/{operation_id}` 确认结果。存在回执时返回 `state`、`resource_id` 和 `revision`，后两个字段可以为 null。找不到回执时返回 404。首次查询返回 404 时，原请求仍可能在处理中。

再次发送相同标识和请求时，已提交的写入返回 HTTP 409 和 `operation_committed`，结果未定的提供方请求返回 HTTP 409 和 `operation_pending`。将该标识用于不同请求时返回 HTTP 409 和 `operation_conflict`。决定后续操作前先检查回执和当前记录。结果未定的提供方请求无法安全地使用同一标识重发。

[写入回执处理函数](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/write_operations.py)

## 错误

中间件与异常处理使用下列结构。

```json
{"error":{"code":"invalid_request","message":"一个或多个请求字段无效。"}}
```

服务端按请求读取 `Accept-Language` 并考虑其权重。请求没有可用的语言偏好时，本地化错误默认使用简体中文，并带有 `Content-Language` 和 `Vary: Accept-Language` 响应标头。应用逻辑应使用稳定的 `error.code`，将 `error.message` 用于显示。

| HTTP 状态 | 代码或来源 | 含义 |
| --- | --- | --- |
| 400 | `invalid_host`、`incomplete_request` | Host 校验失败或缓冲请求体不完整。 |
| 403 | `invalid_origin` | 提供的 Origin 未通过同源校验。 |
| 404 | `not_found` | 记录或 API 路由不存在。 |
| 405 | `method_not_allowed` | 路由不支持该 HTTP 方法。 |
| 409 | 领域专用 `RecordConflict.code` | 修订或工作流状态约束阻止操作。 |
| 413 | `request_too_large`、`http_error` | 超过普通请求体上限或知识上传上限。 |
| 415 | `unsupported_media_type` | API 写操作缺少唯一的 JSON Content-Type 标头。 |
| 422 | `invalid_request`、`invalid_knowledge_input` | 请求体、路径、查询或知识输入的校验失败。 |
| 500 | `database_error` | 已处理的 SQLite 错误。 |
| 503 | `database_busy` | SQLite 报告忙或锁定，响应含 `Retry-After: 2`。 |

按操作发生的领域冲突请查对应路由实现及测试。OpenAPI 描述生成的成功模式与通用 HTTP 防护。领域冲突、数据库异常和未处理错误由运行时决定。

## 端点索引

| 方法 | 路径 | 成功状态 | 处理函数 |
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
