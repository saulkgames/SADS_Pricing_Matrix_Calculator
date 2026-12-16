# P001-S02: Map/Reduce vs CSV import write spike

- Status: closed
- Plan: [P001](plan-pmc.md)

## Objective
Determine on a sandbox sample of 100 inventory items whether a scripted CSV import can write the stored price fields `custitem11` and `custitem_alm_preciofinal_cargos` and price levels 1 and 6 fully automated, and fall back to a Map/Reduce write if it cannot, so DEC-03 is decided on evidence.

## Includes
- Select the sample with a read-only SuiteQL query, run by the user because the agent cannot authenticate the NetSuite connector: 100 inventory items that have a Price Family, a Margin Family and a quote currency, of which 95 are valid cases and 5 are deliberate failure cases (an invalid value in the write payload). The failure cases are items 12965, 12967, 13833, 14267 and 39405, the highest IDs of the sample (approved by the user in the gap research, Q4). The query and the 100 item IDs go in Evidence.
- Count, with read-only SuiteQL, the inventory items per Price Family in the sandbox, to extrapolate run time to the largest family.
- Snapshot the original values of the sample before any write: price levels 1 and 6 (first quantity break, MXN), `custitem11` and `custitem_alm_preciofinal_cargos`. The snapshot is the Q04 result file `evidence/Q04-P001-S02-100items-Sample.json` in this plan folder; the project keeps every artifact used by a plan inside its plan folder (user, 2026-12-11).
- Test value rule, identical in both variants. The calculation is the production one (user, 2026-12-15): test input = original + 0.25 on `custitem11` and on `custitem_alm_preciofinal_cargos`; written `custitem11` = CEIL(ROUND(test input x 4, 6)) / 4 (RN-06 rounding); written `custitem_alm_preciofinal_cargos` = ROUND(test input, 2); level 1 = written `custitem11`; level 6 = ROUND(written `custitem_alm_preciofinal_cargos` x 1.08, 2) (RN-07). It needs no engine. Sandbox values that differ from production do not change the objective or the expected result.
- Shared rules: the checks run when the CSV is generated (RN-06 rounding of the final price, RN-07 level 6, numeric format, required values) live in a pure module `SADS_CM_spike_price_rules.js` with Jest tests. The item Client Script and User Event reuse the same rules as guards against manual errors from the UI (DEC-19, P001-S08).
- Spike variant B, first: a Scheduled script that generates a CSV file and starts a saved CSV import through `N/task`, writing the test values. The saved import maps the item Internal ID, `custitem11`, `custitem_alm_preciofinal_cargos` and two pricing groups (group 1 for level 1, group 2 for level 6; Currency, Price Level, Quantity and Price). The user re-authors it once in the sandbox UI from the existing `custimportcustimport_sads_sample1` (remove the entry form and the quote field mapping, add group 2, keep "Run Server SuiteScript and Trigger Workflows" off by user decision of 2026-12-15). It is brought into the project with `suitecloud object:import` into `src/Objects/SADS/`. From then on it is deployed as XML and run only by script through `N/task`. The generator validates every row before `submit()`: exact header names of the XML, period as decimal mark, no empty required cell, and the currency and price level names, so the errors left after the import come from other origins (user, 2026-12-15).
- Spike variant A, only if variant B fails a gate of criterion 0: a Map/Reduce script that loads each item, sets the two stored fields and price levels 1 and 6 (first quantity break, MXN) to the test values and saves it. The probe and its tests already exist in `spike/` and are not deployed.
- The spike is a feasibility check, not a ranking of the variants (user, 2026-12-15): the scripted CSV import is the choice if it can be automated end to end; Map/Reduce is the choice if its automation fails at any point.
- Run each variant that is needed once on the same 100 items.
- Record per variant that ran: end-to-end time, governance or yield behavior, items written, items failed, whether the failure reason of each item is readable by script, every field that changed on the items besides the four written ones, whether `customscript_drt_item_ue` ran (execution log) and the usage it consumed, apart from the variant (whether a user event run inside a save counts in the usage of the calling script is unverified), and whether workflows 48 and 49 changed the stored fields before the read-back. These measures are evidence; they do not rank the variants.
- Apply the decision criteria below, write DEC-03 in the plan, and update P001-R04 in TESTS.md.
- Spike code lives in a `spike/` subfolder of `src/FileCabinet/SuiteScripts/SADS_Pricing_Matrix_Calculator/` (name confirmed by the user on 2026-12-15; AGENTS.md still lists subfolders as PENDING). Script IDs follow the project naming rules.
- The manifest declares the `INVENTORY` feature and the dependencies on `custitem11` and `custitem_alm_preciofinal_cargos`, so the saved import validates (approved by the user).
- Before the first write, the user deactivates in the sandbox UI: workflows `customworkflow48`, `customworkflow49` and `customworkflow_alm_precios_a_centesimas`, and the deployments of the user event `customscript_drt_item_ue`. The project replaces them (DEC-18). Left active, the first two rewrite the stored fields every 30 minutes and the user event overwrites level 6 with the sandbox factor 1.05.

