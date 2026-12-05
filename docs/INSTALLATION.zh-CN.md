简体中文 | [English](INSTALLATION.md)

# 安装与恢复

## Windows

使用 Windows 11 x64 和支持 SHA3-256 的 PowerShell 7.5 或更高版本，并选取可写的源码目录。在 PowerShell 中进入源码根目录并运行：

~~~powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
~~~

安装脚本将工具存放在 `.runtime/` 下，并按 `scripts/windows-runtime.lock.json` 验证归档文件散列。脚本按 `requirements-windows.lock` 的版本和 SHA-256 安装 Python wheel，然后按锁定文件安装前端依赖并调用 Vite 构建。可用 `./scripts/setup-windows.ps1 -RuntimeOnly` 单独准备经过验证的运行时，再安装依赖。

在浏览器打开 `http://127.0.0.1:8765/`。启动会应用编号迁移，并在所选数据目录中创建 `workbench.sqlite3`。未明确选择数据目录时，Windows 默认使用 `%LOCALAPPDATA%\RetailSolutionWorkbench`。

## 环境变量

`.env.example` 记录进程变量。需要时在 shell 中显式设置。

| 变量 | 用途 |
| --- | --- |
| `RETAIL_WORKBENCH_DATA_DIR` | CLI 未显式指定数据目录时使用的数据库目录。 |
| `RETAIL_WORKBENCH_JSON_BODY_LIMIT_BYTES` | 普通写入请求体的正整数上限，单位为字节，默认 8,388,608。文档上传有单独的 2 MiB 上限。 |
| `RETAIL_WORKBENCH_PROVIDER` | 手工流程和本地搜索保持为空。`fixture` 为合成测试模式。`ollama` 使用另外配置的本地服务。 |
| `RETAIL_WORKBENCH_PROVIDER_MODEL` | 可选本地 Ollama 模式要求指定的模型名称。 |

## 备份与恢复

~~~powershell
$python = './.runtime/python/python.exe'
& $python -B -m apps.api check --data-dir ./workbench-data
& $python -B -m apps.api backup --data-dir ./workbench-data --destination ./backups/demo.sqlite3
& $python -B -m apps.api restore --source ./backups/demo.sqlite3 --data-dir ./restored-demo
& $python -B -m apps.api check --data-dir ./restored-demo
~~~

请将 SQLite 备份及生成的 `.sha256` 旁车文件放在一起。每次备份用新文件名，恢复用新数据目录。恢复会核对散列、迁移恢复副本并报告完整性和外键检查结果，然后发布到目标目录。用恢复目录启动应用后进行检查。

已验证的公开安装范围为 Windows 11 x64。请像净机安装验证时一样使用路径较短的可写目录。此前在 Windows 上将系统长路径策略保持禁用时，用恢复工具验证过深层目标路径。长路径策略启用时的恢复尚未测试。Ubuntu/WSL 用于工程回归，超出本预览的安装支持范围。

## 故障排查

- 如果默认 Windows PowerShell 无法验证 SHA3-256，请使用 `pwsh`。先解决安装错误，再启动应用。
- 如果端口 8765 已被占用，请选择其他空闲的本地端口并打开对应的回环地址。
- 如果可以访问 `/api/v1/health` 而应用界面不可用，请检查 `apps/web/dist` 是否存在，然后重新运行安装以构建界面。
- 如果恢复失败，请检查源文件与旁车是否匹配，并使用一个尚不存在的数据目录。
