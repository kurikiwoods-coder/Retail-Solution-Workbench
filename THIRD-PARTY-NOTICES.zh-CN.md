简体中文 | [English](THIRD-PARTY-NOTICES.md)

# 第三方声明

仓库根目录的 MIT 许可证涵盖 Workbench 的项目自有代码。选用的 Shadcn Admin 源码保留上游版权和许可声明。由各自发布者分发的依赖及工具保留适用的许可条款。见[项目许可证原文](LICENSE)和[开源归属说明](OPEN-SOURCE-ATTRIBUTION.zh-CN.md)。

## 社区政策

中英文[行为准则](CODE_OF_CONDUCT.zh-CN.md)改编自 Contributor Covenant 2.1，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 许可。本项目精简了原文，按本仓库调整报告和处理方式，并提供简体中文译本。[固定版本的上游政策](https://github.com/EthicalSource/contributor_covenant/blob/8a3be1350b07f38b53bbc7073f765a48c4c53ce1/content/version/2/1/code_of_conduct.md) · [上游许可证原文](https://github.com/EthicalSource/contributor_covenant/blob/8a3be1350b07f38b53bbc7073f765a48c4c53ce1/LICENSE.md)

## 浏览器构建产物

Web 构建生成 `apps/web/dist/licenses/bundled-dependencies.md`，记录 JavaScript 包的依赖标识和随包提供的许可文本。同时，将[五份源码声明文件](apps/web/public/licenses/)逐字节复制到 `dist/licenses/`。发布编译后的 Web 产物时保留整个 `dist/licenses/` 目录。

| 源码声明 | 范围 |
| --- | --- |
| `SHADCN-ADMIN-MIT.txt` | 直接复用的 Shadcn Admin 源码。 |
| `RADIX-PRIMITIVES-MIT.txt` | Radix Primitives。为 npm 归档未单独包含许可文件的七个锁定软件包提供上游声明。 |
| `REACT-REMOVE-SCROLL-BAR-MIT.txt` | `react-remove-scroll-bar@2.3.8`。为 npm 归档未包含独立许可文件的该软件包提供上游 MIT 声明。[负责人已批准的溯源例外](THIRD-PARTY-PROVENANCE-EXCEPTIONS.zh-CN.md)记录尚未确定的确切 Git 修订。 |
| `TAILWINDCSS-MIT.txt` | Tailwind CSS 4.2.2。其 CSS 进入生产样式表。 |
| `TW-ANIMATE-CSS-MIT.txt` | tw-animate-css 1.4.0。其 CSS 进入生产样式表。 |

| 打包的 JavaScript 许可 | 核对的软件包 |
| --- | --- |
| MIT | Floating UI 的 `core` 1.8.0、`dom` 1.8.0、`react-dom` 2.1.9、`utils` 0.2.12。生成清单逐项列出 Radix Primitives 的软件包坐标。另有 `aria-hidden` 1.2.6、`clsx` 2.1.1、`get-nonce` 1.0.1、`react` 和 `react-dom` 19.2.5、`react-remove-scroll-bar` 2.3.8、`react-remove-scroll` 2.7.2、`react-style-singleton` 2.2.3、`scheduler` 0.27.0、`tailwind-merge` 3.5.0、`use-callback-ref` 1.3.3、`use-sidecar` 1.1.3。 |
| Apache-2.0 | `class-variance-authority` 0.7.1。生成的声明包含随软件包提供的许可证。 |
| ISC 与附加图标署名 | `lucide-react` 1.8.0。保留生成清单中输出的完整软件包声明，包括附加图标署名。 |
| 0BSD | `tslib` 2.9.1。 |

## Python API

公开源码以 `requirements-windows.lock` 和 `requirements-linux.lock` 锁定依赖。两个文件锁定相同的 14 个版本，并在需要时使用平台特定的 wheel 散列。Windows 上已安装的 14 个发行包都带有许可文件。重新分发已安装依赖时，保留每个发行包的许可证和适用声明。

| 许可证 | 直接依赖 | 传递依赖 |
| --- | --- | --- |
| MIT | `fastapi` 0.165.1 | `annotated-doc` 0.0.7、`annotated-types` 0.8.0、`anyio` 4.16.0、`h11` 0.16.0、`pydantic` 2.14.4、`pydantic_core` 2.50.5、`typing-inspection` 0.4.5。 |
| BSD-3-Clause | `uvicorn` 0.55.0 | `click` 8.5.1、`idna` 3.21、`starlette` 1.10.0。 |
| Apache-2.0 | | `opentelemetry-api` 1.45.3。 |
| PSF-2.0 | | `typing_extensions` 4.16.0。保留软件包中完整的许可历史。 |

使用源码时需单独安装 Python、Node.js、pnpm。可选浏览器测试还需系统浏览器。应用通过 Python 的 `sqlite3` 模块使用 SQLite。SQLite 项目将核心源码奉献给公有领域。分发方提供的运行时包和链接的原生库有各自的条款。制作二进制包或离线包时，需审查实际包含的运行时、链接库与原生库，以及工具链或浏览器文件。[SQLite 版权说明](https://sqlite.org/copyright.html)

## 构建与测试工具

Web 锁定文件包含 TypeScript、Vite、React 插件和 Tailwind 构建集成等构建及类型检查工具。浏览器测试通过独立锁定文件声明 `playwright-core` 1.65.2。按需分别安装这些工具。Tailwind 生成的 CSS 见浏览器构建产物一节。Technical-Sales 及 StrictDoc 的开发用途见归属记录。
