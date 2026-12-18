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
| The 100-item sample belongs to 2 Price Families and 4 Margin Families; every item is quoted in MXN | [Q04 result](Q04-P001-S02-100items-Sample.json), checked by script |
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
| D4 | Not applicable | - | - | Dismissed by the user, 2026-12-16 |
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
- Status: Partial
- Answer: The user imported the saved import into the project (2026-12-15): `src/Objects/SADS/custimportcustimport_sads_sample1.xml`, root element `savedcsvimport`.
- Test evidence: `project:validate` (2026-12-15) parsed the file as a `csvimport` object. It did not flag `<queuenumber>1</queuenumber>`, which S7 lists as not supported; the 5 errors found are all dependency errors (see B5). Nothing deployed.

### B5. Create in the UI and import into the project
- Documented (S2): the Import Assistant must set up the map before a script uses it.
- Not found on the page read: Oracle recommending UI creation followed by `object:import` for SDF (S15 snippet only).
- Proposed way to close: do it once and record the result.
- Status: Partial
- Answer: Done by the user in the sandbox Import Assistant, then imported into the project (2026-12-15). The one-row import worked per the user; read-back pending (B13).
- Test evidence: `project:validate` (2026-12-15) FAILED, 11/14 steps, 5 errors, all on the saved import XML: (1) missing reference to the entry form `custform_331_5490848_152`, whose scriptid carries the account number; (2) the manifest must declare the `INVENTORY` feature because `recordtype` is `INVENTORYITEM`; (3 to 5) missing references to `custitem11`, `custitem_alm_preciofinal_cargos` and `custitemalm_articulo_preciocotizacion`, which the XML maps as stored-field columns. The three fields exist under `Objects/Reference/`, which `deploy.xml` does not deploy. Not deployed.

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
- Status: Partial
- Answer: The script ID `custimport_sads_prices_update` was accepted by `CsvImportTask.submit()` (2026-12-16, 4:22 AM): the task was created.
- Test evidence: Execution log of the write run reported by the user: `Import submitted`, status `PENDING`, `submitUsage` 100 (same as the 100 units documented in S3). Whether the import then processes the rows correctly is pending the read-back.

### B10. Trigger option of the saved import
- Not read: whether the import runs scripts and workflows and where that is set in the XML (S7 lists import options).
- Why it matters: A3 and B10 must match for the comparison to be fair.
- Status: Partial
- Answer: In the XML the option is `<runserversuitescript>`, and the user's saved import has it set to `F` (Run Server SuiteScript and Trigger Workflows off). User decision (2026-12-15): `F` was first set only for the tests, and it stays `F`, because the validations belong to the step that calculates and builds the CSV, not to the import. Condition recorded by Claude: the generator must carry every rule that the skipped scripts enforced or derived. Read so far: `drt_control_items_ue` only checks duplicate item names when the name changes (not relevant to price rows); `drt_item_ue` calls `drt_item_cm.setPreciosFinales` on view and after submit; that module was imported on 2026-12-15 and it is not a guard: it derives price levels 1 and 6 from the stored fields (see B14). Skipping it in the import is harmless only if the generator writes consistent stored fields too.
- Not known: whether `F` skips user events and event-triggered workflows when the import is started by `N/task`. Hypothesis; the pages read do not state it. Test: see B14.
- Test evidence:

### B11. Number format in the CSV
- Assumption: decimal point; level 6 needs 4 decimals in the sandbox data.
- Proposed way to close: write one row with 4 decimals and read it back.
- Status: Open
- Answer:
- Test evidence:

### B12. Governance units of the CSV path (added 2026-12-15)
- Efficiency, as defined by the user on 2026-12-15: low consumption of governance units, and no errors caused by data format or field mapping.
- Documented (S3): `submit()` costs 100 units. Units used by the import engine itself: not stated.
- Design consequence: the Scheduled script validates every row before `submit()` (numeric format, required keys, known item, expected price level and currency). Errors that remain would then come from other origins, and B1 matters less; the read-back hypothesis only has to catch those.
- Proposed way to close: record `getRemainingUsage()` before and after `submit()` in the Scheduled script and compare with `usage` from the variant A `summarize`. Units used inside the import engine are probably not observable from the script (hypothesis); the evidence must say so.
- Status: Open
- Answer:
- Test evidence:

