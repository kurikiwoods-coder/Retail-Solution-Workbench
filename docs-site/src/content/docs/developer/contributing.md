---
title: 开发与贡献
description: 配置工程环境，了解仓库结构，并用一次性数据测试变更。
---

先阅读[贡献流程](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CONTRIBUTING.zh-CN.md)、[开发命令](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/DEVELOPMENT.zh-CN.md)和[行为准则](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CODE_OF_CONDUCT.zh-CN.md)。

## 开发环境

在 Windows 11 x64 上完成[锁定的应用安装](../../start/installation/)。在短路径下构建和测试，为合成数据准备单独的一次性目录。应用与文档工具分别使用各自的锁文件。

| 路径 | 职责 |
| --- | --- |
| `apps/web/` | React、TypeScript 路由、表单、语言、可访问性和类型化 HTTP 客户端。 |
| `apps/api/` | FastAPI 应用装配、配置、路由和本地 CLI。 |
| `core/` | 领域校验、事务、修订、搜索、工件生成和备份。 |
| `migrations/` | 编号 SQLite 迁移。 |
| `tests/` | 后端回归与本机 API、浏览器测试。 |
| `scripts/` | Windows 运行时安装、启动及本地归档工具。 |
| `docs-site/` | 文档应用、页面、参考产物和质量检查。 |

## 修改后端、前端或模式

保持输入校验和持久化与路由契约、受影响的界面表单一致。后端使用锁定 Python。单独运行前端命令前，将锁定 Node 的路径加到当前 PowerShell 的 PATH，并使用锁定的 pnpm。

```powershell
$python = './.runtime/python/python.exe'
& $python -B -m unittest discover -s tests -v

$lock = Get-Content -Raw -LiteralPath ./scripts/windows-runtime.lock.json | ConvertFrom-Json
$runtime = (Resolve-Path -LiteralPath ./.runtime).Path
$node = Join-Path $runtime "node-v$($lock.node.version)-win-x64"
$env:PATH = "$node;$env:PATH"
$pnpm = Join-Path $runtime "pnpm-$($lock.pnpm.version)/package/pnpm.exe"
& $pnpm --dir apps/web run typecheck
& $pnpm --dir apps/web run build
```

模式变更使用下一编号迁移，用一次性数据验证全新初始化、升级、数据保留、完整性、外键、备份和恢复。底层依据变化时更新数据库参考和 ERD。

## 测试完整工作流

按独立 npm 锁文件安装浏览器测试依赖并使用本机 Edge。运行回环测试前先构建前端，每个 runner 使用新的证据目录。

- 合成 Fixture A 验证调研、成熟度、适配差距、财务计算及报告。
- 合成 Fixture B 验证流程修订、提案审批、下载与恢复。
- 报告实际执行的范围，注明不可运行的测试与环境限制。

Windows 应用 CI 安装锁定的运行时和依赖，执行后端功能、浏览器、前端类型与构建，并验证两套合成数据。文档工作流独立运行文档检查。具体命令见仓库脚本。

## 随变更更新证据和文档

涉及公开行为、工作流、API、数据库、配置、安装或安全时，按项目文档技能进行影响评估。更新受影响的中英文页面、示意图和证据链接，重新生成相关引用并检查构建产物。提交说明包含验证步骤、迁移或兼容性影响，以及仍待验证的声明。

[贡献指南](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CONTRIBUTING.zh-CN.md) · [浏览器测试](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/README.zh-CN.md) · [Windows CI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/.github/workflows/windows-ci.yml) · [Fixture B 命令](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_m08_solutions.py)
