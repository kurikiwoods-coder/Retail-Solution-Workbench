简体中文 | [English](SECURITY.md)

# 安全政策

## 支持的版本

0.1.0 公开源码预览覆盖文档中说明的 Windows 11 x64 单用户回环配置。请使用可信的本地输入。CSV-06 在隔离的 LibreOffice Calc 中按记录的设置通过测试。其他十五项涉及归档、DOCX/XML 与 SVG/HTML 的主动测试仍待验证。准确的验证范围、支持的使用方式和运行时说明见[公开预览限制](docs/security/public-preview-limitations.zh-CN.md)。

## Windows 运行时风险

[安装指南](docs/INSTALLATION.zh-CN.md)说明支持的配置。[运行时锁定清单](scripts/windows-runtime.lock.json)固定 CPython 3.14.10 和 Node.js 24.23.0。已核验的两个 Windows 构建均加载 OpenSSL 3.5.9。OpenSSL 项目发布了适用于 3.5.0 至 3.5.9 的 13 项低危公告，并于 2026 年 12 月 1 日发布 3.5.10。截至 2026 年 12 月 5 日，本项目对两个锁定解释器均尚未验证包含修复的兼容 Windows 软件包。[OpenSSL 3.5 安全公告](https://openssl-library.org/news/vulnerabilities-3.5/)

Node.js 于 2026 年 12 月 2 日另行公告了 24.x 系列的一项高危问题，当时计划于 2026 年 12 月 9 日或稍晚发布更新。截至 2026 年 12 月 5 日，受影响的补丁版本及该问题是否适用于此预览仍未确定。Node 用于前端构建和测试。安装后的应用由 Python 进程在普通回环 HTTP 上提供构建后的前端和 API。[Node.js 安全公告](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases)

## 报告漏洞

仓库的安全页面如果提供 **Report a vulnerability** 入口，请通过该入口报告。也可通过现有私密渠道联系项目负责人。没有私密渠道时，可以在 GitHub 议题中询问安全联系人，请勿附带漏洞细节。漏洞细节应留在私密渠道，避免发布到公开议题、讨论或 PR。普通安装与操作问题见[使用支持](SUPPORT.zh-CN.md)。

报告请附候选版本或提交号、Windows 和运行时版本、受影响的功能、实际观察到的影响及清理后的相关日志。请省略凭据、客户数据、个人路径和数据库内容。负责人可以在私下确认报告，协调修复并商定披露时间。

请将数据库和备份存放在私密目录。用可信输入进行本地演示。仅在获准共享相关项目文档时才配置模型服务。
