# P001-S04: Queue record and processor

- Status: approved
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
- Write item Cost and Cost Estimate = the price without margin (DEC-22).
- The result CSV columns, one row per item (RN-07, RN-08):
  - Item Internal ID (reference).
  - `custitemalm_articulo_preciocotizacion` (quote) and `custitem_drt_ci_margen_para_venta` (margin).
  - `custitem11` (final price) and `custitem_alm_preciofinal_cargos` (price without margin).
  - Pricing group 1 → price level 1: currency MXN, level 1, quantity 0, price = final price.
  - Pricing group 2 → price level 6: currency MXN, level 6, quantity 0, price = ROUND(price without margin x 1.08, 2).

The exact header names come from the saved import (P001-S02 dry-run CSV). The reference case (plan, reference case: quote 25.10, margin 25; internal id is a placeholder) fills the row as:

| internalid | custitemalm_articulo_preciocotizacion | custitem_drt_ci_margen_para_venta | custitem_alm_preciofinal_cargos | custitem11 | Item Pricing 1: Quantity | Item Pricing 1: Price Currency | Item Pricing 1: Price Level | Item Pricing 1: Price | Item Pricing 2: Quantity | Item Pricing 2: Price Currency | Item Pricing 2: Price Level | Item Pricing 2: Price |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| — | 25.10 | 25 | 32,616.33 | 43,488.50 | 0 | MXN | 1 | 43,488.50 | 0 | MXN | 6 | 35,225.64 |
- One family per queue record (DEC-21) removes the deduplication concern of gap 9.
- The rule for inactive items.
- The CSV file and folder by relative path, so the folder ID does not matter in production.
- Promotion, renaming or retirement of the spike code.
- Pilot of one Price Family and one Margin Family end to end in the sandbox.

## Excludes
- The pricing engine (P001-S03).
- The Suitelet, the family lock, the watcher, the production deployment and the manual item edit suite.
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
