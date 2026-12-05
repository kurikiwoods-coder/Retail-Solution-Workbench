简体中文 | [English](LICENSE-COMPATIBILITY-REPORT.md)

# 项目许可兼容性审查

**获批的项目许可证** MIT，`Copyright (c) 2026 kurikiwoods-coder`，于 2026 年 12 月 5 日获批。[根许可证原文](LICENSE)适用于项目自有的原创代码。

| 审查范围 | 发现及义务 |
| --- | --- |
| 复用的源码 | 选用的 Shadcn Admin 组件、辅助代码和 CSS 保留完整的上游 MIT 声明。见[源码归属](OPEN-SOURCE-ATTRIBUTION.zh-CN.md)。 |
| 浏览器 JavaScript | 已验证的构建声明清单覆盖 43 个软件包。发布编译产物时保留生成及静态声明，包括 `class-variance-authority` 适用的 Apache-2.0 条款及 `lucide-react` 的附加图标署名。 |
| 浏览器 CSS | Tailwind CSS 与 tw-animate-css 保留上游 MIT 声明。 |
| Python API | Windows 和 Linux 锁定文件指定相同的 14 个软件包版本。所有已核验的 Windows wheel 均含许可材料。分发这些软件包时保留适用的声明和条款，包括 `opentelemetry-api` 的 Apache-2.0 和 `typing_extensions` 的 PSF-2.0。 |
| 源码参考 | Technical-Sales 为开发模式提供参考，StrictDoc 用于隔离的格式验证。公开应用不包含这些项目的代码、二进制文件或测试样例。 |
| 单独的二进制文件与工具 | 浏览器、Node.js、pnpm、Python 和原生运行时有各自的条款。发布独立运行时或二进制包之前，审查其中的内容及声明。 |

本次源码范围适用的许可及署名汇总于[第三方声明](THIRD-PARTY-NOTICES.zh-CN.md)。[溯源例外](THIRD-PARTY-PROVENANCE-EXCEPTIONS.zh-CN.md)仅适用于 `react-remove-scroll-bar@2.3.8` 尚未确定的上游 Git 提交映射。
