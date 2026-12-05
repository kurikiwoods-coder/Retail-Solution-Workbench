---
title: Trace a requirement from evidence
description: Create evidence-backed requirements, link their revisions and recheck a Fit-Gap decision after a change.
---

Use a fresh synthetic project named **Receiving traceability lab**. Follow [Install on Windows](../../start/installation/) to start the app, then open **Projects** and create the project. Use the steps below with the app in English.

## Create the evidence and two requirements

1. In **Discovery**, choose **New source**. Call it **Receiving interview**, set **Source type** to **Interview**, **Origin** to **Synthetic tutorial**, and **Authorization** to **Local only**. Enter “The pilot store records item and quantity differences and reviews open discrepancies at shift end.” Save it.
2. Choose **New evidence** and select the current **Receiving interview** revision. Set **Locator** to **Interview, line 1** and paste the sentence from the source into **Excerpt**. Save the evidence.
3. In **Requirements**, choose **New requirement**. Enter **Record receiving discrepancies** in **Statement**. Set **Category** to **Inventory**, **Priority** to **High**, and **Acceptance criterion** to “Save the item, expected quantity and counted quantity.” Keep **In scope** checked and select the evidence you created.
4. Create another in-scope **Inventory** requirement, **Review open discrepancies**, with a **Medium** priority. Use “A shift lead can list open discrepancies at shift end” as the acceptance criterion. Link the same evidence. In a fresh project the Workbench displays **REQ-0001** and **REQ-0002**, both at revision 1.

## Link revisions and record a review

1. In **Traceability**, choose **New trace link**. Select **Review open discrepancies** as the source, **Depends on** as the relationship and **Record receiving discrepancies** as the target. Save the link. Choose **Record receiving discrepancies** under **Changed requirement**; **Review open discrepancies** should appear in **Change impact**.
2. In **Capabilities**, choose **New capability**. Use product **Synthetic receiving suite**, module **Inventory**, product version **1.0**, and statement **Save discrepancy item and counts**. Link the current **Receiving interview** source revision, set **Validity** to **Active** and **Verification** to **Verified**, and create the capability.
3. In **Fit-Gap**, open **Candidates** for **Record receiving discrepancies** and add the capability as a candidate. Choose **Record review**, select the candidate, and record **Approved** and **Standard**. Use **Demo shift lead** and “Reviewed the synthetic interview against the capability.” Check the effective category is **Standard** for that requirement. With two in-scope requirements and one qualifying review, coverage is **1/2**.

## Revise and inspect the impact

1. Return to **Requirements**. Choose **Revise requirement** for **Record receiving discrepancies** and add “and the receiving timestamp” to the acceptance criterion. Keep the evidence selected and save. The stable requirement ID stays the same and the revision increases to 2. **Version history** preserves the earlier wording.
2. Reopen **Fit-Gap** and check that the prior review is **Stale** and the effective category is **Unknown**. In **Traceability**, check that the original relationship is stale and still identifies the older revisions. Record new decisions and links against current revisions after reviewing the change.
3. In **Traceability**, choose **Create SDoc snapshot**, then download the versioned SDoc file. The export is a snapshot of the scoped records and relationships. Compare the displayed SHA-256 with the downloaded file if you plan to share it.

Requirement review in this exercise is the Fit-Gap decision on a specific revision and capability. You can trace which evidence and decisions the change affected. Continue with the [operations guide](../../guides/workbench/) for related tasks, or read [scoring and traceability](../../explanation/methods/) to understand how review status affects coverage.

Verification: [Fit-Gap browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m04.mjs) · [traceability browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m06.mjs).
