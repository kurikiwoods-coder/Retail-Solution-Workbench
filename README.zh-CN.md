简体中文 | [English](README.md)

[原始应用源码（main 分支）](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main) · [08J 双语应用源码](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/feature/08j-bilingual-erp)

![RetailForge 模块化 F 标志](docs/assets/brand/retailforge-icon.svg)

# RetailForge Studio

**从复杂业务到工程化解决方案。**

RetailForge Studio 是面向零售 ERP 售前与方案工程的开源本地工作台。将调研证据关联到业务需求、适配差距决策、流程设计和经过评审的解决方案建议书。

**公开预览。** 支持 Windows 11 x64 上的单用户本地运行。请使用可信输入文件，并让应用保持在本机回环地址。

## 下载

选择一个已核验的 RetailForge Studio Windows 源码包。

- [**下载原版 ZIP**](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-Original-Windows-x64-07297ba.zip) · 源码 `07297ba`。
- [**下载 08J 双语版 ZIP**](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/download/retailforge-public-preview-2026-12-06/RetailForge-Studio-08J-Bilingual-Windows-x64-2b268ec.zip) · 源码 `2b268ec`。

| 公开预览源码包 | SHA-256 |
| --- | --- |
| 原版 | `7646116f3e39a5b759bea6c4cee19f4f741c5282b2978cb54c9ac1ebf0ae5ec1` |
| 08J 双语版 | `1b6c10b269fbbeb7f387aef0828912a38fdc6e85ebcddc021c70d7ff355efac6` |

[R8 历史下载](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases/tag/r8-public-preview-2026-12-06)继续提供原先的归档和 SHA-256。

[下载中心](docs-site/src/content/docs/start/downloads.md) · [版本对照](docs-site/src/content/docs/project/versions.md) · [Windows 安装](docs-site/src/content/docs/start/installation.md) · [GitHub Releases](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/releases)

