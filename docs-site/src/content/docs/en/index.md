---
title: Retail Solution Workbench
description: Turn retail discovery into traceable ERP requirements, decisions and proposals from a local Windows workstation.
template: splash
hero:
  tagline: A local workbench for retail ERP presales. Trace discovery evidence through requirements, Fit-Gap, financial scenarios and reviewed proposals.
  image:
    file: ../../../assets/workbench-process.png
    alt: Retail Solution Workbench showing a synthetic store-receiving process and revision details.
  actions:
    - text: Install the public preview
      link: ./start/installation/
      icon: right-arrow
    - text: Follow the sample workflow
      link: ./tutorial/first-workflow/
      variant: minimal
---

## Public Preview

Retail Solution Workbench is an early preview for one user running on a Windows 11 x64 workstation. It listens on the local loopback interface. Use trusted inputs and keep the API local. Production deployments are outside the support scope. Review the [preview and security status](./project/preview/) before use.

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

### Financial scenarios

<img src="../product/value-scenario.png" alt="Saved synthetic value scenarios showing TCO, benefits, ROI and payback" loading="lazy">

*The packaged app running a verified synthetic retail workflow in Edge.*

### Reviewed reports

<img src="../product/approved-report.png" alt="A reviewed report with its project context and available export actions" loading="lazy">

*An approved report created with fictional retail data.*

## Architecture

The React interface and FastAPI run on the same loopback origin. SQLite stores project data, revisions and evidence locally. [Explore the system boundaries and diagrams](./architecture/system/).

## Learn and use the Workbench

- [Complete your first retail engagement](./tutorial/first-workflow/) from discovery to review and export.
- Practice [maturity assessment](./tutorial/maturity-assessment/), [requirement traceability](./tutorial/requirements/), [Fit-Gap](./tutorial/fit-gap/), and [financial evaluation](./tutorial/financial-evaluation/).
- Follow the [proposal](./tutorial/solution-proposal/), [report export](./tutorial/report-export/), and [backup and recovery](./tutorial/backup-recovery/) tutorials. Use the [Workbench operations guide](./guides/workbench/) for individual tasks.

## Project

Read the [maintainer guide](./developer/contributing/), [preview support and roadmap](./project/preview/) or [reference index](./reference/operations/). The source uses the MIT license. [GitHub project](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench) · [MIT license](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/LICENSE)
