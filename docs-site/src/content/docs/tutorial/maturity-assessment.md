---
title: 完成有证据支持的成熟度评估
description: 使用默认零售评分标准，关联访谈原文，并核对评分和覆盖率。
---

在 [Windows 应用](../../start/installation/)中创建新的合成项目。本练习评估试点门店能否掌握库存并准确补货。全程无需模型服务。

## 记录来源和证据

1. 打开**调研**，选择**新建来源**，标题填**试点访谈**。选择**访谈**和**限本地使用**，出处填**门店示例调研**。
2. 输入“门店以手工计数核对库存，并单独登记收货差异”。保存来源。选择**新建证据**，选择当前版本，位置填**收货访谈第 1 行**，摘录粘贴原句。

## 给库存题项评分

1. 在**成熟度评估**中选择**新建评估**，名称填**收货成熟度基线**，保留默认评分标准。
2. 在**库存**中找到题项 “How reliably can stores see available stock and act on replenishment needs?” 默认题干和评分锚点仍显示评分标准中的英文原文。为手工记录选择 **1** 分，再在 **证据 · INVENTORY-1** 中选择访谈证据。其余适用题项保留**未知**，选择**创建评估**。
3. 核对汇总中的总分 **1** 与已回答 **1/8**。其余七项计入适用题项数，评分仍为未知。

比较不同覆盖率或评分标准版本的评估前，查阅[业务方法](../../explanation/methods/)。可以用保存的评估继续[导出经审核的报告](../report-export/)。

验证见[调研与成熟度浏览器测试](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m03.mjs) · [评估实现](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/maturity.py)。
