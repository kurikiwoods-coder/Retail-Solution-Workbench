---
title: 系统架构与流程
description: 了解本地系统边界、运行容器、后端组件、售前工作流程及 SQLite 恢复。
---

选择图像可打开 SVG，放大阅读标签。

## C4 系统上下文

零售解决方案顾问在一台工作站使用 Workbench。标准人工工作流程的数据保存在本地 SQLite 数据库。可选的 Ollama 集成需要单独配置回环服务，默认关闭。导出文件与数据库备份由操作人员保存在本机。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/system-context.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/system-context.svg" alt="系统上下文显示一名操作人员、本地工作台、可选的本地 Ollama 和私有文件" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/system-context-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/system-context-dark.svg" alt="系统上下文显示一名操作人员、本地工作台、可选的本地 Ollama 和私有文件" loading="lazy"></a>
</span>

*C4 上下文图。虚线仅在配置符合条件的服务流程后启用。*

## C4 运行容器

安装后的应用由同一个 Python 进程提供 Vite 构建的 React 界面和 FastAPI JSON 路由。浏览器和 API 共享 HTTP 回环来源。FastAPI 调用领域模块，并使用 SQLite 持久化应用数据。图中以不同节点标明相关入口和进程边界。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/containers.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/containers.svg" alt="浏览器从单一回环 Python 进程请求界面资源和 JSON，由 SQLite 提供数据存储" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/containers-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/containers-dark.svg" alt="浏览器从单一回环 Python 进程请求界面资源和 JSON，由 SQLite 提供数据存储" loading="lazy"></a>
</span>

*C4 容器图。构建后的前端为静态内容，由提供 API 的同一进程交付。*

## 后端组件与本地存储

API 实施本地 Host、Origin 与 JSON 请求体规则。各模块路由调用领域服务，服务在持久化前校验项目范围与修订。搜索使用项目数据和 FTS5。渲染器从结构化记录生成成果文件。CLI 负责备份、恢复及检查。知识附件的原始字节由 SQLite 保存，并通过项目与来源修订定位。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/backend-components.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/backend-components.svg" alt="FastAPI 边界与路由将请求交给领域服务、渲染器和数据库事务" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/backend-components-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/backend-components-dark.svg" alt="FastAPI 边界与路由将请求交给领域服务、渲染器和数据库事务" loading="lazy"></a>
</span>

*C4 组件图。工作流逻辑及数据库操作运行在 Python 应用内。参见 [SQLite 参考及实体关系图](../../reference/database/)。*

## 工作流时序

调研过程生成关联到来源修订的证据。工作台保存评估与需求修订。适配差距和财务计算为评审与报告提供输入。已保存的流程修订和固定引用为提案提供输入。批准操作复核草稿并保存其批准版本。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/workflow-sequence.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/workflow-sequence.svg" alt="顾问保存证据、需求、决策及流程，创建草稿并批准当前版本" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/workflow-sequence-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/workflow-sequence-dark.svg" alt="顾问保存证据、需求、决策及流程，创建草稿并批准当前版本" loading="lazy"></a>
</span>

*工作流时序图展示保存与审批的边界。*

## 备份与恢复

CLI 使用 SQLite 备份 API 生成源数据库快照，检查快照后连同摘要写出。恢复时读取旁车，检查临时副本，应用迁移，检查结果，然后写入新的数据目录。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/backup-restore.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/backup-restore.svg" alt="SQLite 备份生成快照及旁车，恢复在写入目标前核验临时副本" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/backup-restore-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/backup-restore-dark.svg" alt="SQLite 备份生成快照及旁车，恢复在写入目标前核验临时副本" loading="lazy"></a>
</span>

*备份与恢复时序图。源数据库与恢复后的数据库各自存放。*

## 数据生命周期

来源及其修订产生证据与后续业务决策。输出版本持续关联其输入状态和文件摘要。更新输入可能使旧草稿过期，审批前需重新生成。实际表、键与关系以迁移为准。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/data-lifecycle.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/data-lifecycle.svg" alt="来源修订关联证据与业务记录，后者为草稿和批准的导出版本提供输入" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/data-lifecycle-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/data-lifecycle-dark.svg" alt="来源修订关联证据与业务记录，后者为草稿和批准的导出版本提供输入" loading="lazy"></a>
</span>

*数据生命周期图展示工作成果及其依赖。*

## 零售售前工作成果

