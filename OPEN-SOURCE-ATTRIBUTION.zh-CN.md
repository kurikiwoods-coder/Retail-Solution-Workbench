简体中文 | [English](OPEN-SOURCE-ATTRIBUTION.md)

# 开源归属说明

仓库根目录的 MIT 许可证涵盖 Workbench 原创代码，版权为 Copyright (c) 2026 kurikiwoods-coder。各复用组件保留其原有版权和许可条款。见[项目许可证原文](LICENSE)和[第三方声明](THIRD-PARTY-NOTICES.zh-CN.md)。

## Shadcn Admin

Retail Solution Workbench 包含 [Shadcn Admin](https://github.com/satnaing/shadcn-admin/tree/de00d9aecf83d50a2aba9770fdf25c4811b39281) 中采用 MIT 许可证的部分源码，版权为 © 2024 Sat Naing。[上游完整声明](apps/web/public/licenses/SHADCN-ADMIN-MIT.txt)随源码提供，并随 Web 构建产物输出。

| `apps/web/` 下的源码 | 用途及改动 |
| --- | --- |
| `src/components/ui/{button,dialog,label,sheet,table,tooltip}.tsx` | 复制到界面和响应式导航中使用的基础组件。 |
| `src/components/ui/input.tsx` | 调整为使用 Workbench 的控件边框颜色。 |
| `src/components/ui/sidebar.tsx` | 调整为支持对话框标签本地化和偏好设置存储。移除了未使用的分隔符及骨架屏依赖。 |
| `src/hooks/use-mobile.tsx`、`src/lib/utils.ts` | 复制响应式行为和 CSS 类名合并辅助函数。 |
| `src/styles/theme.css`、`src/styles/index.css` | 复制主题配色并调整 CSS 入口。 |

## 参考与格式验证

| 项目与修订 | 用途 |
| --- | --- |
| [Technical-Sales](https://github.com/ksannedhi/Technical-Sales/tree/fd1d688c68ca65796a244da5e792443e69ece13b)，MIT，版权为 © 2025 Kalyan Sannedhi | 在可行性评审中参考其工作流和提取模式。发布的应用使用 Workbench 自有代码，不包含 Technical-Sales 的代码、演示数据及依赖。 |
| [StrictDoc](https://github.com/strictdoc-project/strictdoc/tree/d848699563bd8b0ae19fbf7c14f645354045ad43)，Apache-2.0，含 NOTICE | 在开发中用于隔离的格式验证。Workbench 自行实现单向 SDoc 导出。公开源码不包含 StrictDoc 的代码、二进制文件、测试渲染产物及第三方测试样例。 |

应用依赖和声明位置见[第三方声明](THIRD-PARTY-NOTICES.zh-CN.md)。
