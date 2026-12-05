# 文档站开发

[English](README.md)

公开文档提供[简体中文版](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/)和[英文版](https://kurikiwoods-coder.github.io/Retail-Solution-Workbench/en/)。

Starlight 文档站有独立 npm 锁文件。应用继续使用[应用安装指南](../docs/INSTALLATION.md)中的专用运行时和依赖锁。

## 本地准备和运行

从[官方发布](https://nodejs.org/en/blog/release/v26.14.0)安装 Node.js 26.14.0 LTS 及随附的 npm 11.21.3。Windows 使用 Microsoft Edge，文档工具链也支持 Playwright 固定的 Chromium。终端用户应用支持范围仍为 Windows 11 x64。

```powershell
Set-Location docs-site
npm ci --ignore-scripts --no-audit
npm run dev
```

打开 Astro 输出的基本路径，通常为 `http://localhost:4321/Retail-Solution-Workbench/`。站点根路径显示简体中文，`/en/` 显示英文。使用非标准路径的浏览器时设置 `DOCS_BROWSER_EXECUTABLE`。Linux 文档 CI 在构建前执行 `npx --no-install playwright-core install --with-deps chromium`。

Node.js 公布了影响 26.x 的高危事项，计划于 2026 年 12 月 9 日或之后更新。已核对的 Windows 26.14.0 构建包含 OpenSSL 3.5.9。站点使用可信仓库内容生成静态文件。[Node 公告](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) · [OpenSSL 3.5 公告](https://openssl-library.org/news/vulnerabilities-3.5/)

## 校验文档变更

```powershell
$env:DOCS_PYTHON = (Resolve-Path ../.runtime/python/python.exe).Path
npm run check:reference
npm run verify
npm run check:external
```

参考校验使用空白临时数据库。浏览器校验在回环地址测试桌面与移动、两种主题、语言切换、搜索和可访问性，并拦截非同源访问。通过 `DOCS_EVIDENCE_DIR` 保存截图和报告。外链状态单独记录，项目自身链接校验本地路径。

用 `doc-plan.json` 查看覆盖、依据和页面依赖。修改后用 `npm run freshness` 找出受影响页面。复核后显式刷新中英文页面 ID，例如 `npm run freshness:refresh -- reference/api en/reference/api`。完整审阅后才使用 `--all`。API 或数据库变化时先运行 `npm run generate:reference`。图示由 `diagrams/` 下的源码在构建时渲染。[维护技能](../.agents/skills/oss-project-docs/SKILL.md) · [上游来源](upstream-skills-provenance.zh-CN.md)
