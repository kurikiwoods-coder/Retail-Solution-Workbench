---
title: 导出经审核的试点报告
description: 固定成熟度评估和价值场景版本，批准报告并验证下载文件。
---

在同一项目中，根据[首个零售售前项目](../first-workflow/)创建**收货成熟度基线**和**收货试点价值测算**。使用合成数据。本练习可独立于提案审批完成。

## 审阅草稿

1. 打开**报告**，选择**创建报告草稿**。
2. 选择当前**收货成熟度基线**评估版本及**收货试点价值测算**场景版本。在**其他风险，每行一项**中填“推广阶段节省的工时可能波动”。确认**文档语言**后提交草稿。此选项初始使用当前界面语言。
3. 确认草稿标明两个输入版本。在草稿的 Markdown 或 HTML 下载中审阅预期评分、覆盖率和测算场景。从草稿选择**批准报告**，审核人填**示例门店运营负责人**，批准理由填“已审核当前试点假设和证据”。确认审批产生新的报告版本，且沿用草稿语言。

## 下载并校验文件

1. 打开已批准版本。下载 **Markdown**、**HTML** 和 **CSV**，逐一核对文件大小和 **SHA-256** 是否与**报告文件**列表的对应行一致。
2. 在 PowerShell 中运行以下命令，并将 `./report.csv` 替换为实际下载路径：

   ```powershell
   Get-FileHash -LiteralPath ./report.csv -Algorithm SHA256
   ```

3. 一并保留记录的版本、散列和下载文件。审核新版评估或测算时，用当前输入创建新草稿。批准前检查是否有失效草稿。

## 在 Excel 中导入 CSV

在 Excel 中选择**数据 → 自文本/CSV**。在导入预览中选择 UTF-8 和逗号分隔符，并关闭自动数据类型检测。加载前确认含标识符的 `value` 列为**文本**，这样可以保留 `001234` 等标识符的前导零。需要计算时，只将已确认是数值的字段转换为数字。CSV 不记录单元格类型，当前报告下载格式为 CSV、Markdown 和 HTML。

报告导出和方案提案的审批各有流程。相关任务见[工作台操作指南](../../guides/workbench/)，分享输出时继续遵守[公开预览限制](../../project/preview/)。

验证见[价值测算与报告浏览器测试](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m05.mjs) · [报告实现](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/reports.py)。
