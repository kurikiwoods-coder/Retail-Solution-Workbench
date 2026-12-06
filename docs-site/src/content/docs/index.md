---
title: RetailForge Studio
description: 面向零售 ERP 售前、业务需求工程、适配差距分析和方案设计的开源本地工作台。
template: splash
hero:
  tagline: 从复杂业务到工程化解决方案。
  image:
    file: ../../assets/workbench-process.png
    alt: R8 公开预览展示合成库存对账流程和修订详情
  actions:
    - text: 选择 Windows 版本
      link: ./start/downloads/
      icon: right-arrow
    - text: 跟做首个项目
      link: ./tutorial/first-workflow/
      variant: secondary
    - text: English
      link: ./en/
      variant: minimal
      attrs:
        class: mobile-locale-link
        lang: en
        hreflang: en
---

## 公开预览

RetailForge Studio 是面向零售 ERP 售前的开源本地工作台。将调研证据关联到业务需求、适配差距决策、流程设计和经过评审的解决方案。当前公开预览适用于 Windows 11 x64 工作站上的单个用户。请使用可信输入，并保持 API 在本机回环地址。生产部署超出支持范围。[预览范围和安全状态](./project/preview/)。

[原始应用源码（main 分支）](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main) · [版本对照](./project/versions/)

## 快速开始

在 Windows 11 x64 的源码目录中用 PowerShell 运行。

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
```

打开 [http://127.0.0.1:8765/](http://127.0.0.1:8765/) 并保留终端窗口。依赖、数据目录和故障排查见[安装指南](./start/installation/)。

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

## 应用实拍

<div class="showcase-gallery">
  <section>
    <h3>项目工作区</h3>
    <figure>
      <a href="./product/retailforge/dashboard-zh.webp"><img src="./product/retailforge/dashboard-zh.webp" alt="RetailForge Studio 中文项目工作区显示合成零售项目" width="1360" height="907" loading="lazy"></a>
      <figcaption>打开项目并切换工作语言。</figcaption>
    </figure>
  </section>
  <section>
    <h3>已评审报告</h3>
    <figure>
      <a href="./product/retailforge/report-export.webp"><img src="./product/retailforge/report-export.webp" alt="RetailForge Studio 中已批准的报告显示固定修订和导出格式" width="1360" height="907" loading="lazy"></a>
      <figcaption>核对批准版本及可下载的文件。</figcaption>
    </figure>
  </section>
</div>

## 架构

React 界面与 FastAPI 共用一个本机回环地址。SQLite 在本地保存项目、修订和证据。[查看系统边界和架构图](./architecture/system/)。

<div class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/zh/system-context.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/system-context.svg" alt="查看本机系统边界图" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/zh/system-context-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/zh/system-context-dark.svg" alt="查看本机系统边界图" loading="lazy"></a>
</div>

## 学习和使用工作台

- [首个零售售前项目](./tutorial/first-workflow/)
- [业务成熟度评估](./tutorial/maturity-assessment/)
- [需求登记与追溯](./tutorial/requirements/)
- [适配差距评审](./tutorial/fit-gap/)
- [财务测算](./tutorial/financial-evaluation/)
- [生成提案](./tutorial/solution-proposal/)
- [导出报告](./tutorial/report-export/)
- [备份与恢复](./tutorial/backup-recovery/)

单项操作见[工作台操作指南](./guides/workbench/)。

## 项目

参阅[开发指南](./developer/contributing/)、[预览支持与路线图](./project/preview/)、[运维参考](./reference/operations/)或[版本与数据常见问题](./project/faq/)。源码采用 MIT 许可证。[GitHub 项目](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench) · [MIT 许可证](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE)