### B13. CSV layout and field mapping, proposal for D9 (added 2026-12-15)
- Documented (S25): with Multiple Currencies, Multiple Prices and Quantity Pricing enabled, the pricing key is Currency, Level and Quantity. Updating one price requires identifying both its level and its quantity. A row with only some pricing fields mapped imports none of its prices. "Overwrite Sublists" must stay off. The item is identified by Internal ID or External ID; Name/Number is not stated for pricing. A multi-file import has one pricing row per quantity, level and price combination and repeats the item External ID on every row; a single-file import has one row per item with numbered groups such as `Item Pricing 1: Price Level`. Commas as decimal marks need an Advanced Import Option. The maximum number of decimals is not stated and the documented examples use integers only.
- Hypothesis, single-file layout: one row per item. Columns: item Internal ID; group 1 with Currency, Price Level, Quantity and Price for level 1; group 2 with the same four columns for level 6. The CSV headers are chosen by us; the user maps them in the Import Assistant.
- Not known: the quantity value of the first break (the documented examples use 0, while `itemprice.priceqty` is 1 for the first break in Q1); the currency name and the two price level names exactly as the Import Assistant lists them (Q1 shows `Precio base` and `SUBSIDIARIAS` as `pricelevelname`); whether the Import Assistant can key inventory items by Internal ID; whether the 4 decimals of level 6 survive the import; the default of "Run Server SuiteScript and Trigger Workflows" for a scripted import (not stated in the pages read).
- Proposed way to close: the user builds a one-row sample CSV with the proposed columns, creates the saved import in the sandbox Import Assistant and reports what the mapping screens offer; then the agent imports the object with `object:import` (needs A-07) and reads the XML.
- Status: Partial
- Answer (user, 2026-12-15, with `evidence/sample1.csv` and the imported XML): the one-row import worked. Only the fields the Import Assistant offered were mapped; formula fields are not offered (B14).
- Verified in the files: item identifier is the Internal ID (`ID` mapped to column `internalid`); data handling `UPDATE`; `overwritesublists` F; `overwritemissingfields` F; comma column delimiter; period decimal delimiter; UTF-8. Pricing group 1 only (`INVENTORYITEM:BACKENDPRICING`: Currency, Price, Price Level, Quantity). The row uses Quantity `0`, currency `MXN`, level name `Precio Base`; the account lists the level as `Precio base` in SuiteQL (Q1). The saved import also maps three stored fields and an entry form, which S02 excludes (slice Excludes: writes to stored fields).
- Gaps found: (a) level 6 needs a second pricing group, not mapped yet; (b) six header names in the sample CSV carry a leading space, while the XML column names do not; the generator must emit the exact names of the XML; (c) item 13794 is not in the 100-item snapshot (Q04), so its original values are not in the evidence; (d) read-back of the one-row result is missing: whether a new pricing row was created, and whether Quantity `0` matches the first break that SuiteQL reports as `priceqty` 1.
- Test evidence: Q16 was dismissed (user, 2026-12-15). The question of quantity `0` versus `priceqty` 1 is answered by the variant B run (P001-S02-T03).