Approvals needed during the slice, each asked when reached: A-04 for `suitecloud project:deploy` to the sandbox (spike objects and saved import); A-05 for the writes to sandbox items; A-07 for `object:import` of the re-authored saved import.

## Excludes
- The production account. Any deployment to production.
- The pricing engine, the queue record, the Suitelet and the family lock. The spike uses the test value rule, not RN-01 to RN-10.
- Writes to fields other than `custitem11`, `custitem_alm_preciofinal_cargos` and levels 1 and 6. That includes the quote `custitemalm_articulo_preciocotizacion` and the margin field. Any other change is observed and recorded, not produced.
- Retiring `customworkflow48`, `customworkflow49`, `customscript_drt_item_ue`, `customscript_drt_ci_coto_articulo_ue`, `customworkflow_alm_precios_a_centesimas`, the saved searches `customsearch2607` and `customsearch2608`, or the locked script (P001-S07), and deciding D-17. The workflows are deactivated by hand in the sandbox; nothing is deployed to production.
- Replacing the derivation of `customscript_drt_item_ue` with project functions (P001-S08).
- Deleting the spike scripts from the sandbox. That needs its own approval (U-06).
- Running the CSV import from the UI as a user process. Granting a role import permissions would let it use the import tool for other purposes (user, 2026-12-11); the import runs only by script.

## Decision criteria
The question is whether the CSV can be automated; it is not which variant is better (user, 2026-12-15). Applied in this order.
0. Gates of variant B, all must hold. (a) The saved CSV import (SDF object `savedcsvimport`), authored in the sandbox UI, can be imported into the project as XML and deployed from it. (b) A Scheduled script can start it with a generated file through `N/task`; only bundle installation scripts, Scheduled scripts and RESTlets can call `CsvImportTask.submit()`, a Map/Reduce or a Suitelet cannot. (c) After pre-validation, valid items are written correctly: `custitem11`, `custitem_alm_preciofinal_cargos`, level 1 and level 6 equal their test values to the cent. (d) The script can obtain the outcome of the import and tell which items failed (pending Q26: whether a read-back query counts as obtaining the results). If any gate fails, Map/Reduce is the choice; if the failed gate is (d) and the results can still be read by script in another way, stop and consult the user.
1. If variant A runs, it must pass the same correctness check: `custitem11`, `custitem_alm_preciofinal_cargos` and levels 1 and 6 equal their test values to the cent for every valid item, and it must report each failed item and its reason to the queue Detail (DEC-11).
2. Governance units, run time, format or mapping errors and side effects are recorded and reviewed with the user; they do not decide.

## Acceptance criteria
1. The sample has 100 distinct inventory item IDs (95 valid, 5 failure cases), and the snapshot has one row per item with all the captured values. Both are verified by count.
2. Variant B ran once on the 100 items. Variant A ran once only if variant B failed a gate of criterion 0, and the plan says which gate.
3. After each run, a read-back query shows `custitem11`, `custitem_alm_preciofinal_cargos` and levels 1 and 6 (first quantity break) equal to the test values to the cent for every valid item the variant reports as written; a mismatch list is in Evidence. The read-back is taken with workflows 48 and 49 inactive (criterion 7).
4. Evidence has, per variant that ran: elapsed time, items written, items failed, failure reasons as the script could read them (or "not available" with the call that returned it), and the list of side-effect field changes.
5. Evidence has the item count per Price Family and the run time extrapolated to the largest family, written as an extrapolation.
6. The plan records DEC-03 with the variant chosen, the gate or criterion that decided it and a link to this file. P001-R04 is Closed or Open with its new basis in TESTS.md.
7. Before the first write, the user confirms that workflows 48, 49 and the centésimas workflow and the `drt_item_ue` deployments are inactive in the sandbox (case P001-S02-T11).

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | Count the rows of the sample query result and of the snapshot file. | 100 and 100. |
| 2 | After each run, query the two stored fields and levels 1 and 6 (first quantity break) of the sample and compare with the test values computed from the snapshot in a script. | 0 mismatches among valid items reported as written. |
| 3 | Compare the failure cases against what each variant reports. | The 5 failure cases are reported failed, or the gap is written in Evidence. |
| 4 | For each run window, read the execution log of `customscript_drt_item_ue` and the status of workflows 48 and 49. | Recorded per variant (ran or did not run, usage, status); no pass or fail. |
| 5 | Run `suitecloud project:validate`. | No errors, including the `spike/` subfolder (unverified whether `deploy.xml` `*` includes subfolders), the saved import XML and the workflow XML. |
| 6 | Run `git hook run pre-commit`. | 0 failed. |
| 7 | Before the first write, the user confirms in the sandbox UI that the four elements of Includes are inactive. | Confirmed by the user. |

