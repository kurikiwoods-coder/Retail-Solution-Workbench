---
title: Complete your first retail engagement
description: Work through a synthetic store-receiving engagement from discovery to a versioned proposal.
---

Run the [Windows setup and first launch](../../start/installation/) against a new data directory. This exercise models a fictional retailer, Northstar Market, that wants a repeatable way to reconcile goods received at a store.

## Set up a project and evidence

1. In the main navigation, open **Customers** and create **Northstar Market**. Move to **Projects**, choose **New project**, and enter **Store receiving pilot**. Open that project, use **Edit project** to link the customer, and record the scope. Use a single pilot store and exclude warehouse receiving from this exercise.
2. In **Discovery**, choose **New source**. Use **Pilot interview** for the title, **Interview** for the source type, **Synthetic store exercise** for the origin, and **Local only** for authorization. Use the source text “The store reconciles stock from handwritten counts and records receiving discrepancies separately.” Create evidence against this source revision, using **Receiving interview, line 1** for the locator and an excerpt from the source text.
3. In **Maturity assessment**, choose **New assessment** and name it **Receiving maturity baseline**. Use the displayed rubric. For this example, rate the Inventory answer **1** for manual records and link the evidence. Leave the other applicable answers **Unknown** and review the score and coverage together.

## Review requirements and value

1. In **Requirements**, create an in-scope requirement named **Record each receiving discrepancy**. Choose **Inventory** and **High** priority. Use the acceptance criterion “A receiver records the item, expected quantity and counted quantity for each discrepancy.” Link the discovery evidence.
2. In **Capabilities**, create a fictional capability with Product **Demo retail suite**, Module **Inventory**, Product version **1.0**, and the statement **Record item and quantity discrepancies**. Link the current discovery source, select **Active** and **Verified**, then save. In **Fit-Gap**, add it as a candidate. Choose **Record review**, set the decision to **Approved** and the classification to **Standard**, select the candidate, and enter **Demo operations lead** as reviewer. Use “Reviewed the linked pilot evidence and sample capability” as the rationale. With one in-scope requirement, the numerator and denominator should both be 1.
3. In **Value scenarios**, create a scenario named **Receiving pilot economics** with currency **USD** and a two-year horizon. In the shared **Assumptions** field, enter “A one-time setup cost and stable annual maintenance and savings.” Give the recurring cost line the name **Maintenance** and the recurring benefit line the name **Time saved** in each variant. One annual amount repeats each year. Use the example inputs below. The Base variant's TCO is 1,400 and its ROI is approximately 14.29 percent.

| Scenario variant | Initial cost | Annual maintenance | Annual time saved |
| --- | --- | --- | --- |
| Low | `1000` | `200` | `600` |
| Base | `1000` | `200` | `800` |
| High | `1000` | `200` | `1000` |

## Produce an auditable deliverable

1. In **Processes**, save **Current receiving** as the AS-IS revision with the steps *Count delivery → Compare against paperwork*. Save **Pilot receiving** as the TO-BE revision with an added step *Record discrepancies* and a transition from *Compare against paperwork*. Link the current requirement revision and evidence where relevant, and check the generated SVG previews.
2. In **Solutions**, choose **Create proposal draft**. Use **Store receiving pilot proposal** as the title. Name the option **Store-led pilot** and enter “Record and review delivery discrepancies at one pilot store” as its description. Select that option as the recommendation and pin the current receiving requirement, capability and evidence. The linked Fit-Gap decision must approve the capability and have no critical blocker. Fill in the proposal sections below, review the saved draft, and approve it with **Demo operations lead** and a rationale such as “Reviewed pilot evidence, process changes and acceptance criteria.”
3. In **Reports**, choose **Create draft report** and select the current **Receiving maturity baseline** and **Receiving pilot economics** revisions. Add an optional risk such as “Time savings may vary during rollout.” Review the draft's provenance, then approve it with **Demo operations lead** and “Reviewed the current pilot assumptions and evidence.” Download an export, and retain its SHA-256 with the file for a verifiable handoff. Check draft status after revising inputs and regenerate stale drafts before attempting approval.

| Proposal section | Example text |
| --- | --- |
| Scope | Receiving discrepancies in one pilot store. |
| Exclusions | Warehouse receiving and rollout to other stores. |
| Assumptions | The pilot store has a designated receiving lead. |
| Dependencies | Stock count records and a short operator briefing. |
| Risks | Manual counts may require a second check. |
| Delivery roadmap | Brief operators, run the one-week pilot, review results. |
| Acceptance criteria | Review discrepancy records daily through the pilot week. |

The expected outcome is an assessment with explicit coverage, a decision tied to a requirement revision, a reproducible value scenario, two saved diagrams and approved output versions. Use the [Workbench operations guide](../../guides/workbench/) for individual tasks.

Verification: [project and scope browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m02.mjs) · [discovery and maturity browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m03.mjs) · [Fixture A, value and reporting](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m05-api.mjs) · [process and proposal browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m08.mjs).
