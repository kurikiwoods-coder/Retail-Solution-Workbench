---
title: 在 Windows 安装
description: 安装锁定版本的 Workbench 运行时，选择本地数据目录并首次启动。
---

应用预览支持 Windows 11 x64，面向工作站上的单个本地用户。请使用支持 SHA3-256 的 PowerShell 7.5 或更高版本，将源码放在路径较短且可写的目录中。仅使用可信的本地文件，并将数据库保存在私有位置。

## 安装与启动

1. 在 **PowerShell 7**（`pwsh`）中进入源码根目录。
2. 运行安装脚本。它按 Windows 运行时锁定清单验证下载文件，安装带散列锁定的 Python 依赖和按 pnpm 锁文件固定的前端依赖，再构建 Vite 应用。没有已验证缓存时，首次安装需访问官方软件包源。
3. 首次启动时为工作台指定单独的数据目录。

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
```

在 Microsoft Edge 中打开 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)。应用运行期间请保留 PowerShell 窗口。首次启动会应用编号数据库迁移，并在指定目录中创建 `workbench.sqlite3`。

| 应用工具 | 锁定版本 |
| --- | --- |
| CPython | 3.14.10 |
| SQLite | 3.54.1 |
| Node.js | 24.23.0 |
| pip | 26.3 |
| pnpm | 12.23.0 |

这些应用工具位于 `.runtime/`。可以用 `./scripts/setup-windows.ps1 -RuntimeOnly` 单独准备已验证的运行时。

## 选择数据目录

显式指定的 `-DataDir` 优先于环境变量。未设置它或 `RETAIL_WORKBENCH_DATA_DIR` 时，Windows 默认使用 `%LOCALAPPDATA%\RetailSolutionWorkbench`。教程无需配置可选模型服务。变量见[运维参考](../../reference/operations/)。锁定版本适用现有运行时安全披露。

## 检查首次启动

工作台首次使用简体中文。可以在工具栏的语言选择器中切换到英文。再次访问同一地址时，浏览器会沿用已保存的选择。

浏览器应显示**概览**。如果端口已占用，请用空闲的 `-Port` 重新启动，并打开对应的回环地址。若[健康检查](http://127.0.0.1:8765/api/v1/health)返回 `{"status":"ok"}` 但界面没有显示，请检查 `apps/web/dist`，并重新运行安装脚本以构建界面。若旧版 Windows PowerShell 无法校验 SHA3-256，请用受支持的 `pwsh` 运行脚本。

下一步是[完成首个零售售前项目](../../tutorial/first-workflow/)。

参考：[运行时锁定清单](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/scripts/windows-runtime.lock.json) · [启动脚本](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/scripts/start-windows.ps1) · [仓库安装指南](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/docs/INSTALLATION.md) · [安全与运行时风险说明](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SECURITY.zh-CN.md)。
