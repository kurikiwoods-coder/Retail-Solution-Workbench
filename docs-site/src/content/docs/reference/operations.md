---
title: 配置、命令行与格式
description: 查阅运行时变量、本地数据操作、输出格式和常见 HTTP 错误。
---

## 运行时变量

启动前在 PowerShell 进程内设置。根目录的 `.env.example` 提供配置示例。

| 变量 | 默认值与作用 |
| --- | --- |
| `RETAIL_WORKBENCH_DATA_DIR` | CLI 未提供 `--data-dir` 时选定数据库目录。Windows 默认值为 `%LOCALAPPDATA%\RetailSolutionWorkbench`。 |
| `RETAIL_WORKBENCH_JSON_BODY_LIMIT_BYTES` | `8388608`（8 MiB），普通 API 写入的字节上限，须为正整数。 |
| `RETAIL_WORKBENCH_PROVIDER` | 默认为空。`fixture` 选择合成测试输出。`ollama` 使用另行配置的回环服务。 |
| `RETAIL_WORKBENCH_PROVIDER_MODEL` | 默认为空。Ollama 模式下填受支持的模型名。 |

文档创建和修订使用单独的 JSON 上传路径和 base64 输入，解码文件上限为 2 MiB。提供方只接收符合条件的指定引文上下文。手动流程和本地搜索无需配置提供方。

## 数据库 CLI

使用 Windows 安装提供的 Python。四个子命令均接受 `--data-dir PATH` 和 `--locale {zh-CN,en-US}`。语言选项用于工作台操作错误，默认为 `zh-CN`。

| 命令 | 参数与作用 |
| --- | --- |
| `python -m apps.api serve` | `--port PORT` 默认 8765，有效范围 1–65535。可选 `--web-dir PATH` 更改已构建的界面目录。进程监听 `127.0.0.1`。 |
| `python -m apps.api check` | 报告选定数据库的 SQLite 模式、完整性与外键状态。 |
| `python -m apps.api backup` | 需要 `--destination FILE`。写入已核验的数据库快照和 `.sha256` 旁车。 |
| `python -m apps.api restore` | 需要 `--source FILE` 和相邻旁车。将核验并迁移后的副本写入新目标数据目录。 |

成功检查输出包含 `schema_version`、`integrity`、`foreign_keys` 的 JSON。备份另有 `sha256`，恢复另有 `source_sha256`。失败时 CLI 退出码为 1。[完整 Windows 命令](../../guides/recovery/)

## 导入和导出格式

| 操作 | 支持格式 |
| --- | --- |
| 知识上传 | 可信纯文本、Markdown 和 DOCX。 |
| 报告导出 | CSV、Markdown 和 HTML。 |
| 追溯快照 | SDoc（`RSW-SDOC-1` 格式）。 |
| 流程预览或下载 | 已保存的 AS-IS 或 TO-BE 修订的 SVG。 |
| 解决方案提案 | DOCX、HTML、AS-IS SVG 和 TO-BE SVG。 |
| 数据库备份 | SQLite 快照和单独的 SHA-256 旁车。数据库含已上传的知识附件和存储的版本化输出字节。外部文件和已下载副本另行保存。 |

报告和提案下载与版本绑定。工件元数据提供字节数和摘要时请保留。[主动内容与电子表格验证限制](../../project/preview/)

## HTTP 错误

通常返回包含 `code` 和 `message` 的 `error` 对象，领域冲突可携带专用错误码。发送 `Accept-Language: en-US` 可请求英文错误消息。语言协商与默认值见 API 参考。

写入中断时，可使用操作标识查询回执。先核对此次写入和相关记录，再重试。标头、状态和错误码见 [API 写入回执](../api/#写入回执)。

| 状态 | 含义与处理 |
| --- | --- |
| 400 | 回环 Host 无效或请求体传输不完整。检查本地地址或重试。 |
| 403 | 所提供的 Origin 与工作台来源不匹配。通过同源本地界面使用。 |
| 404 | 路由或项目范围内的记录不存在。检查当前项目和标识。 |
| 405 | 端点不支持该方法。查看 API 参考。 |
| 409 | 当前记录或其他校验边界与操作冲突。查看领域错误码并刷新输入。 |
| 413 | 写入超过适用的请求体上限。使用支持的大小及格式。 |
| 415 | API 写入需声明 `application/json`。 |
| 422 | 请求字段或文档输入未通过校验。修正后重新提交。 |
| 500 | SQLite 内部错误。保留数据库，私下处理诊断信息。 |
| 503 | 存储可能暂时繁忙或界面未构建。查看响应，数据库锁定响应包括 `Retry-After`。 |

[运行时设置](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/config.py) · [CLI 解析器](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [HTTP 边界](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py) · [文档上传校验](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/knowledge.py)
