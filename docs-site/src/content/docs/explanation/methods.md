---
title: 评分、适配与追溯原理
description: 了解成熟度覆盖率、适配差距分类、财务公式和修订链路。
---

## 成熟度得分与覆盖率

默认量表覆盖采购、库存、仓储、门店运营、CRM、财务、数据与 BI、集成。数字答案为 1 至 5 分。维度得分是含数字答案的加权平均，总分是各已有得分维度的加权平均。

覆盖率是已回答题数除以适用题数。**未知**保留在适用题数中且不计分。**不适用**从分母排除。无适用题时覆盖率不可用。新量表版本可能改变后续结果，已保存评估仍保留原量表和输入。

## 适配差距决策

矩阵按当前需求修订和最新相关评审状态计算。分母是全部当前在范围内的需求，分子只包含当前已获批的**标准**和**配置**决策。**集成**、**定制**、**不支持**和**未知**不计入分子。过期或未获批的评审按**未知**处理。关键阻塞另计。

候选建议用于寻找可能的匹配，为评审提供输入。审批取决于当前的需求、能力、来源修订及人工评审记录。

## 总拥有成本、投资回报率和回收期

每项测算使用同一个三字母币种代码，年限为 1 至 50 年，并含 Low、Base、High 方案。经常性项目可逐年输入或采用同一年度金额。

| 指标 | 公式或说明 |
| --- | --- |
| 总拥有成本 | 初始成本加上测算期内的经常性成本。 |
| 投资回报率 | `(total benefits − TCO) / TCO`。总拥有成本为零时比率不可用，状态为 `ZERO_TCO`。 |
| 年度净额稳定且为正时的回收期 | 若能在指定期限内回收，则为初始成本除以年度净额。 |
| 年度净额变化时的回收期 | 累计现金流首次在年末弥补已发生缺口的年份。至少一年净额为正且从未出现缺口时，返回 0。 |
| 无正年度净额 | 回收期不可用，状态为 `NON_POSITIVE_NET`。 |
| 库存资金释放 | `annual cost of goods sold × days reduced / 365`，在投资回报率之外单独列出。 |

在同一币种下用十进制运算，未折现。记录得到每项结果的假设，按照一致的输入原则比较方案。[财务评估教程](../../tutorial/financial-evaluation/)用总收益相同的两条时间线展示回收期的差别。

## 追溯与审批

稳定实体标识用于识别需求，具体修订引用表示当时评估或导出的状态。证据关联来源修订和定位信息。来源、需求或能力变化后，评审人可沿此链路检查影响。

创建报告或提案时收集被引用的输入。审批用当前输入校验草稿，并记录人工决定，形成新版本。[工作台操作](../../guides/workbench/) · [成熟度源码](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/maturity.py) · [适配差距源码](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/fit_gap.py) · [财务公式](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/scenarios.py) · [评审修订测试](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_m06_review_lineage.py)
