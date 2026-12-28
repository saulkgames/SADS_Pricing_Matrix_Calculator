# P001-S04: Queue record and processor

- Status: closed
- Plan: [P001](plan-pmc.md)

## Objective
Resolve the three write-mechanism gates with evidence, then build the queue record and the Scheduled processor that submits a scripted CSV import and reconciles the read-back, ending in a sandbox pilot.

## Includes
- Gates first, each with written evidence:
  - (a) Write the quote and the margin with a different value and read them back, proving the sourcing does not overwrite them.
  - (b) Read the import job message, the percent complete or the response CSV by script (Q26).
  - (c) Which user events and workflows run in a scripted import with "Run Server SuiteScript and Trigger Workflows" off.
- Queue record `customrecord_sads_price_update` with the waiting and verification states and the fields for the job message, the percent complete, the CSV file ID and the response CSV link.
- The Scheduled processor: build the CSV with the engine, submit the saved import, reconcile the read-back, update the entry and chain the next entry — one execution per queue record (one family, DEC-21).
- Write item Cost Estimate = final price `custitem11`, rounded to 2 decimals; do not write Purchase Price `cost` (DEC-28).
- The result CSV columns, one row per item (RN-07, RN-08):
  - Item Internal ID (reference).
  - `custitemalm_articulo_preciocotizacion` (quote) and `custitem_drt_ci_margen_para_venta` (margin).
  - `custitem11` (final price) and `custitem_alm_preciofinal_cargos` (price without margin).
  - Pricing group 1 → price level 1: currency MXN, level 1, quantity 0, price = final price.
  - Pricing group 2 → price level 6: currency MXN, level 6, quantity 0, price = ROUND(price without margin x 1.08, 2).
  - `costestimate` (Cost Estimate) = final price; NetSuite stores it in the base unit and the read-back normalizes it with the sale unit conversion (DEC-28).

The exact header names come from the saved import (P001-S02 dry-run CSV). The reference case (plan, reference case: quote 25.10, margin 25; internal id is a placeholder) fills the row as:

| internalid | custitemalm_articulo_preciocotizacion | custitem_drt_ci_margen_para_venta | custitem_alm_preciofinal_cargos | custitem11 | Item Pricing 1: Quantity | Item Pricing 1: Price Currency | Item Pricing 1: Price Level | Item Pricing 1: Price | Item Pricing 2: Quantity | Item Pricing 2: Price Currency | Item Pricing 2: Price Level | Item Pricing 2: Price | costestimate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| — | 25.10 | 25 | 32,616.33 | 43,488.50 | 0 | MXN | 1 | 43,488.50 | 0 | MXN | 6 | 35,225.64 | 43,488.50 |
- One family per queue record (DEC-21) removes the deduplication concern of gap 9.
- The rule for inactive items.
- The CSV file and folder by relative path, so the folder ID does not matter in production.
- Promotion, renaming or retirement of the spike code.
- Pilot of one Price Family and one Margin Family end to end in the sandbox.

## Excludes
- The pricing engine (P001-S03).
- The Suitelet, the family lock, the watcher, the production deployment and the manual item edit suite. Exception authorized by the user on 2026-12-27: the pilot uses the basic Suitelet of [P001-S05](P001-S05-suitelet.md), section Authorization, because the queue guard accepts new entries only from a Suitelet.
- Production writes; sandbox only.

## Acceptance criteria
1. Gates (a), (b) and (c) each have written evidence; if gate (a) fails, the write mechanism changes and the slice is re-planned.
2. The queue record exists in the sandbox with the states and fields defined; the processor submits a saved import and reconciles the read-back.
3. The pilot writes one Price Family and one Margin Family end to end, with a read-back that shows no differences.
4. Deduplication, the inactive-item rule, the relative path and the spike-code decision are implemented and documented.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | Run gates (a), (b) and (c) once each on sandbox data. | Evidence recorded for each. |
| 2 | Pilot one Price Family and one Margin Family; read back the stored fields and levels. | No differences to the cent. |
| 3 | `npm test`. | All tests pass. |
| 4 | `suitecloud project:validate`. | No errors. |
| 5 | `git -c core.hooksPath=.githooks hook run pre-commit`. | 0 failed. |

