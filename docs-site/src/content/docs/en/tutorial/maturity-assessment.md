---
title: Score an evidence-backed maturity assessment
description: Use the default retail rubric, link a source excerpt and verify the difference between scoring and coverage.
---

Create a fresh synthetic project in the [Windows app](../../start/installation/). The exercise assesses whether a pilot store can see its stock position and replenish accurately. It does not require a model service.

## Record a source and evidence

1. Open **Discovery**, choose **New source** and name it **Pilot interview**. Select **Interview** and **Local only**, and use **Synthetic store exercise** as the origin.
2. Enter the text “The store reconciles stock from handwritten counts and records receiving discrepancies separately.” Save the source. Choose **New evidence**, select the current revision, set the locator to **Receiving interview, line 1** and paste the sentence as the excerpt.

## Score the inventory question

1. Set the interface to English for this example. In **Maturity assessment**, choose **New assessment**. Enter **Receiving maturity baseline** and keep the default rubric. The built-in prompts and score descriptions follow the interface language. Custom wording and saved rubric revisions retain their original text.
2. Under **Inventory**, find “How reliably can stores see available stock and act on replenishment needs?” Choose score **1** for manual records, then select the interview evidence under **Evidence · INVENTORY-1**. Leave other applicable answers at **Unknown**. Choose **Create assessment**.
3. Check that the summary shows an overall score of **1** and **1/8** questions answered. The other seven questions count toward applicability and retain the **Unknown** status.

Consult the [methods reference](../../explanation/methods/) before comparing assessments with different rubric versions or coverage. To continue with the saved assessment, follow [export a reviewed report](../report-export/).

Verification: [discovery and maturity browser tests](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m03.mjs) · [assessment implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/maturity.py).
