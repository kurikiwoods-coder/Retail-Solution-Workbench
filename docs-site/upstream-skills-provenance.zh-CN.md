# 文档工作流的上游研究

[English](upstream-skills-provenance.md)

工作台文档技能、DocPlan 模式、工作流文件及维护说明由项目编写。以下项目用于参考设计。其文件、模板、脚本、技能正文和随附资源均未纳入工作台仓库。

| 项目及已审阅的提交 | 证据路径 | 已审阅提交的许可及归属 | 参考方法 |
| --- | --- | --- | --- |
| [Agentic Awesome Skills](https://github.com/sickn33/agentic-awesome-skills/tree/298b56af1b9af6a1bfb274ee0c7e92d8c95e1eb9) | `LICENSE`、`LICENSE-CONTENT`、`docs/sources/sources.md`、`skills/documentation/SKILL.md`、`skills/docs-architect/SKILL.md`、`skills/openapi-spec-generation/SKILL.md`、`skills/c4-context/SKILL.md`、`skills/c4-container/SKILL.md`、`skills/c4-component/SKILL.md`、`skills/readme/SKILL.md`、`skills/tutorial-engineer/SKILL.md` | 代码与工具采用 MIT（© 2026 Antigravity User）。原创文字内容采用 CC BY 4.0。引入的组件可能具有其他权利人和声明。 | 选择文档类型前，审阅项目证据、读者和范围。 |
| [agent-docs](https://github.com/garygentry/agent-docs/tree/75766440a68c87f0c4e999edf6c4283d9edcbbf0) | `skills/content-architect/references/docplan.schema.json`、`skills/doc-site/references/core.md`、`skills/doc-site/references/drift-guard.md`、`skills/diagram-generator/SKILL.md`、`skills/docs-helper/references/style-guide.md`、`skills/readme-author/references/update-policy.md`、`adapters/codex/skills/` | MIT（© 2026 Gary Gentry）。 | 渲染前规划页面与源码依据。站点、验证和代理工作流各有独立入口。 |
| [doc-superpowers](https://github.com/woodrowpearson/doc-superpowers/tree/7ccdfca0496a0e0cfccfb208e1afc52083edccae) | `skills/doc-superpowers/SKILL.md`、`references/doc-spec.md`、`references/release.md`、`references/tool-mappings.md`、`.codex/INSTALL.md`、`scripts/hooks/ci/doc-superpowers-steps/freshness-check.sh` | MIT（© 2026 Woodrow Pearson）。 | 将审阅限定于变化涉及的证据，比对源文件指纹，在审阅后刷新基线。 |
| [Best-README-Template](https://github.com/othneildrew/Best-README-Template/tree/fc444eb7b04b2e4863f6080b1507a219e95103fa) | `README.md`、`BLANK_README.md`、`LICENSE.txt` | The Unlicense。 | 以项目定位、截图、安装、使用、贡献和许可证组织仓库入口。 |
| [Diátaxis](https://github.com/evildmp/diataxis-documentation-framework/tree/957c09ca40b4a1edc23874f713e01937d50d54d5) | `source/index.rst`、四种文档模式、`LICENSE.rst` | CC BY-SA 4.0（Daniele Procida）。 | 按四种写作用途设计文档信息架构。 |
| [Mermaid](https://github.com/mermaid-js/mermaid/tree/9667c1be1b0735890aa3d2663b4bc3a9cd5be613) | `LICENSE`、发布标签 `mermaid@12.4.1` 及锁文件中的完整性值 | MIT（© 2014–2022 Knut Sveidqvist）。 | 使用现有锁定工具渲染项目编写的图源。见 [Mermaid 许可声明](public/licenses/MERMAID-MIT.txt)。 |
| [Astro Starlight](https://github.com/withastro/starlight/tree/054c13be8ab1d987d2d404716cc02f3e533a6a6e) | 发布标签 `@astrojs/starlight@0.43.2`、安装包中的国际化配置模式、原生语言选择器及 Pagefind 集成 | MIT（© 2023 Astro contributors），已在锁定的软件包中核实。 | 使用现有 Starlight 集成，在根路径配置中文、在 `/en/` 配置英文。 |

展示文档的后续审阅以 `content-architect`、`readme-author`、`diagram-generator` 和 `docs-helper` 的 Codex 版本作为参考流程。项目的本地文档工作流也参考了 `doc-superpowers` 的审计、PR 审阅、更新、图示、同步和发布流程。使用项目工作流无需上游安装程序、钩子或可选 MCP 服务。

**改动与上游材料** 无。上游链接注明研究出处。本次参考未复用源文件，因此没有下游声明义务。站点安装的依赖各自适用相应许可和归属声明。

项目本地技能遵循 [Agent Skills 格式](https://agentskills.io/specification)和 [Codex 仓库技能发现约定](https://developers.openai.com/codex/skills)。
