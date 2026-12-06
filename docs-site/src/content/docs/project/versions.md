---
title: 版本对照与 08J 更新
description: 对比旧版公开源码与 08J 双语预览，了解已经核实的行为变化。
---

## 选择版本

有新双语评估需求时选择 08J。若需继续使用旧版，请保留现有安装和数据目录。R8 历史归档分别来自原版提交 `4b05ecd54c0f2` 和 08J 提交 `d918efde0910`。

| 项目 | 原版 | 08J 双语版 |
| --- | --- | --- |
| 当前下载包源码 | [`07297ba434b3`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/07297ba434b305187d78757ab0103bf2b49e9de5)，分支 `main` | [`2b268ec0b51b`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/2b268ec0b51be822f051a778af0fc3104982cd29)，分支 `feature/08j-bilingual-erp` |
| 安装包 | 已核验的 Windows 原版源码归档 | 已核验的 Windows 08J 双语版源码归档 |
| Windows 工具 | 源码锁定 CPython 3.14.10、SQLite 3.54.1、Node.js 24.23.0 和 pnpm 12.23.0 | 安装已核验相同的运行时锁定版本 |
| 界面语言 | 默认英文，可切换简体中文并保存在浏览器 | 新偏好默认为简体中文，业务流程的本地化覆盖更广 |
| 问卷 | 题库版本、评分与覆盖率 | 系统管理的问卷文本双语展示，保留历史题库修订及用户录入的证据 |
| API 与 CLI | 先前的错误消息及接口契约 | 错误消息按语言选择，API 字段和状态码保持稳定。CLI 操作错误支持语言参数 |
| 可选 AI | 本地提供程序、引用与人工审查 | 已支持的候选生成指令按请求语言调整，保留原始摘录与人工审查 |
| 交付物 | 版本化报表和方案 | 报表与方案的输出语言可选。格式见[技术参考](../../reference/operations/) |
| 备份和数据 | SQLite 模式 15，历史源码包含本地备份和恢复 | SQLite 模式 16，新增写入回执并加固备份暂存、校验与恢复 |

## 08J 的主要变化

- **界面和问卷。** 08J 沿用早期的语言切换功能，并补齐系统管理的题库文本。用顶部工具栏切换语言，再打开历史评估检查保留的题库版本。见[成熟度教程](../../tutorial/maturity-assessment/)。
- **API 和保存结果。** 08J 支持选择错误语言，还可在响应未确认时查询写入回执。重试前在工作台检查已保存结果。
- **候选建议。** 配置可选本地提供程序后，已支持的候选生成指令使用请求语言。评审者结合原文引用判断需求或 Fit-Gap 候选。见[工作台操作](../../guides/workbench/)。
- **输出。** 创建时选择文档语言。已批准报表提供 Markdown、HTML、CSV，方案提供 DOCX、HTML 和保存的流程 SVG。见[报表导出](../../tutorial/report-export/)与[方案](../../tutorial/solution-proposal/)教程。
- **可靠性。** 08J 加固了待处理表单写入、未确认结果恢复和备份临时流程。评估版本时保留备份与校验旁车，并参考[恢复指南](../../guides/recovery/)。

## 安装和验证

用[下载中心](../../start/downloads/)校验所选版本。两版已在不同端口和独立数据目录中同时运行。请始终分开应用目录、数据目录和备份。

将原版的合成数据备份恢复到 08J 时，SQLite 模式从 15 迁移到 16，项目记录和附件字节保持一致，完整性与外键检查通过。原版拒绝恢复 08J 的模式 16 备份，保留原输入且未创建目标目录。

迁移前先保存原版的 SQLite 快照和 SHA-256 旁车，再把副本恢复到新的目录并核对自己的关键记录。回退时使用原版及其备份。两版共用一个数据库不在支持范围内。

[预览边界](../preview/)适用于本地运行。办公软件直接打开 CSV 时可能推断列类型。请按 UTF-8 导入 CSV，将标识符列设为文本。此预览未提供原生 XLSX。

## 各版本参考文件

[原版 API 参考](../../reference/api/) · [原版数据库参考](../../reference/database/)

以下快照由 [08J 源码提交 `d918efde0910`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/d918efde0910d8b1e5ba27e9a055bb6242222c10) 生成并独立核验。

- [08J OpenAPI JSON，90 个操作](../../reference-files/openapi-08j.json)
- [08J SQLite 模式 JSON，版本 16](../../reference-files/sqlite-schema-08j.json)

08J 实现细节见[模式 16 迁移](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/d918efde0910d8b1e5ba27e9a055bb6242222c10/migrations/0016_write_operations.sql)、[评分标准文案](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/d918efde0910d8b1e5ba27e9a055bb6242222c10/core/maturity_text.json)和[安装与恢复步骤](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/d918efde0910d8b1e5ba27e9a055bb6242222c10/docs/INSTALLATION.zh-CN.md)。
