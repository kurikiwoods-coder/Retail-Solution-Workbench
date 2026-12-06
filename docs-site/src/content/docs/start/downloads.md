---
title: 选择 Windows 版本
description: 比较历史版与 08J 双语源码包，校验 ZIP，并隔离两版数据。
---

## 选择版本

选择 RetailForge Studio 公开预览源码包。[R8 历史下载](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/tag/r8-public-preview-2026-12-06)保留原先的归档和校验值。

<div class="feature-grid">
  <section>
    <h3>原版</h3>
    <p>适合原版工作流程，基于 <code>main</code> 合并提交 <code>07297ba</code>。</p>
    <p><a href="https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-Original-Windows-x64-07297ba.zip">下载原版 ZIP</a></p>
  </section>
  <section>
    <h3>08J 双语版</h3>
    <p>适合用英文或简体中文进行本地评估，基于 08J 合并提交 <code>2b268ec</code>。</p>
    <p><a href="https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip">下载 08J 双语版 ZIP</a></p>
  </section>
</div>

需要保留旧数据时，先读[版本对照与 08J 更新](../../project/versions/)。历史安装包的身份及原始字节仍未经核实。

## 校验安装包

| 项目 | 原版 | 08J 双语版 |
| --- | --- | --- |
| 应用版本 | `0.1.0` · 原版 `07297ba` | `0.1.0` · 08J `2b268ec` |
| 源码 | `07297ba434b305187d78757ab0103bf2b49e9de5` | `2b268ec0b51be822f051a778af0fc3104982cd29` |
| 归档 | `RetailForge-Studio-Original-Windows-x64-07297ba.zip`，1,601,406 字节 | `RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip`，1,706,720 字节 |
| 环境 | Windows 11 x64、支持 SHA3-256 的 PowerShell 7.5+，可访问锁定依赖来源 | 要求相同 |
| 初始界面语言 | 英文，可切换简体中文 | 简体中文，可切换英文 |
| 主要流程 | 项目记录、需求和报告生成 | 核心流程相同，问卷、评分、错误提示及导出的双语覆盖更广 |

两个归档均为公开预览源码包。Windows 安装脚本锁定 CPython 3.14.10、SQLite 3.54.1、Node.js 24.23.0、pip 26.3 和 pnpm 12.23.0。请使用可信输入文件，并让两个实例保持在本机回环地址。[预览范围与运行时限制](../../project/preview/)。

解压前对比所选 ZIP 的完整 SHA-256。

- **原版** `7646116f3e39a5b759bea6c4cee19f4f741c5282b2978cb54c9ac1ebf0ae5ec1`
- **08J 双语版** `1b6c10b269fbbeb7f387aef0828912a38fdc6e85ebcddc021c70d7ff355efac6`

```powershell
Get-FileHash -LiteralPath ./RetailForge-Studio-Original-Windows-x64-07297ba.zip -Algorithm SHA256
Get-FileHash -LiteralPath ./RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip -Algorithm SHA256
```

## 安装并打开所选版本

1. 将 ZIP 解压到新的可写目录。在该目录中打开 PowerShell 7.5+。
2. 按 [Windows 安装指南](../installation/) 配置固定运行时和构建应用。
3. 在各版本的解压目录中执行该版命令，使用期间保持终端运行。

原版使用端口 `8764`。

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./data-original -Port 8764
```

08J 双语版使用端口 `8765`。

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./data-08j -Port 8765
```

打开原版的本机界面 `http://127.0.0.1:8764/`，或打开 08J 的 `http://127.0.0.1:8765/`。访问同一来源的 `/api/v1/health` 并确认返回 `{"status":"ok"}`。通过工具栏切换语言，浏览器会分别记住各来源的偏好。

使用 08J 时，可以继续[零售售前示例](../../tutorial/first-workflow/)和[提供程序配置](../../reference/operations/#运行时变量)。不配置可选提供程序时，仍可手工操作和本地检索。

## 隔离数据和备份

每个版本使用自己的应用目录，显式指定不同数据目录并将备份存到不同位置。未指定路径时，两版可能使用同一个 Windows 默认数据目录。要同时运行本机进程，还应使用不同端口。请使用相应版本已核验脚本支持的配置。

升级前备份当前数据库，并保留配套的 SHA-256 旁车文件。按[恢复指南](../../guides/recovery/)使用同一版本恢复到新目录，再核查关键记录。跨版本限制见[版本对照](../../project/versions/)。检查完成前保留原件及恢复输出。

## 已核验的兼容性

两个版本使用不同的回环端口和 SQLite 数据库同时运行。上传的合成附件以 SQLite Blob 存储，并保持隔离。在一次性测试目录中，原版备份从 schema 15 前向迁移至 08J 的 schema 16，项目记录和附件字节均保留。SQLite 完整性和外键检查通过。原版拒绝反向恢复 schema 16 备份，且未创建恢复目标。两个源备份均保留原有 SHA-256。本次检查覆盖一组使用合成数据的前向迁移。本地预览的支持范围限于单用户操作和独立数据库。