## Dependencies
- [P001-S01](P001-S01-sdf-discovery.md), closed: item field IDs, and the fact that workflows run on items in the account.
- Inputs given by the user on 2026-12-11: no maximum run time; sandbox only until P001 is concluded, production afterwards; the saved CSV import is authored once in the UI after the field mapping is defined, imported into the project and deployed as XML.
- Decisions of 2026-12-15 (see the gap research): the spike checks whether the CSV can be automated and Map/Reduce is the fallback (Q23); the test levels use the production calculation (Q21); no governance units added to acceptance criterion 4 (Q12); workflows 48 and 49 and every other element that writes or derives price fields are replaced by the project and retired, DEC-18; this slice is widened to write the stored fields instead of leaving that to a later slice (Q18).
- Split rule: WORKFLOW "When to split" criteria 2 and 3 apply (deployment and external writes together with other work; more files than the threshold in AGENTS.md). The user chose to widen this slice on 2026-12-15. If verification fails twice, or the slice cannot finish in one session, propose splitting it again (WORKFLOW, During a slice).
- User action before the writes: re-author the saved import in the sandbox UI.
- Sandbox data: the user states the sandbox has manual edits and outdated values (2026-12-15). Differences between stored fields, levels and formula fields in the sample are not investigated; the spike tests write mechanisms (P001-R08).
- Supporting research, not results: [gap research](evidence/P001-S02-gap-research.md).

## Rollback
The spike writes test values to sandbox items and the project does not reverse those writes (user decision, 2026-12-16). Production is never touched. Reverting the slice commit removes the repository files; the spike scripts and the saved import left in the sandbox are removed only with separate approval (U-06). The user reactivates the four sandbox elements if needed; their definitions are in `src/Objects/Reference/` and in git.

## Evidence
Variant B (scripted CSV import) ran once on the 100 sample items on 2026-12-16 at about 4:22 AM, with workflows 48, 49, the centésimas workflow and the `drt_item_ue` deployments deactivated. Variant A did not run (DEC-03).

| Item | Result |
| --- | --- |
| Items written | 95 of 95 valid items equal the test values to the cent in `custitem11`, `custitem_alm_preciofinal_cargos`, level 1 and level 6 ([read-back](evidence/Q05-P001-S02-readback-1.json), [P001-S02-T03](../../TESTS.md)). |
| Items failed | 5 (12965, 12967, 13833, 14267, 39405), injected with the nonexistent price level 99. Job message "95 de 100 registros importados correctamente". Those items kept every original value. |
| Failure reasons | Readable in the [response CSV](evidence/results.csv) from the Import Status page: "Clave de referencia 99 no válida pricelevel." Whether a script can read it is not verified. |
| Earlier attempts | At 4:12 and 4:16 AM `submit()` rejected the whole file because the 5 failure rows held the text INVALID in a currency field; no task was created (P001-F14). |
| Governance | `submit()` used 100 units (script log). The units used by the import engine are not observable from the script. |
| Side effects | Quote and margin of the 100 items unchanged. `customscript_drt_item_ue` did not run (deployments deactivated). System notes of the 100 items for 2026-12-16 ([Q6](evidence/P001-S02-item-queries.md)) show 4 changed fields on 95 items each: `custitem11`, `custitem_alm_preciofinal_cargos`, `INVTITEM.PRICELIST` (the price levels) and `INVTITEM.RUNITPRICE`. The fourth is the only field changed besides the written ones; it is probably the item base price that follows level 1 (inference, not verified). No other field and none of the 5 rejected items appear. |
| Dry run | [CSV of 100 rows](evidence/sads_spike_prices_2026-12-16T09-57-48-416Z.csv), checked against the snapshot and the rules, 0 differences. |
| End-to-end time | Job start 4:22 AM, end 4:23 AM (user report of the Import Status page, minute resolution): about 1 minute for 100 rows, between more than 0 and less than 2 minutes. |
| Items per Price Family | 2,938 eligible items in 126 families; the largest has 192, the median is 11 ([Q03](evidence/Q03-P001-S02-Items-by-PriceFamily.json)). |
| Extrapolation to the largest family | Extrapolation, not a measurement: assuming time grows linearly with rows, 192 items take about 1.9 minutes at 1 minute per 100 rows, and up to about 3.8 minutes at the 2-minute upper bound of the minute resolution. The same assumption gives about 29 minutes for all 2,938 items (up to about 59). The documented limit is 25,000 records per scripted import. |
