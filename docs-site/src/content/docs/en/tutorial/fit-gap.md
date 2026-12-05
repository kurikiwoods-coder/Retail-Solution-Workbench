---
title: Review a requirement in Fit-Gap
description: Record an evidence-backed standard fit and check how a requirement revision changes the effective result.
---

Start with the two evidence-backed requirements in [trace a requirement from evidence](../requirements/#create-the-evidence-and-two-requirements). The exercise uses one synthetic capability to review the receiving requirement.

## Add an eligible candidate

1. In **Capabilities**, choose **New capability** and enter product **Synthetic receiving suite**, module **Inventory**, product version **1.0**, and statement **Save discrepancy item and counts**.
2. Select the current **Receiving interview** revision and set the capability to **Active** and **Verified**. Create the capability.
3. In **Fit-Gap**, open **Candidates** on **Record receiving discrepancies**. Choose **Add candidate**, select the capability and submit.

## Record the review and check coverage

1. Choose **Record review**. Set **Review decision** to **Approved** and **Classification** to **Standard**. Select the candidate, set **Reviewer** to **Demo shift lead** and enter “Reviewed the synthetic interview against the capability” as the rationale. Save the review with **Critical blocker** unchecked.
2. Confirm the row shows **Standard** as the effective category. With two in-scope requirements and one qualifying review, the coverage numerator is **1** and denominator is **2**.
3. To see what happens after a requirements change, follow the [revision steps](../requirements/#revise-and-inspect-the-impact). The older review remains in history and becomes **Stale**. The effective category returns to **Unknown** until a current review qualifies.

A candidate is an input to review. Approval requires a current, eligible and verified capability with source evidence. Use the [business methods explanation](../../explanation/methods/) when interpreting coverage and blockers.

Verification: [Fit-Gap browser tests](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m04.mjs) · [Fit-Gap implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/fit_gap.py).
