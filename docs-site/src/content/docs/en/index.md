---
title: RetailForge Studio
description: An open-source, local-first workspace for retail ERP presales, requirements engineering, Fit-Gap analysis and solution design.
template: splash
hero:
  tagline: From Business Complexity to Engineered Solutions.
  image:
    file: ../../../assets/workbench-process.png
    alt: The R8 Public Preview showing a synthetic stock reconciliation process and revision details.
  actions:
    - text: Choose a Windows edition
      link: ./start/downloads/
      icon: right-arrow
    - text: Follow the sample workflow
      link: ./tutorial/first-workflow/
      variant: secondary
    - text: 简体中文
      link: ../
      variant: minimal
      attrs:
        class: mobile-locale-link
        lang: zh-CN
        hreflang: zh-CN
---

## Public Preview

RetailForge Studio is an open-source, local-first workspace for retail ERP presales. Connect discovery evidence to business requirements, Fit-Gap decisions, process designs and reviewed solutions. The current Public Preview supports one user on a Windows 11 x64 workstation. Use trusted inputs and keep the API on loopback. Production deployments are outside the support scope. [Preview and security status](./project/preview/).

[Original Application Source (main)](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/tree/main) · [Version comparison](./project/versions/)

## Quick start

Run these commands from the source directory in PowerShell on Windows 11 x64.

```powershell
./scripts/setup-windows.ps1
./scripts/start-windows.ps1 -DataDir ./workbench-data -Port 8765
```

Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/) and leave the terminal running. See the [installation guide](./start/installation/) for dependencies, data directories and troubleshooting.

## From discovery to a reviewed proposal

Retail ERP presales consultants and solution designers can keep interviews, field notes and pilot assumptions in one project, with evidence linked to recommendations. Typical uses include a store receiving pilot, assessing current processes and comparing candidate capabilities.

<div class="feature-grid">
  <section>
    <h3>Discover and assess</h3>
    <p>Manage customers, project scope, stakeholders, discovery sources, project knowledge and evidence. Assess maturity against a versioned rubric.</p>
  </section>
  <section>
    <h3>Define and compare</h3>
    <p>Register, classify and trace requirements, document Fit-Gap decisions, and compare TCO, ROI and payback.</p>
  </section>
  <section>
    <h3>Design and review</h3>
    <p>Save current and target process revisions, review proposals and reports, and download versioned artifacts.</p>
  </section>
  <section>
    <h3>Recover and inspect</h3>
    <p>Create a CLI snapshot, verify its digest and restore into a separate data directory.</p>
  </section>
</div>

## Workbench in use

<div class="showcase-gallery">
  <section>
    <h3>Project workspace</h3>
    <figure>
      <a href="../product/retailforge/dashboard-en.webp"><img src="../product/retailforge/dashboard-en.webp" alt="RetailForge Studio project workspace showing synthetic retail projects" width="1360" height="907" loading="lazy"></a>
      <figcaption>Open a project and choose its working language.</figcaption>
    </figure>
  </section>
  <section>
    <h3>Reviewed reports</h3>
    <figure>
      <a href="../product/retailforge/report-export.webp"><img src="../product/retailforge/report-export.webp" alt="An approved report in RetailForge Studio showing pinned revisions and export formats" width="1360" height="907" loading="lazy"></a>
      <figcaption>Review the approved version and the files available to download.</figcaption>
    </figure>
  </section>
</div>

## Architecture

The React interface and FastAPI run on the same loopback origin. SQLite stores project data, revisions and evidence locally. [Explore the system boundaries and diagrams](./architecture/system/).

<div class="themed-diagram">
  <a href="/Retail-Solution-Workbench/diagrams/system-context.svg"><img src="/Retail-Solution-Workbench/diagrams/system-context.svg" alt="View the local system context diagram" loading="lazy"></a>
  <a href="/Retail-Solution-Workbench/diagrams/system-context-dark.svg"><img src="/Retail-Solution-Workbench/diagrams/system-context-dark.svg" alt="View the local system context diagram" loading="lazy"></a>
</div>

## Learn and use the Workbench

- [First retail presales project](./tutorial/first-workflow/)
- [Business maturity assessment](./tutorial/maturity-assessment/)
- [Requirements and traceability](./tutorial/requirements/)
- [Fit-Gap review](./tutorial/fit-gap/)
- [Financial evaluation](./tutorial/financial-evaluation/)
- [Solution proposal](./tutorial/solution-proposal/)
- [Report export](./tutorial/report-export/)
- [Backup and recovery](./tutorial/backup-recovery/)

Use the [Workbench operations guide](./guides/workbench/) for individual tasks.

## Project

Read the [maintainer guide](./developer/contributing/), [preview support and roadmap](./project/preview/), [reference index](./reference/operations/) or [edition and data FAQ](./project/faq/). The source uses the MIT license. [GitHub project](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench) · [MIT license](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE)