[快速开始](#快速开始) · [教程](#教程) · [项目文档](#项目文档) · [预览限制](#安全与已知限制)

[![main 分支的 Windows CI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml/badge.svg?branch=main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/actions/workflows/windows-ci.yml)
[![MIT 许可证](https://img.shields.io/github/license/kurikiwoods-coder/Retail-Solution-Workbench)](LICENSE)

## 应用截图

[![RetailForge Studio 项目工作区，展示合成零售数据](docs-site/public/product/retailforge/dashboard-zh.webp)](docs-site/public/product/retailforge/dashboard-zh.webp)

截图来自 Windows 11 上 Microsoft Edge 中运行的 RetailForge Studio，使用合成零售数据。[创建项目](docs-site/public/product/retailforge/project-creation.webp) · [需求与追溯](docs-site/public/product/retailforge/requirements.webp) · [适配差距评审](docs-site/public/product/retailforge/fit-gap.webp) · [流程设计](docs-site/public/product/retailforge/process-design.webp) · [方案评审](docs-site/public/product/retailforge/solution-design.webp) · [报告导出](docs-site/public/product/retailforge/report-export.webp) · [英文工作区](docs-site/public/product/retailforge/dashboard-en.webp)

[浏览 R8 应用截图](docs/SCREENSHOT-INVENTORY.zh-CN.md) · [打开七秒 R8 门店收货演示 GIF](docs/screenshots/workbench-process-demo.gif)

## 项目简介

RetailForge Studio 支持在同一台工作站上进行零售 ERP 售前与方案设计。早期公开版本使用 Retail Solution Workbench 名称。

## 项目用途

零售项目中的调研证据、需求、成本和决策通常分散在多个文件中。工作台将这些记录关联起来，让评审人员能追溯评估使用的证据、选择能力的依据，以及报告或解决方案建议书采用的修订版本。本项目为个人开源项目，目前以源码预览形式提供。

## 适用人群

零售 ERP 售前顾问、业务分析师与解决方案架构师可以使用工作台整理巡店记录、干系人访谈和试点决策。

## 核心功能

- **项目范围。** 管理客户、干系人、门店范围和假设。
- **调研与知识。** 保存来源和证据，导入可信文档并检索本地引用。
- **评估与需求。** 按带版本的标准评估成熟度，核对覆盖率并追踪需求修订和依赖。
- **适配差距。** 对照需求评估候选产品能力，记录分类和评审决策。
- **财务情景。** 比较总拥有成本（TCO）、收益、投资回报率（ROI）和投资回收期。
- **设计与产物。** 保存 AS-IS 与 TO-BE 流程修订，批准解决方案建议书和报告，并下载带版本的产物。
- **恢复。** 用 CLI 核验本地 SQLite 备份并恢复到新目录。

## 系统架构

**本地请求链路** · 浏览器界面 → 本机回环 FastAPI → Python 领域服务 → SQLite

Vite 构建的界面和 JSON API 共用本地 HTTP 源。领域服务在将记录、证据、附件和产物写入 SQLite 前，校验项目范围及固定引用的修订。标准手工流程使用这些本地组件。可选的 Ollama 集成使用单独配置的本地端点。[仓库架构](docs/ARCHITECTURE.zh-CN.md) · [架构指南](docs-site/src/content/docs/architecture/system.md) · [系统上下文图源](docs-site/diagrams/zh/system-context.mmd)

## 业务流程

建立 **Northstar Market** 客户以及**门店收货试点**项目。登记一场关于到货差异的虚构访谈，完成零售业务成熟度评分，并将同一份证据关联到库存需求。评审一项示例能力，对比试点成本与收益，保存当前及建议的流程修订。根据经评审的输入批准解决方案建议书和报告，然后下载批准后的产物。

## 技术栈

| 范围 | 技术 |
| --- | --- |
| 前端 | React、TypeScript、Vite |
| 后端与 CLI | FastAPI、Python |
| 数据存储 | SQLite 与编号迁移 |
| 文档 | Astro、Starlight、Mermaid |
| 浏览器检查 | Microsoft Edge、Playwright |

## 版本对照

| 范围 | 原版 | 08J 双语版 |
| --- | --- | --- |
| 界面语言 | 默认英文，可切换简体中文 | 默认简体中文，中英文覆盖更广 |
| 业务流程 | 调研、需求、适配差距、财务情景、流程设计和经评审的导出 | 保留核心流程，扩大问卷、评分、错误提示和导出的双语覆盖 |
| R8 备份数据结构 | SQLite schema 15 | SQLite schema 16 |

[比较两版功能与源代码参考](docs-site/src/content/docs/project/versions.md)。

## 安装

使用 Windows 11 x64 和支持 SHA3-256 的 PowerShell 7.5 或更高版本。在[下载中心](docs-site/src/content/docs/start/downloads.md)选择版本并校验 SHA-256，再解压到路径较短且可写的目录，也可检出该版的确切应用源码。在该目录运行安装脚本。

~~~powershell
./scripts/setup-windows.ps1
~~~

安装会核验锁定的运行时、安装固定版本的依赖并构建前端。没有已验证缓存时，首次安装需访问官方软件包来源。[Windows 安装、配置与故障排查](docs-site/src/content/docs/start/installation.md)

## 快速开始

安装完成后，在源码目录启动应用。

~~~powershell
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
~~~

用 Edge 打开 [http://127.0.0.1:8765/](http://127.0.0.1:8765/)，并保持 PowerShell 运行。首次启动会应用迁移，并在指定数据目录创建 `workbench.sqlite3`。跟做[首个售前项目教程](#教程)，使用合成数据创建项目。

## 备份与恢复

请将 SQLite 备份和 SHA-256 旁车文件一并保留。恢复时使用新目录，核对关键记录后再采用恢复副本。R8 跨版本测试验证了用合成数据将原版备份迁移到 08J。08J 到原版的恢复不受支持。两版并行时，应分别指定数据目录、备份位置和端口。[恢复指南](docs-site/src/content/docs/guides/recovery.md)

## 项目文档

文档站已发布到 GitHub Pages，提供[简体中文版](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/)和[英文版](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/en/)。也可[阅读文档源文件](docs-site/src/content/docs/)或[在本地构建站点](docs-site/README.zh-CN.md)。

## 教程

- [首个零售售前项目](docs-site/src/content/docs/tutorial/first-workflow.md) · [业务成熟度评估](docs-site/src/content/docs/tutorial/maturity-assessment.md)
- [需求与追溯](docs-site/src/content/docs/tutorial/requirements.md) · [适配差距评估](docs-site/src/content/docs/tutorial/fit-gap.md)
- [财务评估](docs-site/src/content/docs/tutorial/financial-evaluation.md) · [解决方案建议书](docs-site/src/content/docs/tutorial/solution-proposal.md)
- [报告导出](docs-site/src/content/docs/tutorial/report-export.md) · [备份与恢复](docs-site/src/content/docs/tutorial/backup-recovery.md)

## API 与数据库参考

[FastAPI 操作与数据结构](docs-site/src/content/docs/reference/api.md) · [SQLite 数据结构、关系与迁移](docs-site/src/content/docs/reference/database.md) · [配置、CLI 与导出格式](docs-site/src/content/docs/reference/operations.md)

## 安全与已知限制

预览支持在 Windows 11 x64 上使用可信输入，供单用户在本机回环地址运行。请勿用于生产环境或将 API 暴露到公共互联网。部分主动安全场景尚未测试。请妥善保管数据库与备份，查阅运行时风险披露，并在依赖备份前验证能否恢复。[安全政策与 Windows 运行时风险说明](SECURITY.zh-CN.md) · [公开预览范围](docs-site/src/content/docs/project/preview.md)

## 路线图

项目持续跟踪文档发布、本地安装和恢复、运行时维护与可复现问题。维护者评审优先级后再安排工作。[路线图](ROADMAP.zh-CN.md) · [更新日志](CHANGELOG.zh-CN.md)

## 开发与测试

从目标应用版本的源码分支开始开发。现有检查覆盖 Python 后端测试、TypeScript、前端生产构建以及使用合成输入的浏览器工作流。文档站检查双语路由、链接、搜索和渲染后的无障碍表现。[开发环境与测试命令](DEVELOPMENT.zh-CN.md) · [浏览器工作流检查](tests/browser/README.zh-CN.md)

## 参与贡献

请使用目的明确的分支及合成输入。提交 PR 时提供可复现的验证证据，并更新受影响的中英文文档。[贡献指南](CONTRIBUTING.zh-CN.md) · [开发指南](DEVELOPMENT.zh-CN.md) · [使用支持](SUPPORT.zh-CN.md) · [文档维护技能](.agents/skills/oss-project-docs/SKILL.md)

## 许可证

工作台的项目自有代码采用 [MIT 许可证](LICENSE)，版权为 2026 kurikiwoods-coder。第三方组件和改编材料遵循各自适用的条款。[第三方声明](THIRD-PARTY-NOTICES.zh-CN.md) · [溯源例外](THIRD-PARTY-PROVENANCE-EXCEPTIONS.zh-CN.md)

## 致谢

文档使用 Astro Starlight 与 Mermaid，并遵循 Diátaxis 方法。项目展示参考了 agent-docs、doc-superpowers 的工作流及 Best-README-Template 的结构思路。社区政策改编自 Contributor Covenant 2.1。[文档溯源](docs-site/upstream-skills-provenance.zh-CN.md) · [开源归属说明](OPEN-SOURCE-ATTRIBUTION.zh-CN.md)
