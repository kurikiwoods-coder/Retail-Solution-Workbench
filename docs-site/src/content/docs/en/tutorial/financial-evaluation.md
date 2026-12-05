---
title: Compare pilot costs and benefits
description: Build a three-year value scenario, compare TCO, ROI and payback, and inspect a change to the cash-flow assumptions.
---

Open the app using the [Windows setup guide](../../start/installation/) and start a synthetic project called **Receiving value lab**. Imagine a store evaluating time savings from a receiving pilot. This exercise uses nominal USD amounts and a three-year horizon.

## Create the baseline scenario

1. Open the project, choose **Value scenarios** and **New scenario**. Enter **Receiving pilot value**, set **Currency** to `USD` and **Horizon (years)** to `3`. In **Assumptions**, record “Setup is paid at the start, support is paid annually, and time savings are valued at constant prices.” Record “Adoption may differ from the estimates” under **Risks**.
2. For each variant, enter the **Initial cost**. Use **Add cost** to add an **Annual support** line and **Add benefit** to add a **Time savings** line. Enter one number in **Annual amounts** to repeat that number in each of the three years. For Base, also enter `365000` in **Annual COGS** and `5` in **Inventory days reduced**. Leave the optional inventory fields blank on Low and High.
3. Choose **Create scenario**, then expand **Base · Annual cash flows**.

| Variant | Initial cost | Annual support | Annual time savings |
| --- | ---: | ---: | ---: |
| Low | 100000 | 10000 | 40000 |
| Base | 100000 | 10000 | 60000 |
| High | 100000 | 10000 | 80000 |

Base TCO is **130,000** (100,000 + 3 × 10,000). Total benefits are **180,000**. ROI is **38.4615%**, calculated as (180,000 − 130,000) ÷ 130,000. Annual net benefit is **50,000**, so the initial **100,000** is recovered in **two years**. At the end of years 1, 2 and 3, Base cumulative cash flow is **−50,000**, **0** and **50,000**. The separate inventory capital release is **5,000** (365,000 × 5 ÷ 365). Compare the Low variant, where payback is beyond the horizon, with High, where payback takes about 1.43 years.

## Replay the decision with uneven savings

1. From the scenario, choose **Create revision**. Change only the Base benefit **Annual amounts** to `50000, 60000, 70000` and save.
2. Open the Base cash-flow detail again. The total benefits and ROI stay the same. The surplus varies by year, and the cumulative series is **−60,000**, **−10,000**, then **50,000**, so payback is recorded at **year 3**.
3. Use **Scenario history** to compare revision 1 with the current revision. Check the horizon and formula version when reading a historical result.

Treat the result as a comparison of your assumptions. The app uses undiscounted cash flows in one currency, and inventory capital release appears separately from ROI. With zero TCO, ROI is unavailable. See the [calculation rules](../../explanation/methods/#tco-roi-and-payback) for payback cases and [export a report](../../guides/workbench/#create-and-export-a-report) when the scenario is ready for review.

Verification: [scenario and report browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m05.mjs) · [financial calculation implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/scenarios.py).
