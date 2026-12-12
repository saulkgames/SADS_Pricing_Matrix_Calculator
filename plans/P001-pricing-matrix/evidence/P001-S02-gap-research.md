# P001-S02 gap research: variant A (Map/Reduce) and variant B (CSV import)

Slice: [P001-S02](../P001-S02-mr-vs-csv-spike.md). Created 2026-12-12. This file is not part of the documentation template; it persists research context, open questions, sources and test evidence for the slice, like [P001-S02-item-queries.md](P001-S02-item-queries.md). Nothing here changes the slice file until the user decides.

## How to use this document

1. Write answers under each `Answer:` line. Spanish is fine.
2. Put test results under `Test evidence:` with the command or procedure, the date and the result.
3. Status values: `Open`, `Answered`, `Verified by test`, `Dismissed` (with reason and date).
4. Evidence levels used below:

| Level | Meaning |
| --- | --- |
| Documented | Stated in an Oracle page; the source ID is given. |
| Not stated | The page read does not say it. It is not evidence of absence. |
| Assumption | Written by the agent without a source. |
| Hypothesis | A proposed way to measure or work around something; not verified. |

## Sources

How each page was read: "page" means a subagent fetched the page and reported quotes; the agent did not open it directly. "Snippet" means a web search summary only.

| ID | Page | Supports | Read |
| --- | --- | --- | --- |
| S1 | [CsvImportTaskStatus](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4345798793.html) | `status` and `taskId` are the only members; `checkStatus` takes the task ID | page; also pasted by the user |
| S2 | [task.CsvImportTask](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4345798668.html) | Import Assistant needed for the map; 25,000 record limit; one thread and one queue; example members `mappingId`, `importFile`, `linkedFiles` | page |
| S3 | [CsvImportTask.submit()](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_5594909667.html) | Queues the task and returns an ID; errors go to the CSV response file; 100 units; bundle installation, Scheduled and RESTlet only | page |
| S4 | [Checking CSV Import Status](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N350581.html) | Job Status page, `results.csv` link, one email per job that cannot be turned off, 30 days and 1,000,000 jobs retention | page |
| S5 | [CSV Import Error Reporting](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N353446.html) | Post-processing errors arrive in an email zip | page |
| S6 | [Supported Sublist Imports](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N439528.html) | Items > Pricing sublist is importable, updatable by currency, quantity and level | page |
| S7 | [SDF saved CSV import options](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1519144045.html) | Queue Number not supported in SDF; `custimport` prefix; XML holds no CSV data; `DUPLICATES` dependency | page |
| S8 | [Pricing Sublist](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1502207768.html) | Sublist IDs `price`, `price1`...; `pricelevel` field; select, set matrix value, commit line | page |
| S9 | [Map/Reduce Governance](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4480364878.html) | Per-stage units and time limits; yield limits | page |
| S10 | [Map/Reduce Error Handling](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1499299768.html) | An uncaught error ends that invocation; other pairs continue | page |
| S11 | [Map/Reduce Yielding](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1518645558.html) | Yield is automatic | page |
| S12 | [User Event Script Type](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4387799721.html) | User Events run on create, load, update, copy, delete or submit | page |
| S13 | [N/record Module](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4267255811.html) | `submitFields` is described for body fields | page |
| S14 | [SuiteScript Governance and Limits](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/chapter_N3350651.html) | Units are per API; limits live in method topics | page |
| S15 | Web search summary on SDF saved imports | Claim that Oracle recommends creating the map in the UI and importing it into the project | snippet only; not found on the page read (see B5) |

Pages not read yet: [N/task Module](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4345787858.html) (member lists), the `task.TaskStatus` enum page, "Keys for Item Pricing Sublist", the `MapSummary` page, the `record.load`, `record.save` and `submitFields` method pages, the `savedcsvimport` XML reference (SDFxml_2642962146), and two Oracle community threads that timed out (price levels by script; CSV import notification email).

## Known context

| Fact | Basis |
| --- | --- |
| 2,938 eligible items in 126 Price Families; the largest family has 192 items | Q2 and Q3 in [item queries](P001-S02-item-queries.md) |
| The 100-item sample belongs to 2 Price Families and 4 Margin Families; every item is quoted in MXN | [Q04 result](../Q04-P001-S02-100items-Sample.json), checked by script |
| `itemprice` columns include `pricelevel`, `item`, `priceqty`, `price`, `currencypage`, `pricelevelname`; first quantity break is `priceqty = 1` | Q1 |
| Sandbox values differ from the production reference case because production has deployments the sandbox lacks | User, 2026-12-11 |
| Existing automation in the sandbox: `customworkflow_alm_precios_a_centesimas` runs after submit on item create and edit in all contexts; `customworkflow48` and `customworkflow49` rewrite stored copies every 30 minutes | [P001-S01](../P001-S01-sdf-discovery.md) Evidence |
| The saved CSV import used today was deleted from both accounts; it can be recreated | User, 2026-12-12 |

## Dependencies

