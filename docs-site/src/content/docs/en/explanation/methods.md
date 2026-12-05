---
title: Understand scoring and traceability
description: Understand maturity coverage, Fit-Gap classifications, financial formulas and revision lineage.
---

## Maturity score and coverage

The default rubric covers Procurement, Inventory, Warehouse, Store Operations, CRM, Finance, Data/BI and Integration. Each numeric answer is a score from 1 to 5. The score within a dimension is the weighted mean of its numeric answers. The overall score is the weighted mean of dimensions with a score.

Coverage is answered questions divided by applicable questions. **Unknown** items remain applicable but add no numeric score. **N/A** removes an item from the denominator. Coverage is unavailable when no questions are applicable. A new rubric version can change future results. Previously saved assessment revisions keep their recorded rubric and inputs.

## Fit-Gap decisions

The matrix considers the current requirement revision and the latest relevant review state. The denominator is the entire current in-scope requirement set. The numerator contains current, approved **Standard** and **Configuration** decisions. **Integration**, **Customization**, **Unsupported** and **Unknown** do not add to the numerator. A stale or unapproved review has an effective category of **Unknown**. Critical blockers are counted separately from coverage.

Candidate suggestions help find possible matches. They are review input. Approval depends on current requirement, capability and source revisions and the human review record.

## TCO, ROI and payback

Each scenario uses one three-letter currency code, a horizon from 1 to 50 years and Low, Base and High variants. A recurring line can repeat one amount or specify one amount for each year.

| Measure | Formula or interpretation |
| --- | --- |
| Total cost of ownership | Initial cost plus recurring costs across the horizon. |
| Return on investment | `(total benefits − TCO) / TCO`. Zero TCO gives an unavailable ratio with `ZERO_TCO` status. |
| Payback with stable positive annual net | Initial cost divided by annual net, when recovered within the chosen horizon. |
| Payback with varying annual net | First year-end when cumulative cash flow recovers an incurred deficit, or zero if the variant has positive net in at least one year and never incurs a deficit. |
| No positive annual net | Payback is unavailable and the result reports `NON_POSITIVE_NET`. |
| Inventory capital release | `annual cost of goods sold × days reduced / 365`, shown separately from ROI. |

The calculation uses decimal arithmetic without discounting and expects all amounts in one currency. Record the assumptions producing each result and compare variants using consistent inputs. The [financial evaluation tutorial](../../tutorial/financial-evaluation/) uses two timelines with equal total benefits to show how payback can still change.

## Traceability and approval

A stable entity ID identifies a requirement. A reference to a specific revision identifies the exact state evaluated or exported. Evidence points to its source revision and locator. The chain allows a reviewer to inspect change impact after source, requirement or capability edits.

Report or proposal creation collects the referenced inputs. Approval checks the draft against current inputs and records the human decision as a new version. Use [Workbench operations](../../guides/workbench/) for the normal workflow and its exported artifacts.

Source and verification: [maturity scoring](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/maturity.py) · [Fit-Gap matrix](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/fit_gap.py) · [financial formulas](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/scenarios.py) · [review lineage test](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/test_m06_review_lineage.py).
