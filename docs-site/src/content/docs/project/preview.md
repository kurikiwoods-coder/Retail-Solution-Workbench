---
title: 预览范围、支持与许可
description: 了解支持平台、公开预览使用边界、安全报告与软件声明。
---

## 预览支持范围

RetailForge Studio 是面向零售 ERP 售前与方案设计的源码预览。早期归档使用 Retail Solution Workbench 名称。支持 Windows 11 x64、[文档指定的锁定运行时](../../start/installation/)、本地单人和回环访问。请使用可信输入。生产部署及直接暴露于公网超出支持范围。

| 环境 | 状态 |
| --- | --- |
| Windows 11 x64，使用短且可写的检出路径 | 支持的预览配置。 |
| 托管 Windows Server 应用 CI | 工程验证环境。 |
| Linux 和 WSL | 工程回归环境，超出终端用户安装支持范围。 |
| 其他平台及启用系统长路径策略的 Windows 恢复 | 终端用户支持尚未验证。 |

## 当前工作流与后续决定

预览提供已实现的调研、成熟度、适配差距、价值测算、知识库、追溯、流程、报告和解决方案工作流。[更新日志](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/CHANGELOG.zh-CN.md)记录初始公开源码和加固变更。[路线图](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/ROADMAP.zh-CN.md)记录优先事项。功能时间表及稳定发布时间尚未承诺。[提问与问题报告](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SUPPORT.zh-CN.md)

CSV-06 在隔离 LibreOffice Calc 和已测导入设置下通过。其余 15 项主动归档、DOCX/XML 及 SVG/HTML 场景尚未测试。锁定的 Windows 构建使用 OpenSSL 3.5.9。应用与文档使用的 Node.js 构建仍有厂商安全事项待解决。[预览限制、运行时与厂商来源](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/docs/security/public-preview-limitations.zh-CN.md)

## 常见问题

**需要 AI 提供方吗？** 手动调研和本地知识搜索无需配置提供方。可选工作流把符合条件的引文上下文发送到本机配置的 Ollama，并保留人工审核。

**记录存在哪里？** 应用在所选目录使用 `workbench.sqlite3`。CLI 导出经核验的备份并生成单独的 SHA-256 旁车。两份文件均需保护。

**可以分享已获批导出吗？** 仅分发你有权分享的记录。保留版本与摘要可核验原始字节。

**可用于生产或公网托管吗？** 当前范围是 Windows 11 x64 的单人回环预览。保持 API 私有并仅使用可信输入。

## 安全问题报告

如已有私下联系渠道，请向项目负责人报告。若仓库启用私密漏洞报告，可在 **Security → Advisories** 中使用。[安全策略](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SECURITY.zh-CN.md)列有联系方式。请提供受影响的版本或提交、运行时、功能与脱敏后的观察结果。请勿附带客户数据、凭据或本机路径。

## 许可和归属

项目自有源码采用 MIT，版权为 2026 kurikiwoods-coder。依赖保留其通知与归属。对于 `react-remove-scroll-bar@2.3.8` 的精确源码修订映射，仓库记录了经负责人批准的特定例外。

[MIT 许可证](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE) · [第三方通知](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/THIRD-PARTY-NOTICES.zh-CN.md) · [溯源例外](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/THIRD-PARTY-PROVENANCE-EXCEPTIONS.zh-CN.md) · [安全与运行时说明](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/SECURITY.zh-CN.md) · [文档站声明](/Retail-Solution-Workbench/licenses/README.zh-CN.txt)
