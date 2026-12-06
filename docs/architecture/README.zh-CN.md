# RetailForge Studio 架构导览

简体中文 · [English](README.md)

RetailForge Studio 作为本地单用户应用运行。代码职责见[现有架构总览](../ARCHITECTURE.zh-CN.md)。下列图示对应已核验版本的运行方式。

| 主题 | 架构依据 |
| --- | --- |
| 系统与运行时 | [容器图](../../docs-site/diagrams/zh/containers.mmd)涵盖浏览器、一个 Python 进程和 SQLite。FastAPI 通过同一个回环来源提供已构建的 React 和 TypeScript 界面及 JSON API。 |
| 数据流 | [数据生命周期](../../docs-site/diagrams/zh/data-lifecycle.mmd)跟踪溯源证据进入需求、评审、情景和审批版本的过程。 |
| 模块关系 | [后端组件图](../../docs-site/diagrams/zh/backend-components.mmd)说明业务逻辑与持久化边界。配置及 HTTP 入口位于 `apps/api/`。 |
| Windows 启动 | [安装脚本](../../scripts/setup-windows.ps1)配置固定版本依赖并构建前端。[启动脚本](../../scripts/start-windows.ps1)在启动 Python 进程之前选择本地数据目录及回环端口。 |
| 数据存储 | [数据库参考](../../docs-site/src/content/docs/reference/database.md)记录版本化 SQLite 表。各版本的 schema 见[版本对照](../../docs-site/src/content/docs/project/versions.md)。 |
| 导出 | [审批序列](../../docs-site/diagrams/zh/output-approval.mmd)展示已评审版本、摘要与生成文件的关系。[导入和导出图](../../docs-site/diagrams/zh/import-export.mmd)展示文件边界。 |
| 备份与恢复 | [恢复序列](../../docs-site/diagrams/zh/backup-restore.mmd)说明快照、SHA-256 旁车、临时恢复步骤与最终目标。并行运行时使用独立的数据目录和端口。 |
| 安全边界 | 遵守[预览限制](../security/public-preview-limitations.zh-CN.md)。仅使用可信文件，保持回环访问，仅在允许与外部提供程序分享数据时配置它。 |

命令、测试方式和前置条件见 [Windows 安装指南](../INSTALLATION.zh-CN.md)和[开发指南](../../DEVELOPMENT.zh-CN.md)。
