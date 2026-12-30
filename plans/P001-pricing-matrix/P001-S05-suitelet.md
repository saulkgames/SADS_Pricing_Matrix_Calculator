# P001-S05: Price update Suitelet

- Status: closed
- Plan: [P001](plan-pmc.md)
- Parallel: no

## Objective
Give the authorized roles one screen to change Price Families and Margin Families, queue the recalculation and follow its result.

## Authorization
- Authorized by the user on 2026-12-27: start this slice with a basic Suitelet while [P001-S04](P001-S04-queue-processor.md) is still in progress. This is an exception to the rule of one slice in progress, because both slices share the queue record.
- Reason: the queue guard accepts new entries only from a Suitelet, so the processor of P001-S04 cannot be tested without one. The alternative was to weaken the guard.
- Limit: only increment 1 is authorized. Increment 2 needs its own approval before it is built.

## Includes
- Increment 1, basic Suitelet (test vehicle of P001-S04):
  - Choose one Price Family or one Margin Family, and either a list of its item IDs or the whole family, marked explicitly.
  - Create one queue record with origin Suitelet and start the Scheduled processor, not the import.
  - Show the latest queue records with status, totals and detail.
  - Accept items with non-zero freight or handling percent (P001-F16 closed on 2026-12-28; the earlier rejection was removed).
- Increment 2: change family values.
  - Filter by family type (price or margin) and by text in the name; active families only. The ID is shown next to the name, because two families share a name (families 52 and 64).
  - Editable sublist (DEC-13): current value, new value, % change, last change date. One submission holds one family type and up to 10 changed families (DEC-21).
  - Validations of DEC-15 on the server, with the limits as script parameters. A Client Script shows the % change and is only a help.
  - Mandatory preview (DEC-14), not saved, computed with the engine: per family, items that will be updated, items skipped by reason, and minimum and maximum change of the final price against the stored `custitem11`, in MXN and in %. Items with an empty or zero `custitem11` are counted apart. The USD rate is shown when it applies.
  - Confirmation: validate again, save the family value, create one queue record per family with the old and the new value in Affected family, and start the processor once. The family is saved first because the processor reads the family value when it runs.
  - It replaces the form of increment 1 (item IDs and whole family), which was a test vehicle.
  - Bounded queue detail in the processor (P001-F19, approved by the user on 2026-12-28).
  - List of queue records with a detail summary of at most 5 lines and a link to a page with the full detail (requested by the user on 2026-12-28), newest record first (P001-F20).
- Increment 3, design approved by the user on 2026-12-30: retry and family creation. Built in two parts, A (retry) and B (family creation), because together they exceed the 5-file threshold; both go in one deploy.
  - Retry (DEC-11): a button on a Partial or Failed record creates a record with origin Retry, linked to the original, with only the failed items. If the original failed before any item was written, it takes the same items as the original. The retry uses the family values in effect when it runs. It covers the concurrent edits transferred from P001-S04 (P001-R05).
    - The button is on the detail page, so a Partial or Failed record always has the link to it. The server validates the request again.
    - The failed items come from the detail, or from its complete-list file when they did not fit. If neither has as many items as the failed count, the retry is rejected.
    - Its Affected family has no date (`at`), so a retry does not restart the 7-day rule of DEC-15.
    - Rejected: a record without failures, one already retried, or a family with an open queue record. A failed retry is retried from its own record.
    - Known limit: two simultaneous requests can create two retries. Both use the values in effect, so the effect is a repeated run.
  - Family creation (DEC-20): Price Family with name, base price, spot price and quote unit; Margin Family with name and margin. These are the mandatory fields of both records. Prices: greater than 0 and at most 2 decimals; the spot price is informative, it records changes that are not to be applied to the price catalog (user, 2026-12-30), so it never enters the calculation; it keeps the same format rule because the field is mandatory. Names are compared without case or extra spaces. A new family has no items, so no queue record is created.

## Excludes
- Changes to the pricing rules.
- The family lock, the exchange rate watcher and the production deployment.

