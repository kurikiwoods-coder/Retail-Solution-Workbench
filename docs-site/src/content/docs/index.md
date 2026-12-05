---
title: 零售解决方案工作台
description: 在本地 Windows 工作站把零售调研整理成可追溯的 ERP 需求、决策和提案。
template: splash
hero:
  tagline: 面向零售 ERP 售前的本地工作台。把调研证据贯穿到需求、适配差距、财务测算与提案评审。
  image:
    file: ../../assets/workbench-process.png
    alt: 零售解决方案工作台展示合成门店收货流程和修订详情
  actions:
    - text: 安装公开预览
      link: ./start/installation/
      icon: right-arrow
    - text: 跟做首个项目
      link: ./tutorial/first-workflow/
      variant: minimal
---

## 公开预览

Retail Solution Workbench 为 Windows 11 x64 工作站上的单个用户提供早期公开预览。应用只监听本机回环。请使用可信输入，仅在本机使用 API。生产部署超出支持范围。使用前请阅读[预览范围和安全状态](./project/preview/)。

## 从调研到评审提案

零售 ERP 售前顾问和方案设计人员可以把访谈、现场记录与试点假设放在同一个项目中，保留推荐方案和证据之间的联系。典型场景包括门店收货试点、评估现有流程和比较候选能力。

<div class="feature-grid">
  <section>
    <h3>调研与评估</h3>
    <p>管理客户、项目范围、干系人、调研来源、项目知识与证据，按版本化量表评估成熟度。</p>
  </section>
  <section>
    <h3>定义与比较</h3>
    <p>登记、分类并追溯需求，记录适配差距决策，比较总拥有成本、投资回报率和回收期。</p>
  </section>
  <section>
    <h3>设计与评审</h3>
    <p>保存现状与目标流程修订，评审提案与报告，下载带版本的工件。</p>
  </section>
  <section>
    <h3>核验与恢复</h3>
    <p>用 CLI 创建快照，校验摘要并恢复到单独的数据目录。</p>
  </section>
</div>

### 财务方案

<img src="./product/value-scenario.png" alt="已保存的合成价值测算方案，含总拥有成本、收益、投资回报率和回收期" loading="lazy">

*在 Edge 中实际运行的应用，使用经过验证的合成零售工作流。*

### 已评审报告

<img src="./product/approved-report.png" alt="已评审报告及其项目背景和导出操作" loading="lazy">

*用虚构零售数据生成并批准的报告。*

## 架构

React 界面与 FastAPI 共用一个本机回环地址。SQLite 在本地保存项目、修订和证据。[查看系统边界和架构图](./architecture/system/)。

## 学习和使用工作台

- [完成首个零售售前项目](./tutorial/first-workflow/)，贯穿调研、评审和导出。
- 跟做[成熟度评估](./tutorial/maturity-assessment/)、[需求追溯](./tutorial/requirements/)、[适配差距](./tutorial/fit-gap/)和[财务测算](./tutorial/financial-evaluation/)。
- 练习[生成提案](./tutorial/solution-proposal/)、[导出报告](./tutorial/report-export/)和[备份恢复](./tutorial/backup-recovery/)。单项操作见[工作台操作指南](./guides/workbench/)。

## 项目

参阅[开发指南](./developer/contributing/)、[预览支持与路线图](./project/preview/)或[运维参考](./reference/operations/)。源码采用 MIT 许可证。[GitHub 项目](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench) · [MIT 许可证](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE)