## Dependencies
- P001-S03 (the pricing engine) for the values the processor writes; the gates (a), (b) and (c) are independent of the engine and run first.
- User input: a read-only SuiteQL count of inventory items per Margin Family (gap 8); the decision on inactive items (gap 10); the decision on the three other stored fields and on who replaces the rounding of the centésimas workflow (gaps 6, 7).
- User action before the writes: confirm the sandbox elements are deactivated, as in P001-S02.
- Supporting research: [audit before redefining P001-S03](evidence/Audit-s03.md).

## Rollback
The pilot writes to sandbox items. Rollback: restore the snapshot values or re-run with the original values; sandbox only. The queue record is a new custom record; deleting it needs its own approval (U-06).

## Evidence
Probe deployed to sandbox account 5490848_SB1 on 2026-12-22 (`suitecloud project:deploy`, 59/59; improved status probe 52/52). Gates run on items 1486 and 1512:

- Gate (a), passed: the saved import wrote quote `19.5 -> 19.51` and margin `27 -> 27.01`; the read-back shows both values kept (`sourcingKeptWrite: true` on both items) and the system notes record the four changes with context `CSV` (P001-S04-T01, [report](evidence/sads_gate_inspect_2026-12-23T00-05-45-585Z.json)).
- Gate (b), gap recorded: `task.checkStatus` exposes only `taskId` and `status`; the percent methods do not exist and no response CSV was found in folder 1124946. Written as P001-F15 (P001-S04-T02).
- Gate (c), measured for user events: probe `customscript_sads_ue_gate_probe` did not run in the scripted import with `runserversuitescript` F (`ueLogFound: false`) and ran on the UI view of item 1486 (`USERINTERFACE|beforeLoad|view|1486`, [report](evidence/sads_gate_inspect_2026-12-23T00-44-46-795Z.json)). System notes show context `CSV`. Workflows not separately probed; the four known writers stay deactivated (P001-S04-T03, P001-S04-T04).
- Decisions from user input on 2026-12-22: inactive items are skipped and reported (DEC-25); the three legacy stored fields are not written or rounded (DEC-26); the legacy fields of the centésimas workflow are out of scope and the workflow is retired without replacement for them, with RN-06 covering the final price (DEC-27). Gap 8 answered on 2026-12-23: the largest Margin Family has 499 items, 455 active ([count](evidence/P001-S04-margin-family-count.md)).
- Percent and Cost read supplied on 2026-12-23 ([evidence](evidence/P001-S04-percent-and-cost-read.md)): insurance 0.01 is consistent with a decimal ratio; freight and handling are zero in all five rows, so non-zero output remains unverified. Cost and Cost Estimate are numeric and readable; the user confirmed both columns are mapped in the saved import.
- The user mapped Cost and Cost Estimate in the saved import and updated its object. A read-only SuiteQL sample confirms insurance `0.01` and numeric Cost values; freight and handling are zero in all five rows, so non-zero output is still unknown ([evidence](evidence/P001-S04-percent-and-cost-read.md)).
- Access controls were approved by the user for internal role IDs 1015, 1018, 1028, 1031 and 1079; their exact SDF references are documented in [P001-S04-role-mapping](evidence/P001-S04-role-mapping.md). The import is private with an empty UI audience; queue UI access is off with a five-role permission list; the queue guard permits Suitelet creation and Scheduled updates only; the processor checks the configured origin. Spike write entry points and gate probes are disabled.
- `npm test`: 105 passed. `suitecloud project:validate`: 35/35, no errors. Sandbox deploy on 2026-12-23: 93/93, no errors. No item was written by this deploy; no commit was made. Effective access for each role and the controlled processor pilot remain unverified. Before price-writing pilot, also obtain non-zero examples for freight and handling and verify the status-list SuiteQL lookup.
- Private import verified on 2026-12-27 (P001-S04-T14): the temporary `customdeploy_sads_ss_gate_probe` execution submitted a 2-item CSV to `custimport_sads_prices_update` with its UI audience closed; import status `COMPLETE` and read-back kept quote and margin for items 1486 and 1512 (report `3162990`). Probe was deactivated again after the run. This verifies script invocation under the execution role used by the probe; it does not verify UI denial for the five roles (T13) or the processor/queue pilot (T06/T07).
- Pilot on 2026-12-27 (P001-S04-T06, P001-S04-T11, P001-S05-T02): DEC-28 revised (do not write Purchase Price; Cost Estimate = final price) and read-back fixed to normalize Cost Estimate with `unitstypeuom.conversionrate` joined on `item.saleunit`. `npm test`: 15 suites, 121 tests passed. `suitecloud project:validate`: 37/37, 0 errors. Deploy 93/93, 0 errors. Queue record 4 (Price Family 24, items 1486 and 1512) reached Succeeded with processed 2, updated 2, skipped 0, failed 0 and no detail; processor log `Remaining usage` 9928. P001-F18 closed. Margin Family pilot remains for T07.
- T08 on 2026-12-27: inactive items are skipped and reported as `INACTIVE` in `SADS_CM_price_batch.js` and covered by a Jest case; the CSV folder is resolved by relative marker path `FOLDER_MARKER` and used by the successful pilot; spike code retired from the deploy path: spike scripts moved to `src/FileCabinet/SuiteScripts/SADS_Pricing_Matrix_Spike`, the four spike/gate XML objects moved from `src/Objects/SADS` to `src/Objects/Spike`, sandbox objects remain inactive and are not deleted, and `custimport_sads_prices_update` stays as the project import (P001-R13 closed). User approved retirement on 2026-12-27.
- T13 and P001-F17 on 2026-12-27: user reported the five approved roles passed the role test; controls stay as deployed on 2026-12-23.
- F16 on 2026-12-27: second user SuiteQL sample shows `custitem_drt_ci_flete = 0.03` and `custitem_drt_ci_maniobras = 0` on items 1069, 1068, 1071, 1073 and 1075. Field XML declares PERCENT and formula `custitem10` multiplies quote x rate x freight directly, so 0.03 is 3%; the Suitelet guard now blocks only non-zero `custitem_drt_ci_maniobras`; handling non-zero remains unverified. Evidence: [P001-S04-percent-and-cost-read](evidence/P001-S04-percent-and-cost-read.md).
- F15 dismissed by the user on 2026-12-27 as an accepted limitation; R05 transferred to P001-S05 increment 2 (retry, DEC-11).
- T07 on 2026-12-28: Price Family 24 and Margin Family 85 pilots passed with changed family values, then restored (queue records 5-9, all Succeeded; detail in [TESTS.md](../../TESTS.md)). P001-R06 closed.
- F16 closed on 2026-12-28 (user approved): freight 0.03 and handling 0.02 are decimal ratios that the NetSuite formulas multiply directly; the Suitelet guard was removed. `npm test`: 15 suites, 120 tests passed; `suitecloud project:validate`: 29/29, 0 errors; sandbox deploy approved by the user: 61/61, 0 errors, including the local spike retirement.
- Handling percent check on 2026-12-28 after the deploy, item 12561 (Margin Family 85, handling 0.02), user run and read-back query: cargos 115.65, final price 158.50, level 1 158.50, level 6 124.90, normalized Cost Estimate 158.50, matching the engine. Previous values: level 1 158.42, level 6 121.4325, Cost Estimate 104.13 (base unit).