项目将调研与证据关联到成熟度答案及需求。适配差距决策记录评审使用的需求及能力。财务测算与评估修订为报告提供输入，需求和流程修订支持提案选项。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/retail-presales.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/retail-presales.svg" alt="调研为成熟度和需求提供输入，适配差距、财务测算及流程修订为评审后的报告或提案提供输入" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/retail-presales-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/retail-presales-dark.svg" alt="调研为成熟度和需求提供输入，适配差距、财务测算及流程修订为评审后的报告或提案提供输入" loading="lazy"></a>
</span>

*参见[首个零售售前项目](../../tutorial/first-workflow/)与[计算方法](../../explanation/methods/)。*

## 成熟度评估

评估引用具体量表版本。只有数字答案参与加权得分。覆盖率计算中，未知项计入适用题数，不适用项不计入分母。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/maturity-assessment.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/maturity-assessment.svg" alt="量表和证据为评估修订中的数字得分和已回答题数占适用题数的比例提供输入" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/maturity-assessment-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/maturity-assessment-dark.svg" alt="量表和证据为评估修订中的数字得分和已回答题数占适用题数的比例提供输入" loading="lazy"></a>
</span>

*成熟度结果保留量表、证据关系、答案和得分。参见[成熟度评估教程](../../tutorial/maturity-assessment/)。*

## 需求追溯与适配差距

追溯关系和候选项评审引用具体需求修订。当已引用的输入变化时，已评审决定可能过期。矩阵根据当前记录计算分类和覆盖率。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/requirements-fit-gap.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/requirements-fit-gap.svg" alt="证据支持具有修订、追溯关系及候选项评审的需求，过期评审使有效分类变为未知" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/requirements-fit-gap-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/requirements-fit-gap-dark.svg" alt="证据支持具有修订、追溯关系及候选项评审的需求，过期评审使有效分类变为未知" loading="lazy"></a>
</span>

*参见[需求追溯](../../tutorial/requirements/)与[适配差距评审](../../tutorial/fit-gap/)教程。*

## 总拥有成本、投资回报率与回收期

财务测算在同一时间范围内比较成本和收益。应用使用年度净现金流计算回收期，库存资金释放可选，且在投资回报率之外单独展示。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/financial-evaluation.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/financial-evaluation.svg" alt="共同测算假设为成本收益汇总、投资回报率与年度现金流回收期提供输入，库存资金释放单列" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/financial-evaluation-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/financial-evaluation-dark.svg" alt="共同测算假设为成本收益汇总、投资回报率与年度现金流回收期提供输入，库存资金释放单列" loading="lazy"></a>
</span>

*参见[财务评估教程](../../tutorial/financial-evaluation/)中的测算金额和预期结果。*

## 项目范围内的 API 写入

图中展示常规项目范围内的 JSON 写入。通过 HTTP 规则和请求校验后，路由调用领域服务。领域服务保存数据之前检查项目与记录引用。

当请求携带写入操作标识时，最终回执与业务变更在同一事务提交，以便在响应中断后核查结果。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/api-request.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/api-request.svg" alt="React 界面向 FastAPI 提交 JSON，经领域服务将项目记录持久化至 SQLite" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/api-request-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/api-request-dark.svg" alt="React 界面向 FastAPI 提交 JSON，经领域服务将项目记录持久化至 SQLite" loading="lazy"></a>
</span>

*参见 [API 参考](../../reference/api/)及其中的模块状态规则。*

## 可信输入与导出

知识工作流提取支持的文本，保存本地文档修订与可搜索的分块。所选引文可用作项目证据。报告和提案各自由选定记录生成，支持评审并按相应格式下载。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/import-export.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/import-export.svg" alt="可信本地文档文本形成来源修订和引文，选定的项目证据为经评审的成果提供输入" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/import-export-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/import-export-dark.svg" alt="可信本地文档文本形成来源修订和引文，选定的项目证据为经评审的成果提供输入" loading="lazy"></a>
</span>

*参见[操作参考](../../reference/operations/)中的格式与使用边界。*

## 报告与提案审批

草稿记录其输入修订。相关输入发生变化时，过期校验可阻止批准，要求重新生成草稿。批准会创建关联的评审版本和成果摘要。较早的草稿及输出版本保留各自记录。

<span class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/output-approval.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/output-approval.svg" alt="生成草稿，修改已引用的输入使其过期，或将当前草稿批准为子版本" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/output-approval-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/output-approval-dark.svg" alt="生成草稿，修改已引用的输入使其过期，或将当前草稿批准为子版本" loading="lazy"></a>
</span>

*参见[架构决策](../decisions/)中的修订模型。*

实现依据：[应用装配](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/main.py) · [命令行](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/api/__main__.py) · [数据库事务](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/database.py) · [备份与恢复](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/backup.py) · [SQLite 迁移](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main/migrations)。
