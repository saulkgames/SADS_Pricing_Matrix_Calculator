# P001-S05: Price update Suitelet

- Status: in-progress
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
- Increment 2, not started: edit the family values with the validations of DEC-15, preview (DEC-14), filter and editable sublist (DEC-13), up to 10 families per submission (DEC-21), family creation (DEC-20) and retry of failed items (DEC-11).

## Excludes
- Changes to the pricing rules.
- The family lock, the exchange rate watcher and the production deployment.

## Acceptance criteria
1. Increment 1: a request creates one queue record in Queued, starts the processor, and the screen shows its final status and totals.
2. Increment 1: an invalid request creates no queue record and shows the reason.
3. Increment 2: PENDING: criteria to be written and approved before it is built.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | `npm test`. | All tests pass. |
| 2 | `suitecloud project:validate`. | No errors. |
| 3 | In the sandbox, submit items 1486 and 1512 with their Price Family. | One queue record reaches Succeeded with 2 updated items. |
| 4 | In the sandbox, submit without items and without marking the whole family. | An error is shown and no record is created. |

## Dependencies
- P001-S04: queue record, guard and processor.

## Rollback
Set the Suitelet deployment to not deployed. Item values written by a test are covered by the rollback of P001-S04.

## Evidence
- 2026-12-27: development of increment 1 started. Built `SADS_SL_price_update.js` and `SADS_CM_price_request.js`, and extended `SADS_CM_price_data.js`; the processor now logs its remaining usage. Jest and validation pass (P001-S05-T01).
- 2026-12-27: deployed to sandbox account 5490848_SB1 with user approval (A-04): `suitecloud project:deploy` 95/95, 0 errors; `project:validate` 37/37; `npm test` 15 suites, 120 tests. Suitelet deployment `customdeploy_sads_sl_price_update` is released. No item was written by the deploy.
- 2026-12-27 sandbox verification: P001-S05-T03 passed (red `No se encoló` banner, no record created). P001-S05-T02 created queue record 1 and showed the green `Encolado` banner, but the record ended `Failed` with `MISMATCH cost costEstimate` for items 1486 and 1512; all other compared fields matched. The processor log shows `Remaining usage` 9928. Cause identified (P001-F18): `costestimate` is stored in the item base unit; the read-back now normalizes it with `unitstypeuom.conversionrate`. Deployed 2026-12-27 (93/93, 0 errors). Final re-run: queue record 4 (Price Family 24, items 1486 and 1512) reached Succeeded, processed 2, updated 2, skipped 0, failed 0, no detail; processor log `Remaining usage` 9928. P001-S05-T02 Ok; P001-F18 closed.
