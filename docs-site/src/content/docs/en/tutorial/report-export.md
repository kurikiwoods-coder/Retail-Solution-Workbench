---
title: Export a reviewed pilot report
description: Pin a maturity assessment and a value scenario, approve the report and verify the versioned downloads.
---

In the same project, create the **Receiving maturity baseline** and **Receiving pilot economics** using [your first retail engagement](../first-workflow/). Use synthetic data. You can complete this exercise independently of proposal approval.

## Review a draft

1. Open **Reports** and choose **Create draft report**.
2. Select the current **Receiving maturity baseline** assessment revision and **Receiving pilot economics** scenario revision. Under **Additional risks, one per line**, enter “Time savings may vary during rollout”. Check **Document language**, which initially follows the interface language. Submit the draft.
3. Check the draft identifies both input revisions. Review the expected score, coverage and scenario in the draft's Markdown or HTML download. From the draft choose **Approve report**, use **Demo operations lead** as reviewer and “Reviewed the current pilot assumptions and evidence” as the approval reason. Confirm the approved report is a new version and uses the draft's language.

## Download and verify the files

1. Open the approved version. Download **Markdown**, **HTML** and **CSV**. Compare the file size and SHA-256 for each download against its row in the report files list.
2. From a PowerShell prompt, use your downloaded path in place of `./report.csv`:

   ```powershell
   Get-FileHash -LiteralPath ./report.csv -Algorithm SHA256
   ```

3. Keep the recorded version, digest and downloaded file together. When reviewing a new assessment or scenario revision, create a new draft from the current inputs. Check for stale drafts before approval.

## Import CSV into Excel

In Excel, choose **Data → From Text/CSV**. In the import preview, select UTF-8 encoding and a comma delimiter, then turn off automatic data type detection. Before loading, confirm that the `value` column containing identifiers is set to **Text** to preserve leading zeros in identifiers such as `001234`. When you need to calculate with the data, convert only known numeric fields to numbers. CSV carries no cell types. The available report downloads are CSV, Markdown and HTML.

Report export and solution proposal approval are separate workflows. See [Workbench operations](../../guides/workbench/) for related tasks and preserve the [Public Preview limits](../../project/preview/) when sharing outputs.

Verification: [value and reporting browser flow](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/tests/browser/m05.mjs) · [report implementation](https://github.com/kurikiwoods-coder/Retail-Solution-Workbench/blob/main/core/reports.py).
