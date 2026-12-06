---
title: Retail Solution Workbench
description: Turn retail discovery into traceable ERP requirements, decisions and proposals from a local Windows workstation.
template: splash
hero:
  tagline: A local workbench for retail ERP presales. Trace discovery evidence through requirements, Fit-Gap, financial scenarios and reviewed proposals.
  image:
    file: ../../../assets/workbench-process.png
    alt: Retail Solution Workbench showing a synthetic stock reconciliation process and revision details.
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

Retail Solution Workbench is an early preview for one user running on a Windows 11 x64 workstation. It listens on the local loopback interface. Use trusted inputs and keep the API local. Production deployments are outside the support scope. Review the [preview and security status](./project/preview/) before use.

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
    <h3>Financial scenarios</h3>
    <figure>
      <a href="../product/value-scenario.png"><img src="../product/value-scenario.png" alt="Value scenarios page showing synthetic total cost, benefits, return on investment and payback" width="1320" height="880" loading="lazy"></a>
      <figcaption>Compare a baseline scenario and inspect its assumptions.</figcaption>
    </figure>
  </section>
  <section>
    <h3>Reviewed reports</h3>
    <figure>
      <a href="../product/approved-report.png"><img src="../product/approved-report.png" alt="An approved report showing pinned revisions, export formats, file sizes and SHA-256 digests" width="1320" height="880" loading="lazy"></a>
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

Read the [maintainer guide](./developer/contributing/), [preview support and roadmap](./project/preview/) or [reference index](./reference/operations/). The source uses the MIT license. [GitHub project](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench) · [MIT license](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE)