## Acceptance criteria
1. Increment 1: a request creates one queue record in Queued, starts the processor, and the screen shows its final status and totals.
2. Increment 1: an invalid request creates no queue record and shows the reason.
3. Increment 2, Price Family at 100.00: 106.00 and 94.00 pass; 106.01, 93.99, 0 and a value with more than 2 decimals are rejected. A last change 7 calendar days ago passes; 6 days ago is rejected.
4. Increment 2, Margin Family at 25: 37.5 and 12.5 pass; 37.51, 12.49, 0 and 100 are rejected.
5. Increment 2: the server rejects, even without the Client Script, an 11th changed family, a confirmation without preview, a family whose value changed after the preview, and a family with a queue record in Queued, Running or Waiting. A rejected submission changes no family and creates no record, and every invalid row shows its reason.
6. Increment 2: the preview writes nothing. For one MXN and one USD Price Family and one Margin Family, its counts match the totals of the queue record after confirmation, and its minimum and maximum match a separate recomputation to the cent.
7. Increment 2: confirming 2 families creates 2 queue records that reach Succeeded, each with the old and the new value. If a queue record cannot be created, the value of that family is restored and the screen reports it.
8. Increment 3: the retry of a Partial record creates one record with only its failed items, origin Retry and the link to the original. A record without failures, or one already retried, cannot be retried.
9. Increment 3: a new family is created with its mandatory fields; a missing field, a value out of range (price not greater than 0, margin not between 0 and 100, both excluded) or the name of an active family of the same type is rejected.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | `npm test`. | All tests pass. |
| 2 | `suitecloud project:validate`. | No errors. |
| 3 | In the sandbox, submit items 1486 and 1512 with their Price Family. | One queue record reaches Succeeded with 2 updated items. |
| 4 | In the sandbox, submit without items and without marking the whole family. | An error is shown and no record is created. |
| 5 | Increments 2 and 3: `npm test` with the limits of criteria 3 to 5, 8 and 9. | All tests pass. |
| 6 | Increment 2, sandbox: preview and confirm the three families of criterion 6 with increases (undoing a 6% decrease needs +6.38% and would be rejected), then restore their values from the same screen. | Records Succeeded; counts and range as in criterion 6; families restored. The minimum-days parameter is set to 0 for the test and back to 7 after it. |
| 7 | Increment 2, sandbox: one of the five roles, not Administrator, changes one family. | The family is saved and its record reaches Succeeded. |
| 8 | Increment 3, sandbox: retry a record with a failed item and create one family of each type. | The retry record reaches Succeeded; both families exist. |

## Dependencies
- P001-S04: queue record, guard and processor.
- Readings that the approval of increments 2 and 3 confirms, unless the user changes them:
  - The 50% of DEC-15 is relative to the current margin, not percentage points.
  - The last change date comes from the queue records, because the families have no field for it. A family without a record passes the 7-day rule. Until the family lock of P001-S07, a direct edit of a family is not counted.
  - A Margin Family whose current margin is 0 cannot be changed, because a relative change cannot be computed.
- PENDING: what "group" means in the filter of DEC-13. The family records have no group field; only the text filter is built.
- Unverified: whether the five roles can edit the family records. Step 7 checks it.

## Rollback
Set the Suitelet deployment to not deployed. Item values written by a test are covered by the rollback of P001-S04. Family values changed by a test are restored from the same screen. Deleting a family created by a test needs its own approval (U-06).