| ID | Dependency | Variant | Owner | State |
| --- | --- | --- | --- | --- |
| D1 | 100-item sample and snapshot (Q04) | A, B | Done | Ready |
| D2 | Read-back SuiteQL on `itemprice` with `priceqty = 1` and `currencypage = 1`, compared to 4 decimals | A, B | Agent | To write |
| D3 | Test rule (original + 0.25) and 5 designated failure cases | A, B | User approves | Proposed, see Q4 |
| D4 | Restore mechanism from the snapshot | A, B | Agent | To design, see Q6 |
| D5 | Approvals A-04, A-05, A-07, each asked when reached | A, B | User | Pending |
| D6 | `deploy.xml` `*` includes the `spike/` subfolder | A, B | Agent | Unverified |
| D7 | Map/Reduce script object, deployment XML and script file | A | Agent | To create |
| D8 | How the sample reaches the Map/Reduce (File Cabinet file or parameter) | A | Joint | Open design decision |
| D9 | CSV layout and mapping to price levels 1 and 6 | B | Agent proposes, user confirms | To define |
| D10 | Saved import created in the Import Assistant, then brought in with `object:import` into `src/Objects/SADS/` | B | User, then agent | Pending D9 |
| D11 | Scheduled script that builds the CSV and calls `submit()` (see B2) | B | Agent | To create |
| D12 | File Cabinet folder for the CSV files and permissions of the executing role | B | Joint | To define |

## Architecture considered for variant A

Spike code lives in `spike/` under `src/FileCabinet/SuiteScripts/SADS_Pricing_Matrix_Calculator/`. The structural style is ports and adapters, as in AGENTS.md. The adapter is the only piece that differs between variants.

| Component | Proposed file | Responsibility |
| --- | --- | --- |
| Pure rule | `SADS_CM_spike_rules.js` | Computes the test value. No `N/` imports. Tested with Jest. |
| Write port | Interface inside the rules module | `writeLevels(itemId, level1, level6)` returns success or an error with reason. |
| Adapter | `SADS_CM_spike_item_writer.js` | Uses `N/record`: loads the item, finds the lines for levels 1 and 6, sets the matrix price, commits the line, saves. |
| Entry point | `SADS_MR_spike_price_write.js` | Thin. One key per item. `map` calls the port and writes the result; `summarize` collects counts, errors, `seconds`, `usage`, `yields`, `concurrency`. |
| Output | JSON results file in File Cabinet | Slice evidence. No queue record yet (S03). |

One key per item keeps each `map` invocation inside its 1,000-unit limit (S9). This is an assumption until the unit cost of load and save is known (A2).

## Gaps: variant A (Map/Reduce)

### A1. Writing price levels 1 and 6 with Multiple Currencies and Quantity Pricing
- Documented (S8): the sublist ID is `price` without Multiple Currencies, and `price1`, `price2`... with it; `pricelevel` is a sublist field; the pattern is select the line, set the matrix value, commit the line.
- Not stated: setting a price by price level ID instead of line index; which sublist is MXN; a silent-failure warning.
- Proposed way to close: iterate lines and match `pricelevel`; confirm the MXN sublist in the Records Browser; first run read-only (needs A-04), then one item (needs A-05).
- Status: Open
- Answer:
- Test evidence:

### A2. Governance units of load and save
- Documented (S14): units are per API and live in each method topic.
- Not stated: the units of `record.load`, `record.save`, `submitFields`.
- Proposed way to close: read the three method pages; record `usage` from `summarize`.
- Status: Open
- Answer:
- Test evidence:

### A3. Side effects of saving an item
- Documented (S12): User Events run whenever a record is created, loaded, updated, copied, deleted or submitted.
- Not stated: whether workflows run on save by script; any option to disable triggers.
- Proposed way to close: compare all item fields before and after each run; read the `record.save` options page.
- Status: Open
- Answer:
- Test evidence:

### A4. Errors per key
- Documented (S10): an uncaught error ends that invocation; other key-value pairs continue; `retryCount` and `exitOnError` exist.
- Not stated: the shape of `mapSummary.errors` in `summarize`.
- Proposed way to close: read the `MapSummary` page; run with the 5 failure cases.
- Status: Open
- Answer:
- Test evidence:

### A5. Concurrency and limits
- Documented (S9): `getInputData` 10,000 units and 60 min; `map` 1,000 units and 5 min; `reduce` 5,000 units and 15 min; `summarize` 10,000 units and 60 min; yield is automatic (S11).
- Not stated: maximum concurrent processors or queues.
- Proposed way to close: record `concurrency` and `yields` from `summarize`.
- Status: Open
- Answer:
- Test evidence:

## Gaps: variant B (CSV import by script)

### B1. Per-row results from a script
- Documented: `CsvImportTaskStatus` has only `status` and `taskId` (S1). Errors are recorded in the CSV response file (S3). The Job Status page links a `results.csv` with the records not processed, and one email per job reports counts (S4). Post-processing errors arrive as an email zip (S5).
- Not stated: any API or record that lets a script read the response file or the per-row errors.
- Hypothesis: after the status is complete, read back the items with SuiteQL to learn which ones did not change. It gives no failure reason.
- Proposed way to close: read the N/task member list; run once with the 5 failure cases and look for any accessible artifact.
- Status: Open
- Answer:
- Test evidence:

### B2. Who can call `submit()`
- Documented (S3): only bundle installation scripts, Scheduled scripts and RESTlets; 100 units; error `FAILED_TO_SUBMIT_JOB_REQUEST_1`.
- Consequence: the CSV generator must be a Scheduled script. A Map/Reduce or a Suitelet cannot submit the import; a Suitelet would trigger the Scheduled script with a script task. The plan Components row for the processor does not say this yet.
- Status: Documented
- Answer:
- Test evidence:

### B3. Status values
- Documented (S1, S3): the status is a `task.TaskStatus` value; only `FAILED` appears in the example.
- Not stated: the full enum.
- Proposed way to close: read the `TaskStatus` page.
- Status: Open
- Answer:
- Test evidence:

### B4. Saved import as an SDF object
- Documented (S7): the SDF object is `savedcsvimport`; the `scriptid` uses the prefix `custimport` and must match the XML file name; Queue Number is not supported; the XML has no CSV data.
- Correction: earlier messages wrote `csvimport`; the documented name is `savedcsvimport`. Whether `object:list --type` accepts that value is unverified.
- Proposed way to close: `suitecloud object:list` for that type (needs A-07).
- Status: Open
- Answer:
- Test evidence:

### B5. Create in the UI and import into the project
- Documented (S2): the Import Assistant must set up the map before a script uses it.
- Not found on the page read: Oracle recommending UI creation followed by `object:import` for SDF (S15 snippet only).
- Proposed way to close: do it once and record the result.
- Status: Open
- Answer:
- Test evidence:

### B6. Item pricing in a CSV import
- Documented (S6): Items > Pricing is importable and selectively updatable by Currency, Quantity and Level, depending on enabled features.
- Not read: the "Keys for Item Pricing Sublist" page; whether Inventory Item is a record type of the import.
- Proposed way to close: read the keys page; try one row.
- Status: Open
- Answer:
- Test evidence:

### B7. Limits
- Documented (S2): 25,000 records per scripted import (the account has 2,938 eligible items); one thread and one queue; `submit()` costs 100 units (S3).
- Not stated: file size and concurrent imports.
- Status: Documented, partly open
- Answer:
- Test evidence:

### B8. Emails
- Documented (S4): every CSV import job sends an email and it cannot be turned off.
- Not stated: the recipient of a job started by a script.
- Consequence: each production run would send an email; to be observed.
- Status: Open
- Answer:
- Test evidence:

### B9. Value of `mappingId`
- Documented (S2): the example sets a number; the Job Status text calls it the "Script ID for import map".
- Hypothesis: the `scriptid` of the imported XML works as `mappingId`.
- Proposed way to close: try it.
- Status: Open
- Answer:
- Test evidence:

### B10. Trigger option of the saved import
- Not read: whether the import runs scripts and workflows and where that is set in the XML (S7 lists import options).
- Why it matters: A3 and B10 must match for the comparison to be fair.
- Status: Open
- Answer:
- Test evidence:

### B11. Number format in the CSV
- Assumption: decimal point; level 6 needs 4 decimals in the sandbox data.
- Proposed way to close: write one row with 4 decimals and read it back.
- Status: Open
- Answer:
- Test evidence:

## Gap: both variants

### M1. End-to-end time measured the same way
- Hypothesis: use the minimum and maximum `lastmodifieddate` of the sample items as the effective write duration in both variants; for B, compare with the start and end shown on the Job Status page (S4). The time granularity of that field is unverified.
- Also available for A: `seconds` from `summarize`.
- Status: Open
- Answer:
- Test evidence:

## Questions for the user

| ID | Question | Answer |
| --- | --- | --- |
| Q1 | Update criterion 0 of the slice with B2 (only a Scheduled script can submit) and B4 (`savedcsvimport`)? | |
| Q2 | Read the pending Oracle pages (N/task members, `TaskStatus`, pricing keys, `MapSummary`, load/save/submitFields)? They are read-only. | |
| Q3 | Prepare a read-only run of the variant A adapter to close A1? It needs deployment to the sandbox (A-04). | |
| Q4 | Approve the 5 failure cases: the items with the highest IDs in the sample (12965, 12967, 13833, 14267, 39405)? The failure is injected in the payload, not in the item. | |
| Q5 | Is a sample of 2 families, all quoted in MXN, enough for this spike? Quote currency does not change how levels are written, but USD items are not exercised. | |
| Q6 | Restore: rewrite levels 1 and 6 from the snapshot using the variant A adapter? | |
| Q7 | Accept M1 (item `lastmodifieddate`) as the common time measure, to be verified in the first run? | |
| Q8 | Move the Q03 and Q04 JSON files into this `evidence/` folder so all evidence sits together? | |

## Test log

| Date | Gap | Procedure | Result | Run by |
| --- | --- | --- | --- | --- |
| | | | | |

## Limits of this research

- Oracle pages were read through subagent summaries; the figures were checked against quotes, but the agent did not open the pages.
- Two community threads timed out and give no evidence.
- Nothing here has been tested in the account. Every item marked `Open` needs a test or a page not yet read.