### B14. Formula fields and existing flows that write prices (added 2026-12-15, from Q13)
- User report: formula fields are not offered in the Import Assistant. The user's concern: existing workflows and scripts that set and manage prices can change the result of an import if they stay active.
- Verified in `Objects/Reference/`: `custitem_alm_art_preciofinal`, `custitem_precio_sinmargen`, `custitem_alm_art_imp_utilidad`, `custitem_alm_articulo_basedelcalculo`, `custitem_alm_preciounitario_base` and `custitem10` have `storevalue` F and a formula in `defaultvalue`. `custitem11`, `custitem_alm_preciofinal_cargos` and `custitemalm_articulo_preciocotizacion` have `storevalue` T and no formula.
- Verified: the formula of `custitem_alm_art_preciofinal` is `CEIL(ROUND((sinmargen + utilidad + NVL(custitem26,0))*4,6))/4`, which rounds up to 0.25.
- Verified: workflows `customworkflow48` and `customworkflow49` are RELEASED, not inactive, scheduled every 30 minutes and limited by saved searches `customsearch2607` and `customsearch2608`. The first sets `custitem11` from `custitem_alm_art_preciofinal` and the item standard cost fields from `custitem_alm_preciounitario_base`. The second sets `custitem_alm_preciofinal_cargos` from `custitem_precio_sinmargen`. Neither writes price levels.
- Verified: user event `customscript_drt_ci_coto_articulo_ue` is deployed on INVENTORYITEM and LOTNUMBEREDINVENTORYITEM and its description says it writes the stored price fields into the price levels. The project copy of the script never fills `objsubmit`, so its save branch cannot run. `customscript_drt_control_items_ue` is deployed on INVENTORYITEM and only rejects duplicate item names when the name changes.
- Verified: `customscript_ue_margin_system_keeper` (the untracked `UE_Margin_System_Keeper.js`) is deployed on ESTIMATE in TESTING status. It is a discount guard on sales transactions and does not touch items.
- Verified (script `drt_item_ue.js` and module `drt_item_cm.js`, the latter imported with `file:import` on 2026-12-15, user-approved; these files and the XML come from the sandbox): `customscript_drt_item_ue` is RELEASED, deployed on INVENTORYITEM and LOTNUMBEREDINVENTORYITEM, and its execution contexts include USERINTERFACE, CSVIMPORT, MAPREDUCE, SCHEDULED and WORKFLOW. On `beforeLoad` of a view and on every `afterSubmit` it runs `setPreciosFinales`: it loads the item, sets in sublist `price1` (column `price_1_`) level 1 to `custitem11` and level 6 to `custitem_alm_preciofinal_cargos` x 1.05, saves, and on a view redirects to the record.
- Verified in that code: the factor 1.05 explains the sandbox finding that level 6 equals the stored cargos value x 1.05 in 100 of 100 sample items. DEC-07 and the reference case use 1.08 (production). Consistent with the user's explanation that production has changes the sandbox lacks. The code does not explain why level 1 differs from `custitem11` in 95 of 100 items; open.
- Inference from the code and deployment: with that user event active, a write to levels 1 and 6 that does not also set `custitem11` and the cargos field consistently is overwritten at the next save of the item (variant A, any context listed) or at the next view in the UI (variant B too). In variant A the overwrite is immediate, inside the same `save`. Not tested in the account.
- Verified later (2026-12-15, decoded definitions): both saved searches filter only item type Inventory Part and Non-inventory Part, so workflows 48 and 49 rewrite every such item every 30 minutes.
- Not known: whether the account copy of each script equals the project copy (the user states production has deployments the sandbox lacks); whether `runserversuitescript` F skips user events and event workflows in a scripted import (B10).
- Inference: the workflows do not touch price levels 1 and 6, so the S02 writes are not exposed to them. A stored field written to a value that differs from its formula result is probably reverted within 30 minutes if the item meets the search criteria. That applies to both variants and belongs to the engine design (S03), not to the choice between variants.
- Inference: a script `save` in variant A runs the user events deployed on INVENTORYITEM with no switch to skip them in the pages read; a scripted import with `runserversuitescript` F may skip them. Governance cost and side effects of those events then count against A and not against B. Unverified.
- Proposed way to close: (1) read-back of the one-row import (Q16); (2) criteria of `customsearch2607` and `customsearch2608` (Q15); (3) in the A and B runs, compare the script execution logs of the item user events and the system notes of the sample items.
- Decision (user, 2026-12-15): workflows 48 and 49 will be disabled and replaced by functions in the project's Client Script or User Event; the saved searches become useless; every component of the price calculation fields is controlled from this project and any other element is disabled. Recorded as DEC-18 in the plan, with P001-F08 to P001-F10 in TESTS.md. The slice S02 was widened to write the stored fields and levels consistently.
- Status: Resolved by decision; the run evidence is still pending (P001-S02-T10).
- Answer: see the decision above.
- Test evidence:

## Gap: both variants

### M1. End-to-end time measured the same way
- Hypothesis: use the minimum and maximum `lastmodifieddate` of the sample items as the effective write duration in both variants; for B, compare with the start and end shown on the Job Status page (S4). The time granularity of that field is unverified.
- Also available for A: `seconds` from `summarize`.
- Status: Dismissed as a decision measure (user, 2026-12-15: run time is not an important criterion; efficiency is governance units and no format or mapping errors). Run time is still recorded as slice evidence.
- Answer:
- Test evidence:

