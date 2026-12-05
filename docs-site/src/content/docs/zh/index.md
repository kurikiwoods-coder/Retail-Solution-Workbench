---
title: 零售解决方案工作台
description: 在本地 Windows 工作站将零售访谈、需求、适配差距和财务假设整理为可追溯的方案。
template: splash
hero:
  tagline: 面向零售 ERP 售前的本地工作台。把访谈证据贯穿到需求、Fit-Gap、价值场景和经评审的解决方案。
  image:
    file: ../../../assets/workbench-process.png
    alt: 零售解决方案工作台中的合成收货流程和修订信息
  actions:
    - text: 安装公开预览
      link: ./start/installation/
      icon: right-arrow
    - text: 跟做示例工作流
      link: ./tutorial/first-workflow/
      variant: minimal
---

## 公开预览

当前支持 Windows 11 x64 单用户工作站，应用只监听本机回环地址。请使用可信输入并保持 API 仅供本机访问。生产部署不在支持范围内。主动安全验证和部分运行时兼容性仍在审查。[预览说明与安全边界（英文）](../project/preview/)

## 从访谈到方案评审

- 登记项目、来源及证据，按量表回答并生成成熟度评估。
- 整理可追溯需求，记录 Fit-Gap 决策，比较成本和收益场景。
- 保存流程修订，评审方案，下载相应版本的工件。
- 通过命令行创建数据库快照，并将核验后的备份还原到新目录。

<img src="../product/value-scenario.png" alt="合成零售项目的价值场景页面，展示成本、收益和计算结果" loading="lazy">

*截图来自安装后运行的真实应用，项目数据为合成示例。*

## 架构与项目

React 页面和 FastAPI 服务共用同一个本机回环地址，SQLite 在本地保存项目、修订和证据。[架构图（英文）](../architecture/system/) · [维护者指南（英文）](../developer/contributing/)

## 教程与开发

- [跟做首个零售售前项目](./tutorial/first-workflow/)。
- [需求追溯（英文）](../tutorial/requirements/) · [财务评估（英文）](../tutorial/financial-evaluation/) · [备份恢复（英文）](../tutorial/backup-recovery/)
- [开发与维护（英文）](../developer/contributing/) · [运维参考（英文）](../reference/operations/)

源码公开托管于 GitHub 仓库 `kurikiwoods-coder/Retail-Solution-Workbench`，源码采用 MIT 许可证。[GitHub 项目](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench) · [MIT 许可证](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE)
