简体中文 | [English](DEVELOPMENT.md)

# 开发指南

请使用 Windows 11 x64，选取路径较短、可写的检出目录，并使用支持 SHA3-256 的 PowerShell 7.5 或更高版本。应用和文档站有各自的工具链和锁定文件。[Windows 安装指南](docs/INSTALLATION.zh-CN.md)说明应用运行时、本地数据目录和恢复命令。[文档指南](docs-site/README.zh-CN.md)说明 Astro 和 Starlight 工具链。

## 构建和检查应用

在仓库根目录操作。安装脚本会安装锁定的运行时和依赖，并构建前端。

~~~powershell
./scripts/setup-windows.ps1

$lock = Get-Content -Raw -LiteralPath ./scripts/windows-runtime.lock.json | ConvertFrom-Json
$runtime = (Resolve-Path -LiteralPath ./.runtime).Path
$python = Join-Path $runtime 'python/python.exe'
$node = Join-Path $runtime "node-v$($lock.node.version)-win-x64"
$pnpm = Join-Path $runtime "pnpm-$($lock.pnpm.version)/package/pnpm.exe"
$env:PATH = "$node;$env:PATH"

& $python -B -m unittest discover -s tests -v
& $pnpm --dir apps/web run typecheck
& $pnpm --dir apps/web run build
~~~

手动检查时，用可丢弃的数据目录启动应用，并在浏览器中打开对应的本机回环地址。

~~~powershell
./scripts/start-windows.ps1 -DataDir ./scratch/local-preview -Port 8765
~~~

- 流程变更需运行相关后端测试和对应的 [Edge 浏览器检查](tests/browser/README.zh-CN.md)。
- 使用合成 Fixture A 验证成熟度、适配差距、价值测算和报告导出。使用 Fixture B 验证流程修订、建议书审批、下载与恢复。每次运行使用新的工作目录和证据目录。
- 数据库模式变更需增加下一个编号的迁移，并测试全新初始化、升级、数据保留、外键、SQLite 完整性、备份与恢复。源依据变更时更新数据库参考和 ERD。

~~~powershell
$fixtureRoot = Join-Path './scratch' ([guid]::NewGuid().ToString('N'))
& $python -B tests/test_m08_solutions.py --work "$fixtureRoot/fixture-b" --evidence "$fixtureRoot/evidence"
~~~

[Windows CI 工作流](.github/workflows/windows-ci.yml)定义选取的后端功能测试、固定版本的类型检查和构建、浏览器检查及合成测试样例。Python、TypeScript 和 Markdown 应沿用相邻代码的风格。验证变更影响的接口契约、界面集成及持久化数据。

## 验证文档

配置锁定的工具链和浏览器后，在 `docs-site/` 下运行：

~~~powershell
$env:DOCS_PYTHON = (Resolve-Path ../.runtime/python/python.exe).Path
npm run check:reference
npm run verify
~~~

参考资料检查对照应用接口与迁移生成的文件。文档门禁检查格式、时效、构建产物内的链接、图示以及选定的桌面及移动浏览器流程。请在两种主题下检查视觉变更。结合[仓库技能](.agents/skills/oss-project-docs/SKILL.md)和 [DocPlan](docs-site/doc-plan.json)复核源依据，仅更新受影响的内容。

## 版本管理与发布审批

将拟发布变更写入[更新日志](CHANGELOG.zh-CN.md)的**尚未发布**部分。使用相关软件包或 API 声明的版本，版本调整应与负责人协调。PR 中应说明兼容性或迁移影响。当前的 0.1.0 元数据标识源码预览，项目尚无稳定版本标签。

授权发行或部署 Pages 前，负责人会核对准确的提交号、测试证据、更新日志、运行时风险披露和分发范围。Pages 工作流单独手动运行。已验证范围见[公开预览限制](docs/security/public-preview-limitations.zh-CN.md)。