## Research update 2026-12-15

Added by the agent after the user approved Q2. The pages were read through subagent summaries, so each fact below should be checked against the live page before it goes into a formal deliverable. The user answers in the Questions table are unchanged.

### New sources

| ID | Page | Supports |
| --- | --- | --- |
| S16 | [N/task Module members](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4345787858.html) | Members of `CsvImportTask`, `CsvImportTaskStatus`, `MapReduceScriptTask`; `submit()` restriction |
| S17 | [task.TaskStatus](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4345807357.html) | Enum values |
| S18 | [Map/Reduce summarize context](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4685231336.html) | `seconds`, `usage`, `yields`, `concurrency`, `mapSummary.errors` |
| S19 | [Map/Reduce deployment settings](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1509578980.html) and [processors](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1518131145.html) | Concurrency Limit, Buffer Size, Yield After Minutes |
| S20 | [Map/Reduce config options](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_1517279521.html) | `retryCount` 0 to 3, `exitOnError` |
| S21 | [MapReduceScriptTaskStatus](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4345798546.html) | `stage`, count methods |
| S22 | [record.load](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4267258486.html), [Record.save](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4267286323.html), [record.submitFields](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4267283788.html) | Usage units, options, no sublist edits in `submitFields` |
| S23 | [setMatrixSublistValue](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4600551458.html), [getMatrixSublistValue](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4599712373.html), [setCurrentMatrixSublistValue](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_4600520541.html) | Matrix sublist methods |
| S24 | [Importing Pricing Data for Items](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N377331.html) | Keys for the Item Pricing sublist |
| S25 | [Multiple price levels and quantities example](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N379537.html), [Quantity pricing schedules example](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N380976.html), [Notes about Items Imports](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N372644.html), [Tips for Using Numbers in CSV Files](https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_N453795.html) | CSV layout for item pricing, update rules, number format. The "Formatting for Item Pricing CSV Files" page (section_N379333) returned 404 and was not read |

### Findings by gap

| Gap | Finding | Source | Still open |
| --- | --- | --- | --- |
| A1 | Standard mode writes a matrix price with `setMatrixSublistValue` (`sublistId`, `fieldId`, `column`, `line`, `value`). Dynamic mode uses `selectLine`, `setCurrentMatrixSublistValue`, `commitLine`. Indexes start at 0. Matrix methods cost no units. No item-pricing example is documented. | S23 | Which `sublistId` is MXN, which `column` is quantity 1 and which `line` is level 1 or 6. The read-only probe is meant to answer this. |
| A2 | For "all other records": `record.load` 5 units, `Record.save` 10, `record.submitFields` 5. The pages do not name inventory items; treating them as "other records" is an inference. Load plus save is 15 units per item. `submitFields` cannot edit sublist line fields, so a price write needs load and save. | S22 | Measured `usage` in `summarize`. |
| A3 | `Record.save` options are `enableSourcing` (default false) and `ignoreMandatoryFields` (default false). No option to disable User Events or workflows is documented. | S22 | Side effects, by before and after comparison. |
| A4 | `mapSummary.errors` and `reduceSummary.errors` are iterators read with `iterator().each((key, error, executionNo) => ...)`. The error object properties are not described ("the full serialized error"). `retryCount` takes 0 to 3; `exitOnError` is false by default. | S18, S20 | Shape of the error object; test with the 5 failure cases. |
| A5 | Concurrency Limit applies only to map and reduce; default 2; accounts without SuiteCloud Plus have 2 processors; maximum by tier is 5, 15, 30 or 60 processors; Buffer Size 1, 2, 4, 8, 16, 32 or 64. The pages disagree on the default and the tier rule. One deployment does not accept several unfinished submissions. `MapReduceScriptTaskStatus` exposes `stage` and count methods. | S19, S21 | Which limit applies in the sandbox; read `concurrency` from `summarize`. |
| B1 | `CsvImportTask` members are `id`, `importFile`, `linkedFiles`, `mappingId`, `name`, `queueId` and `submit()`; `CsvImportTaskStatus` has `status` and `taskId`. No member exposes the response file or per-row errors, and no other API for it is documented in the pages read. | S16 | Whether the response file lands in the File Cabinet or anywhere else a script can reach. Fallback hypothesis: read-back with SuiteQL. |
| B2 | Confirmed: `submit()` can be used only in bundle installation scripts, Scheduled scripts and RESTlets. | S16 | None |
| B3 | `task.TaskStatus` values: `COMPLETE`, `FAILED`, `PENDING`, `PROCESSING`. | S17 | None |
| B6 | With Multiple Currencies, Multiple Prices and Quantity Pricing all enabled (S01 account features), the key is the combination Currency, Level and Quantity. Currency must be mapped when Multiple Currencies is enabled. Do not enable "Overwrite Sublists" for imports with item pricing data. A row with only some price fields mapped imports none of its prices. | S24 | Exact CSV header names and the item key column (header pages not read). |
| B7 | `queueId` is documented as overriding the Queue Number option, while the task object page says one thread and one queue are used. The documents do not reconcile the two. | S16, S2 | Behavior in a test. |
| B9 | `mappingId` accepts the script ID or the internal ID of the saved import map. | S16 | Try the script ID of the imported XML. |
| M1 | The answer to Q7 says run time is not an important criterion; precision and efficiency are. Slice criterion 3 still ranks variants by run time. | User, 2026-12-15 | Define "efficiency": usage units, items per unit, error rate or another measure. Then decide whether criterion 3 and M1 change. |