## Evidence
- 2026-12-27: development of increment 1 started. Built `SADS_SL_price_update.js` and `SADS_CM_price_request.js`, and extended `SADS_CM_price_data.js`; the processor now logs its remaining usage. Jest and validation pass (P001-S05-T01).
- 2026-12-27: deployed to sandbox account 5490848_SB1 with user approval (A-04): `suitecloud project:deploy` 95/95, 0 errors; `project:validate` 37/37; `npm test` 15 suites, 120 tests. Suitelet deployment `customdeploy_sads_sl_price_update` is released. No item was written by the deploy.
- 2026-12-27 sandbox verification: P001-S05-T03 passed (red `No se encoló` banner, no record created). P001-S05-T02 created queue record 1 and showed the green `Encolado` banner, but the record ended `Failed` with `MISMATCH cost costEstimate` for items 1486 and 1512; all other compared fields matched. The processor log shows `Remaining usage` 9928. Cause identified (P001-F18): `costestimate` is stored in the item base unit; the read-back now normalizes it with `unitstypeuom.conversionrate`. Deployed 2026-12-27 (93/93, 0 errors). Final re-run: queue record 4 (Price Family 24, items 1486 and 1512) reached Succeeded, processed 2, updated 2, skipped 0, failed 0, no detail; processor log `Remaining usage` 9928. P001-S05-T02 Ok; P001-F18 closed.
- 2026-12-28: the user approved the criteria of increments 2 and 3 and the build order. Increment 2 written: `SADS_SL_price_update.js` (edit, preview, confirm), `SADS_CS_price_update.js`, `SADS_CM_family_rules.js`, `SADS_CM_price_preview.js`, `SADS_CM_family_data.js`, `SADS_CM_price_request.js` (rewritten; the item ID form is gone) and 4 script parameters for the limits. `SADS_CM_price_batch.js` now exposes `priceRows`, which the preview and the processor share, so both count the same items. The preview waits for its confirmation in the script cache for 30 minutes, is tied to its user and is confirmed once. The date of a change is saved in Affected family (`at`) and its days are counted in Sinaloa time (UTC-7). Jest passes (P001-S05-T04). At that point `project:validate`, the deploy and every sandbox step had not run.
- 2026-12-28: `project:validate` and `npm test` pass on the project folder (P001-S05-T05). Code of increment 2 read by Claude: no blocking defect found. Only the sandbox can confirm that the Client Script updates the % change on a LIST sublist, and that a role other than Administrator can save a family and start the processor (P001-S05-T06, P001-S05-T07).
- 2026-12-28: bounded queue detail built (P001-F19, P001-S05-T10) in `SADS_CM_price_batch.js` and `SADS_SS_price_processor.js`.
- 2026-12-28: the user approved the code of increment 2 and its deploy (A-04). `suitecloud project:deploy` to sandbox account 5490848_SB1: 72/72 steps, 0 errors, 3 known warnings; Jest ran before it, 171 tests passed. The 4 limit parameters were created. No item or family was written by the deploy.
- 2026-12-28: list summary, detail page and order built (P001-F20, P001-S05-T12) in `SADS_SL_price_update.js`, `SADS_CM_price_request.js` and `SADS_CM_price_data.js`.
- 2026-12-28: deployed to sandbox account 5490848_SB1 with user approval (A-04): 66/66 steps, 0 errors, 3 known warnings; 187 Jest tests passed before it. The queue had no open record.
- 2026-12-29: the back button of the detail page opens the list by its URL instead of the browser history (P001-S05-T14), in `SADS_SL_price_update.js` and `SADS_CS_price_update.js`. Not deployed.
- 2026-12-30: `runasrole` ADMINISTRATOR added to the Suitelet deployment XML to match the change the user made in the sandbox UI (DEC-29). Not deployed.
- 2026-12-30: increment 3 built (P001-S05-T08). Part A, retry: `SADS_CM_price_request.js`, `SADS_CM_price_data.js` and `SADS_SL_price_update.js`. Part B, family creation: `SADS_CM_family_rules.js`, `SADS_CM_family_data.js`, `SADS_SL_price_update.js` and `SADS_CS_price_update.js`. Not deployed.
- 2026-12-30: increment 3, the back button fix and `runasrole` deployed to sandbox account 5490848_SB1 with user approval (A-04): 69/69 steps, 0 errors, 3 known warnings; 278 Jest tests passed before it. The queue had no open record.
- 2026-12-30: P001-S05-T09 passed in the sandbox. The user approved the results and the commit; slice closed.
