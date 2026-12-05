简体中文 | [English](CONTRIBUTING.md)

# 参与贡献

可复现的缺陷和会改变项目范围的提议请提交 [GitHub 议题](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/issues/new/choose)。安装与操作问题请参阅[使用支持](SUPPORT.zh-CN.md)，疑似漏洞请遵循[安全政策](SECURITY.zh-CN.md)。

## 准备变更

1. 从适合该变更的分支起步。命名示例包括 `docs/clarify-restore`、`fix/report-export` 和 `feat/workflow-name`。
2. 按[锁定版本的开发配置](DEVELOPMENT.zh-CN.md)准备环境。使用合成示例和可丢弃的数据目录。客户记录、令牌、本地配置、数据库副本和生成产物应留在提交之外。
3. 控制变更范围。遵循相邻文件的代码风格，保持迁移有序编号。修改复用代码时保留上游署名。
4. 提交标题使用简短的动词短语和类型前缀，例如 `docs: clarify the restore check` 或 `fix: retain the selected report revision`。

## 创建拉取请求

说明变更涉及的流程或问题、范围以及评审者可复现的内容。请附命令与实际结果，界面变化时可附合成数据截图。说明对 API、数据库模式、依赖、安装、数据处理或兼容性的影响。

用[文档维护技能](.agents/skills/oss-project-docs/SKILL.md)和 DocPlan 检查文档影响。更新相关的指南、示例、引用、图示和翻译，然后执行[文档指南](docs-site/README.zh-CN.md)中的检查。提请评审前先审阅差异，并在 PR 中注明未验证的场景。

合并前须由维护者评审。文档 PR 可以先以草稿状态收集证据。验证、版本管理和发布准备见[开发指南](DEVELOPMENT.zh-CN.md)，参与规范见[行为准则](CODE_OF_CONDUCT.zh-CN.md)。
