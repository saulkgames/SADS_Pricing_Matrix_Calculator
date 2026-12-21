# P001-S03: Pricing engine (pure module)

- Status: approved
- Plan: [P001](plan-pmc.md)

## Objective
Write the pure pricing engine module `SADS_CM_price_engine.js` that implements RN-01 to RN-10 with an explicit rounding rule, verified with Jest against the reference case and two user-supplied families (one MXN, one USD), with no writes to NetSuite.

## Includes
- Pure module `SADS_CM_price_engine.js` (no N/ imports) implementing RN-01 to RN-10.
- An explicit rounding rule: where every intermediate and final value rounds, and the base of level 6 (RN-07) — the unrounded price without margin or the stored rounded copy (audit 2.2).
- The read format of the percent fields `custitem_drt_ci_flete`, `custitem_drt_ci_maniobras` and `custitem_drt_ci_cargo_seguro` (audit gap 11).
- Jest scenarios: the reference case, the worked scenarios of the audit (section 4), a 0.25 boundary, a USD item, non-zero percentages, weight different from the conversion, a missing family (DEC-08) and margin >= 100 (RN-09).
- Reconciliation against two families supplied by the user — one quoted in MXN and one in USD — with their family values (quote and margin) and the results shown by the item form for their items, to the cent.
- The item inputs the engine reads (from the plan Data model):
  - Families: `custitem_pfp_famprecios_` (Price Family) and `custitem_pfp_fammargenes_` (Margin Family).
  - Currency: `custitem_moneda_cotizacion` (quote currency; drives the exchange rate of RN-01).
  - Quote and margin: `custitemalm_articulo_preciocotizacion` and `custitem_drt_ci_margen_para_venta`.
  - Conversion and weight: `custitem_alm_articulo_conversionunidad` and `custitem_drt_ci_precio_teorico`.
  - Freight: `custitem_cargofijo_flete` (per kg) and `custitem_drt_ci_flete` (%).
  - Handling: `custitem_alm_cargofijo_maniobra` (per kg) and `custitem_drt_ci_maniobras` (%).
  - Insurance: `custitem_drt_ci_cargo_seguro` (%).
  - Compensatory charge: `custitem26`.

## Excludes
- Any write to NetSuite, any deployment and any script object.
- The queue record and the processor (P001-S04).
- The Suitelet, the family lock, the watcher and the manual item edit suite.

## Acceptance criteria
1. `SADS_CM_price_engine.js` is a pure module with no N/ imports and `npm test` passes every engine scenario.
2. The reference case recomputes to the cent: unit base 29,954.34; with charges 32,293.40; insurance 322.93; without margin 32,616.33; profit 10,872.11; final 43,488.50; level 6 35,225.64.
3. The items of the two supplied families recompute to the values shown by the item form, to the cent; every difference is written and explained.
4. The rounding rule and the base of level 6 are explicit and recorded in the plan.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | `npm test` (engine suite). | All tests pass. |
| 2 | Recompute the reference case with the engine. | Same values to the cent. |
| 3 | Recompute the items of the two supplied families with the engine. | Same values to the cent, or differences written and explained. |
| 4 | `git -c core.hooksPath=.githooks hook run pre-commit`. | 0 failed. |

## Dependencies
- P001-S01 and P001-S02 (closed): item field IDs and the write-mechanism decision.
- User input: two families — one quoted in MXN and one in USD — with their family values (quote and margin) and the results shown by the item form for their items (gaps 2, 3, 11, 12 of the audit).
- Supporting research: [audit before redefining P001-S03](evidence/Audit-s03.md).

## Rollback
No irreversible step. The engine is a pure module with no NetSuite writes; revert the commit to undo.