Gaps A1, A4, A5, B1, B4, B5, B6, B8, B10 and B11 stay `Open`. B2, B3 and B9 are documented and can be marked closed once the user agrees.

## Questions for the user

A question is marked `Resolved` when it was decided, applied, dismissed as a risk or recorded as a finding; the Answer says where. Questions without that mark are open.

| ID | Question | Answer |
| --- | --- | --- |
| Q1 | Update criterion 0 of the slice with B2 (only a Scheduled script can submit) and B4 (`savedcsvimport`)? | Yes Resolved: applied to slice criterion 0. |
| Q2 | Read the pending Oracle pages (N/task members, `TaskStatus`, pricing keys, `MapSummary`, load/save/submitFields)? They are read-only. | Yes Resolved: done; results are in the Research update section. |
| Q3 | Prepare a read-only run of the variant A adapter to close A1? It needs deployment to the sandbox (A-04). | Yes Resolved: deferred; superseded by Q9. |
| Q4 | Approve the 5 failure cases: the items with the highest IDs in the sample (12965, 12967, 13833, 14267, 39405)? The failure is injected in the payload, not in the item. | Approve Resolved: applied to the slice Includes. |
| Q5 | Is a sample of 2 families, all quoted in MXN, enough for this spike? Quote currency does not change how levels are written, but USD items are not exercised. | Yes Resolved: risk dismissed, P001-R09 in TESTS.md. |
| Q6 | Withdrawn. | Dismissed (user, 2026-12-16): out of scope. |
| Q7 | Accept M1 (item `lastmodifieddate`) as the common time measure, to be verified in the first run? | the time measure is not a important criteria for the project, the presicion and eficiency is the main criteria. Resolved: replaced by Q11; applied to slice criterion 3. |
| Q8 | Move the Q03 and Q04 JSON files into this `evidence/` folder so all evidence sits together? | yes Resolved: done. |
| Q9 | Deploy the variant A probe to the sandbox now (A-04)? | Not now; the user prefers to continue with variant B (CSV) first (2026-12-15). Resolved: applied; the slice runs variant B first. |
| Q10 | Add `SERVERSIDESCRIPTING` as a required feature in `src/manifest.xml`? | Approved (2026-12-15); done. Resolved: done. |
| Q11 | What does "efficiency" mean in criterion 3? | Low consumption of governance units, and no errors from data format or field mapping (2026-12-15); criterion 3 updated. Resolved: applied to slice criterion 3. |
| Q12 | Acceptance criterion 4 of the slice lists time, items written and failed, failure reasons and side effects, but not governance units. Add "governance units consumed per variant"? Acceptance criteria changes send the slice back to `proposed` (WORKFLOW, During a slice). | No (2026-12-15). Criterion 4 stays as is; the slice stays `in-progress`. Resolved: decision recorded in the slice Dependencies. |
| Q13 | Can you build a one-row sample CSV with the B13 columns and create the saved import in the sandbox Import Assistant? Please report the item identifier options, the first quantity break value, and the exact names of the MXN currency and of price levels 1 and 6. | Done (2026-12-15): `evidence/sample1.csv` and the imported XML. Results in B13 and B14. Formula fields are not offered for mapping. Resolved: finding P001-F10, gaps B13 and B14, and the variant B mapping in the slice Includes. |
| Q14 | Do the sample items have an External ID? It matters only if the multi-file layout is needed. | Not needed (Claude, 2026-12-15): the single-file layout keyed by Internal ID worked in the user's one-row import. Resolved: closed as not needed; the user can reopen it. |
| Q15 | Can you give the criteria of the saved searches `customsearch2607` and `customsearch2608` (they limit workflows 48 and 49)? They are not in the project. | No longer needed (user, 2026-12-15): workflows 48 and 49 will be disabled and replaced by functions in the project's Client Script or User Event; the saved searches become useless; every component of the price calculation fields is controlled from this project and any other element is disabled. Resolved: decision DEC-18 in the plan; P001-F08 and P001-F09 in TESTS.md. |
| Q16 | Can you run the read-back of item 13794 (query in the chat of 2026-12-15) and paste the result? It shows whether the one-row import changed level 1 or added a row. | Not needed (user, 2026-12-15): the sandbox has inconsistencies from outdated or manually edited elements; the discrepancies are not the focus. Resolved: risk dismissed, P001-R08 in TESTS.md. The question of quantity 0 versus `priceqty` 1 stays and is answered by the variant B run (P001-S02-T03). |
| Q17 | For the spike, may the saved import map only the item Internal ID and two pricing groups (level 1 and level 6), removing the entry form and the three stored-field mappings? It clears 4 of the 5 validation errors and matches the slice Excludes. The `INVENTORY` manifest feature is still needed (A-06). | Superseded by Q18 (2026-12-15): `drt_item_ue` derives levels 1 and 6 from the stored fields, so the stored-field mappings may be needed. Resolved: superseded by Q18. |
| Q18 | How should S02 handle the active `drt_item_ue`? (a) The spike writes `custitem11` and the cargos field consistently with levels 1 and 6, so the user event derives the same levels; this widens the slice scope (Excludes) and the workflows 48 and 49 may revert the stored fields within 30 minutes. (b) The user sets the `drt_item_ue` deployments to not run in the sandbox during the test window and restores them after; levels are then the only fields written, but the test does not show production conditions. (c) Another way. | (a) (user, 2026-12-15): widen this slice instead of changing a later one, and update the documentation to match. Resolved: slice rewritten and back to `proposed`; DEC-18, P001-F09 to P001-F11 and P001-R08 to P001-R10 recorded; test cases P001-S02-T02, T03, T05, T09 and T10 changed or added. |
| Q19 | Add `<feature required="true">INVENTORY</feature>` and manifest dependencies on the item fields `custitem11` and `custitem_alm_preciofinal_cargos` to `src/manifest.xml` (A-06)? Together with the re-authored saved import it clears the 5 validation errors. The syntax of the object dependencies is verified with `project:validate`. | Approved (user, 2026-12-15) for `INVENTORY` and the two item fields. Resolved: recorded in the slice Dependencies; applied once the slice is in progress, because the workflow gate allows no code change without an active slice. The dependencies of the two workflows are not covered; see Q24. |
| Q20 | Will you set workflows 48 and 49 inactive in the sandbox before the first write, and decide afterwards whether to restore them? Without that, the stored fields can be reverted within 30 minutes (P001-R10). | Changed (user, 2026-12-15): download workflows 48 and 49 and deploy them as inactive instead of toggling them by hand, with a note to verify scriptids before production. Resolved: slice Includes and criterion 7, case P001-S02-T11, mitigation of P001-R10 and risk P001-R11 in TESTS.md, and the P001-S08 candidate row of the plan. |
| Q21 | Do you confirm the test value rule of the slice (proposal by Claude): +0.25 on `custitem11` and `custitem_alm_preciofinal_cargos`; level 1 = new `custitem11`; level 6 = new cargos x 1.05 rounded to 4 decimals, with the factor taken from the sandbox module and not from DEC-07 (1.08)? | No (user, 2026-12-15): the test levels must use the same calculation as production (level 6 = ROUND(cargos x 1.08, 2)). Fields and rules that differ in the sandbox do not change the objective or the expected result in production. Resolved: slice test value rule and criteria rewritten; risk P001-R12 in TESTS.md. |
| Q22 | Do you confirm the `spike/` subfolder name under `src/FileCabinet/SuiteScripts/SADS_Pricing_Matrix_Calculator/`? AGENTS.md lists subfolders as PENDING. | Accepted (user, 2026-12-15). Resolved: applied to the slice Includes. AGENTS.md still lists subfolders as PENDING; updating it needs its own fast-track. |
| Q23 | Do you confirm the tie-break: if both variants consume the same governance units, Map/Reduce is chosen (assumption in the slice)? | No (user, 2026-12-15): Map/Reduce does not win ties. The spike checks whether the CSV can be automated; Map/Reduce is used only if that automation fails at some point. Resolved: slice Decision criteria and DEC-03 rewritten; efficiency is recorded, not ranked. |
| Q24 | The two inactive workflows reference 2 saved searches, 3 fields the project does not own, and possibly features. May those be declared as manifest dependencies (A-06) without importing them? If the validation asks for more or fails, may the workflows be set inactive in the UI instead? | Preferred (user, 2026-12-15): let the validation report the error and download the objects that are needed; the user does not know which fields are involved. Tried on 2026-12-15 and it cascades (P001-F12). Resolved as an instruction; the consequence is open in Q28. |
| Q25 | Two more elements write or round price fields: the user event `customscript_drt_item_ue` (level 6 x 1.05, runs in every context, P001-F09) and the workflow `customworkflow_alm_precios_a_centesimas` (rounds price fields and the item rate to 2 decimals after every save, P001-F13). Do you want them deployed inactive in the sandbox before the writes (needed for Map/Reduce, which cannot skip them), and do you add the workflow to DEC-18 and to P001-S07? | Instruction (user, 2026-12-15, "a clear instruction to deactivate"): the user deactivates the four sandbox elements before the first write. DEC-18 covers any other writer. Resolved: slice Includes and case P001-S02-T11; the workflow is added to DEC-18 and to the P001-S08 row. |
| Q26 | Gate (d) of criterion 0: does a read-back query (intended versus actual values after the import) count as obtaining the import results by script, or must the results come from the import job itself? |  Yes (user, 2026-12-15): a read-back counts. In addition, when not all rows import (message not "n of n imported" or percent below 100), the queue record should show the job message and, if possible, a direct link to the response CSV. Whether a script can read those is not verified. |
| Q27 | Withdrawn. | Dismissed (user, 2026-12-16): out of scope. |
| Q28 | Dependencies of the two inactive workflows: downloading cascades (25 errors; objects with prefix 4601 probably belong to a SuiteApp). Options: (1) declare the 2 saved searches and the 3 fields as manifest object dependencies, approve the features `WORKFLOW` and `GROSSPROFIT` (A-06), and remove the 5 downloaded XML from `src/Objects/SADS/`; (2) set both workflows inactive in the UI and remove the workflow copies and the 5 downloads; (3) another way. | Resolved: the route of declaring or downloading dependencies is dropped; the workflows are deactivated by hand in the sandbox UI (slice Includes). The 7 files created for it in `src/Objects/SADS/` are removed once the user approves the deletion. |

## Test log

| Date | Gap | Procedure | Result | Run by |
| --- | --- | --- | --- | --- |
| 2026-12-15 | A1 | `npm test` on the probe modules and the Map/Reduce entry, with a fake `N/record` | 3 suites, 20 tests passed. Fakes only; nothing ran in NetSuite | Claude |
| 2026-12-15 | D6 | `suitecloud project:validate` against Almetal_SB, after adding the `SERVERSIDESCRIPTING` manifest feature | 17/17 steps, 0 errors. First run failed 10/13 on the missing feature. Nothing deployed | Claude |

## Limits of this research

- Oracle pages were read through subagent summaries; the figures were checked against quotes, but the agent did not open the pages.
- Two community threads timed out and give no evidence.
- Nothing here has been tested in the account. Every item marked `Open` needs a test or a page not yet read.
