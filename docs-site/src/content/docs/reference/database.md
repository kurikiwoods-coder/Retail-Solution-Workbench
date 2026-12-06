---
title: 数据库模式
description: 迁移后的 SQLite 数据字典、声明关系及恢复机制。
---

工作台使用私有 SQLite 文件 `workbench.sqlite3`。迁移后模式版本为 16，SQLite 应用 ID 为 `0x52535742`。
[生成的模式目录](/Retail-Solution-Workbench/reference-files/sqlite-schema.json)列出字段类型、允许空值、默认值、主键顺序、外键字段与操作、索引元数据和模式对象的源 SQL。目录由实际迁移器在空白临时库运行后生成。

## 数据字典

下表列出工作区实体和视图。下载目录还逐一列出每列及 SQLite 内部 FTS 影子表。主键列的 `pk` 从 1 起表示其在组合键中的位置。重要 CHECK 条件、延迟约束、部分索引和表达式索引、视图及触发器均以 SQL 记录在 `catalog` 中。用应用和 CLI 管理数据生命周期。

| 对象 | 类型 | 按序列出的主键字段 | 声明的外键目标 |
| --- | --- | --- | --- |
| `assessment_evidence` | table | `project_id`, `assessment_id`, `revision`, `question_id`, `evidence_id` | `assessment_revisions`, `evidence_snippets` |
| `assessment_revisions` | table | `project_id`, `assessment_id`, `revision` | `assessments`, `rubric_versions` |
| `assessments` | table | `project_id`, `id` | `assessment_revisions`, `projects` |
| `capabilities` | table | `project_id`, `id` | `capability_revisions`, `projects` |
| `capability_revisions` | table | `project_id`, `capability_id`, `revision` | `capabilities`, `source_revisions` |
| `customers` | table | `id` | — |
| `evidence_snippets` | table | `project_id`, `id` | `source_revisions` |
| `fit_gap_candidates` | table | `project_id`, `id` | `capability_revisions`, `requirement_revisions` |
| `fit_gap_invalidations` | table | `project_id`, `review_id` | `fit_gap_reviews` |
| `fit_gap_review_candidates` | table | `project_id`, `review_id`, `candidate_id` | `fit_gap_candidates`, `fit_gap_reviews` |
| `fit_gap_review_capabilities` | view | — | — |
| `fit_gap_review_evidence` | view | — | — |
| `fit_gap_reviews` | table | `project_id`, `id` | `fit_gap_reviews`, `requirement_revisions` |
| `knowledge_attachments` | table | `project_id`, `source_revision_id` | `source_revisions` |
| `knowledge_candidate_reviews` | table | `project_id`, `candidate_id` | `knowledge_candidates` |
| `knowledge_candidates` | table | `project_id`, `id` | `capability_revisions`, `knowledge_chunks`, `knowledge_runs` |
| `knowledge_chunks` | table | `row_id` | `knowledge_attachments` |
| `knowledge_fts` | virtual | — | — |
| `knowledge_runs` | table | `project_id`, `id` | `projects`, `requirement_revisions` |
| `process_revision_evidence` | table | `project_id`, `kind`, `process_revision`, `evidence_id` | `evidence_snippets`, `process_revisions` |
| `process_revision_requirements` | table | `project_id`, `kind`, `process_revision`, `requirement_id` | `process_revisions`, `requirement_revisions` |
| `process_revisions` | table | `project_id`, `kind`, `revision` | `projects` |
| `projects` | table | `id` | `customers` |
| `report_exports` | table | `project_id`, `id` | `assessment_revisions`, `projects`, `scenario_revisions` |
| `report_files` | table | `project_id`, `export_id`, `format` | `report_exports` |
| `requirement_evidence` | table | `project_id`, `requirement_id`, `requirement_revision`, `evidence_id` | `evidence_snippets`, `requirement_revisions` |
| `requirement_revisions` | table | `project_id`, `requirement_id`, `revision` | `requirements`, `stakeholders` |
| `requirements` | table | `project_id`, `id` | `projects`, `requirement_revisions` |
| `rubric_versions` | table | `project_id`, `version` | `projects` |
| `scenario_revisions` | table | `project_id`, `scenario_id`, `revision` | `scenarios` |
| `scenarios` | table | `project_id`, `id` | `projects` |
| `solution_proposal_files` | table | `project_id`, `proposal_id`, `format` | `solution_proposals` |
| `solution_proposals` | table | `project_id`, `id` | `process_revisions`, `projects`, `solution_proposals` |
| `source_revisions` | table | `project_id`, `id` | `sources`, `stakeholders` |
| `sources` | table | `project_id`, `id` | `projects`, `source_revisions` |
| `stakeholders` | table | `project_id`, `id` | `projects` |
| `trace_edge_state` | view | — | — |
| `trace_edges` | table | `project_id`, `id` | `projects`, `requirement_revisions` |
| `trace_exports` | table | `project_id`, `id` | `projects` |
| `trace_requirement_state` | view | — | — |
| `write_operations` | table | `id` | — |

