# Bilingual documentation maintenance

## English

Use the complete [planning and verification](planning-and-verification.md) and [maintenance and release](maintenance-and-release.md) procedures for the selected action.

1. Use Git changes and `docs-site/doc-plan.json` to identify affected documentation. Review application code, tests, OpenAPI and migrations for the affected facts.
2. Edit the Chinese source under `docs-site/src/content/docs/` and its equivalent under `en/`. Match information structure, commands, numerical examples, implementation limits, and evidence. Keep the live UI's button text and retain identifiers unchanged. Use the site glossary to resolve terms.
3. Translate diagram labels while keeping their technical structure and stable identifiers. Regenerate API and database references from their shared sources. Update both README or governance counterparts when affected.
4. Run the repository's reference, freshness, site and browser checks. Explain semantic equivalence based on content review. Missing translations and unverified behavior must be reported explicitly.

## 简体中文

根据所选动作查阅完整的[规划与核验](planning-and-verification.zh-CN.md)及[维护与发布材料](maintenance-and-release.zh-CN.md)。

1. 查阅 Git 差异和 `docs-site/doc-plan.json`，找出受影响文档。用应用源码、测试、OpenAPI 与迁移核实受影响的事实。
2. 成对修改 `docs-site/src/content/docs/` 下的中文页与 `en/` 下的英文页。对齐章节、命令、数值示例、实现限制与依据。沿用实际界面标签及原技术标识，使用站点术语表。
3. 翻译图示标签，保持技术结构和稳定标识。根据共用数据源重新生成 API 与数据库参考。涉及 README 或治理说明时同步修改两种语言。
4. 运行仓库的参考、时效、站点和浏览器检查。依据内容审阅说明语义是否等同，明确记录缺译和未验证行为。
