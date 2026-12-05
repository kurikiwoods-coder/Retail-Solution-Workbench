---
title: 架构决策
description: 阅读本地运行、SQLite、版本化证据及经评审导出的决策记录。
---

这些记录概述公开预览源码可证实的实现选型。

## ADR 001 · 单用户本地运行

**状态** 已在公开预览中实现。

**背景** 操作人员在一台 Windows 工作站使用工作台。安装后的界面与本地 API 需要一致的访问来源。

**决策** 在同一个 Python 进程中通过 HTTP 回环地址交付编译后的前端和 FastAPI 路由。API 检查本地 Host 和传入的 Origin，对非安全 API 方法要求 JSON，并为分发的响应设置内容安全策略。

**影响** 通过同一个本地 URL 使用应用。工作台的信任边界包括一名本地用户及可信输入。面向网络的部署和多用户身份管理超出支持范围。

实现依据：[回环 CLI](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [HTTP 规则](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py)。

## ADR 002 · 支持事务迁移的 SQLite 存储

**状态** 已在公开预览中实现。

**背景** 项目在本机保存范围、证据、版本历史、衍生记录以及导出成果。

**决策** 将数据持久化到本地 SQLite 数据库，通过编号迁移演进模式。在恢复过程中执行外键和完整性校验。以 FTS5 检索知识来源中已建立索引的文本分块。

**影响** 数据库文件与经校验的备份都承载私有工作成果，须作为敏感文件处理。相关模式更改应同时更新迁移及备份恢复测试。

实现依据：[迁移工具](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [知识全文检索模式](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql) · [备份实现](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py)。

## ADR 003 · 引用固定修订并经人工批准的成果

**状态** 已在公开预览中实现。

**背景** 评审人需要确定建议或报告使用了哪些证据和计算结果。

**决策** 生成成果时引用明确的输入修订与证据，批准前判断当前输入是否仍符合草稿。将批准保存为一个成果版本，并记录评审人元数据及文件摘要。

**影响** 输入的新修订可能使待批准的草稿过期。用户审阅变化后重新创建草稿，过去导出的文件字节仍关联对应的历史版本。

实现依据：[报告流程](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/reports.py) · [提案流程](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/solutions.py) · [审批回归](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m08-approval.mjs)。