## 实体关系图

[打开完整 ERD](/Retail-Solution-Workbench/diagrams/zh/database-erd.svg)。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/database-erd.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/database-erd.svg" alt="SQLite 实体关系图，显示表、按序主键和外键引用" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/database-erd-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/database-erd-dark.svg" alt="SQLite 实体关系图，显示表、按序主键和外键引用" loading="lazy"></a>
</span>

连线来自 SQLite 声明的外键。复合外键标签按子列顺序显示。乌鸦脚区分无条件唯一与可重复的子引用。模式目录也记录有条件的唯一性。子外键列允许为空时，父记录可选。虚线代表子表主键以外的引用。外键操作和 DDL 见模式目录。图中省略视图和 FTS 影子表。

## 重要约束

- 客户和项目含可编辑记录及修订号。自 0008 迁移起，调研来源、评估、需求和能力的头记录链接到具体修订。约束延迟校验，允许同一事务写入两行。
- 适配差距评审有唯一序列，每个前序只允许唯一后继。触发器拒绝更新或删除评审记录。追溯边钉住所指向的两个需求修订，并拒绝自引用。
- 搜索使用基于 `unicode61` 的 FTS5 虚拟表 `knowledge_fts`。应用按文段行 ID 写入 FTS 并以该 ID 检索连接。此关联由应用代码维护，未声明为外键。
- 报告与提案文件表存储格式、内容及 SHA-256。提案快照为有效 JSON，固定 AS-IS 和 TO-BE 修订，草稿与已批准行适用不同的字段约束。触发器保护已保存的提案与文件记录免于原地修改。
- 0016 迁移新增 `write_operations`。回执记录操作 UUID、请求指纹、状态以及可选的结果标识和修订号。回执不保存请求体或完整响应。最终回执与相应业务变更一起提交。调用提供方的操作也可能在外部调用结束前已提交 `pending` 回执。
[需求修订迁移](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0008_revision_heads.sql) · [提案迁移](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0015_solution_proposals.sql)

## 迁移历史

迁移器要求编号连续，每项结束时设置 `user_version`，并核对应用标识与外键。迁移 0008 重建四张头表，期间短暂切换外键执行并在完成前检查外键一致性。后续连接正常启用外键。生成器在空白迁移库核验版本、完整性、外键和关系元数据。
[迁移实现](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py)

- [`0001_projects.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0001_projects.sql)
- [`0002_project_revision.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0002_project_revision.sql)
- [`0003_customer_and_project_scope.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0003_customer_and_project_scope.sql)
- [`0004_discovery_and_maturity.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0004_discovery_and_maturity.sql)
- [`0005_requirements_and_fit_gap.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0005_requirements_and_fit_gap.sql)
- [`0006_value_scenarios.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0006_value_scenarios.sql)
- [`0007_reports.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0007_reports.sql)
- [`0008_revision_heads.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0008_revision_heads.sql)
- [`0009_fit_gap_review_sequence.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0009_fit_gap_review_sequence.sql)
- [`0010_traceability.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0010_traceability.sql)
- [`0011_trace_exports.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0011_trace_exports.sql)
- [`0012_knowledge.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0012_knowledge.sql)
- [`0013_knowledge_candidates.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0013_knowledge_candidates.sql)
- [`0014_processes.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0014_processes.sql)
- [`0015_solution_proposals.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0015_solution_proposals.sql)
- [`0016_write_operations.sql`](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/migrations/0016_write_operations.sql)

## 备份与恢复

CLI 使用 SQLite 在线快照，检查快照后先发布 SHA-256 旁车，再发布备份数据库。两份文件均禁止覆盖。恢复需要新数据目录。命令验证旁车及摘要，检查库、应用待执行的迁移，再次核验后写出恢复文件。由调用方决定何时切换应用的数据目录。
[备份与恢复实现](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py)
