---
title: Run Workbench operations
description: Create and scope projects, record evidence, review requirements, and generate versioned outputs.
---

## Create and configure a project

Open **Projects** and select **New project**. Enter a name and create the record. Select **Open project**, then **Edit project** to configure its customer, scope, exclusions, store count, systems and assumptions. Add stakeholders from the project detail. Archived records can be reviewed with **Show archived** where offered by the directory. Always check the active project before making changes.

## Check the save result

Edits stay in the current form until submitted. If the Workbench shows a save in progress when you leave, the submitted write may still complete. After discarding the local draft, check the affected record before deciding whether to submit again. The browser may use its own warning text when you reload, close the tab or leave the site.

If **Check unconfirmed saves** appears, select **Check result** to inspect the write receipt. Once the Workbench confirms the save, refresh the affected record or list to see the result, then select **Result reviewed**.

If project creation did not return a result, use **Check and recover project creation** in Projects. If the request needs recovery, re-enter the original name to check the same creation attempt.

## Score retail maturity

In **Discovery**, record the source and an evidence item that names a locator against a source revision. In **Maturity assessment**, select the rubric version and save an assessment with answers and evidence. Use **Unknown** for applicable items with insufficient evidence and **Not applicable** for excluded items. Review the coverage alongside the score. A rubric revision records new questions or weights for subsequent work while earlier assessments retain their rubric references.

## Capture requirements and review traceability

In **Requirements**, enter a statement, category, priority, acceptance criterion and scope status. Link evidence from the active project. Use **Revise requirement** when the wording or decision changes so the stable identifier survives. In **Traceability**, add links between the relevant revisions, inspect downstream impact and export an SDoc snapshot when a tool-readable record is required. Recheck historical references before treating them as current. Follow the [requirement traceability tutorial](../../tutorial/requirements/) to observe how a revision affects a Fit-Gap review and existing links.

## Review Fit-Gap

In **Capabilities**, record the product, module, product version and constraints. Attach a current discovery source and check the capability's validity and verification state. In **Fit-Gap**, add a candidate or inspect rule-based suggestions. Choose a classification, record a reviewer and decision, and mark a critical blocker where applicable. Confirm the denominator includes all in-scope requirements. Confirm an approved decision is still current before relying on it in a proposal.

## Compare TCO and ROI

In **Value scenarios**, enter a currency, horizon and assumptions. Give each Low, Base and High variant its costs and benefits. Review the cash-flow series, TCO, ROI and payback side by side. Inventory capital release appears separately. Create a revision when assumptions change. See [scoring and calculation methods](../../explanation/methods/) for the denominator and calculation rules. Use the [financial evaluation tutorial](../../tutorial/financial-evaluation/) to compare a steady payback calculation with an uneven cash-flow revision.

## Save processes and generate a proposal

In **Processes**, build an **AS-IS** or **TO-BE** graph by naming steps and connecting them with transitions. Link the appropriate requirement revisions and evidence to the steps. Save both current revisions and inspect their SVG previews. In **Solutions**, create a proposal draft and choose exactly one option as the recommendation. Add the scope, exclusions, assumptions, dependencies, risks, delivery plan and acceptance criteria. Link a capability to the proposal option only when a current approved Fit-Gap decision supports it without a critical blocker. If an input changed, make a fresh draft before approving.

## Create and export a report

In **Reports**, choose **Create draft report** and select the current assessment and scenario revisions. Add optional risks, one per line. Review the draft's Fit-Gap and provenance content, then approve it with a reviewer and reason. Choose CSV, Markdown or HTML from that report version. For solution proposals use the DOCX, HTML or process SVG links, and use **Traceability** for SDoc. Compare the downloaded bytes with the recorded digest before sharing an approved snapshot.

## Search project knowledge

In **Knowledge**, add a trusted text, Markdown or DOCX document, then search for terms in the original text. The application searches Chinese, English and mixed-language content. A current-document result in an active project can create evidence with the original excerpt and source revision. Open a saved document revision to search its historical text.

Manual discovery and search work with the provider unset. With the optional provider configured, **REQUIREMENT** and **FIT_GAP** can suggest candidates from eligible current citations. The Ollama instructions follow the request language and ask for verbatim excerpts. Candidates preserve their cited wording and require human review before promotion.

Verification: [project views and sections](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/apps/web/src/project-detail.tsx) · [traceability browser test](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m06.mjs) · [knowledge browser test](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m07.mjs) · [proposal approval browser test](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m08-approval.mjs).
