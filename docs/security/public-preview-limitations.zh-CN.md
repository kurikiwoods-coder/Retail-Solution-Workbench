简体中文 | [English](public-preview-limitations.md)

# 公开预览限制

Retail Solution Workbench 是面向零售 ERP 售前与方案设计的个人开源作品。支持一位用户在一台 Windows 11 x64 工作站上使用，界面和 API 均绑定到本机回环地址。请使用可信的本地输入，避免将 API 暴露到公共互联网，并将公开预览用于本地开发、测试和演示。生产部署超出支持范围。

## 输入与导出验证

CSV-06 在隔离的 LibreOffice Calc 24.2.7.2 中启用公式求值后通过。报告导出的 11 个受测字段均保持文本形式，算术对照被识别为公式。该结果适用于受测的导出路径和导入设置。Microsoft Excel 和其他查看器超出该次测试范围。

其他 15 项主动场景为 `NOT_RUN`：

- ZIP 提取（6 项），涵盖路径穿越、绝对路径、Windows 驱动器路径、重复项、不区分大小写的冲突及符号链接条目。
- DOCX/XML 导入（2 项），涵盖外部实体和外部文档关系。
- SVG/HTML 渲染（7 项），涵盖脚本、事件处理程序、脚本 URL、`foreignObject`、嵌入、属性处理及畸形活动标记。

这些场景的实际行为尚待主动验证。公开预览接受这一覆盖限制。

## Windows 运行时

| 用途 | 已验证版本 |
| --- | --- |
| 应用和本地构建 | CPython 3.14.10、SQLite 3.54.1、Node.js 24.23.0、pip 26.3、pnpm 12.23.0 |
| 文档构建 | Node.js 26.14.0、npm 11.21.3 |

已检查的 Python 和 Node 二进制文件报告 OpenSSL 3.5.9。OpenSSL 项目在 2026 年 12 月 1 日发布 3.5.10，修复了影响该版本的 13 项低危问题。截至 2026 年 12 月 5 日，本项目尚未验证兼容的 Windows 更新版二进制文件。Node.js 也宣布将在 2026 年 12 月 9 日或稍晚为 24.x 和 26.x 系列发布高危问题更新。在评审时，受影响的补丁版本范围及对本项目的影响仍未确定。[OpenSSL 3.5 安全公告](https://openssl-library.org/news/vulnerabilities-3.5/) · [Node.js 安全公告](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

本预览以源码形式发布。[Windows 安装指南](../INSTALLATION.zh-CN.md)说明如何安装锁定的供应商运行时。后续运行时升级需核验官方归档散列和实际加载的版本，并复跑安装、应用及文档构建回归。报告方式见[安全政策](../../SECURITY.zh-CN.md)。
