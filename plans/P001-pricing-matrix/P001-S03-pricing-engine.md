# P001-S03: Pricing engine (pure module)

- Status: approved
- Plan: [P001](plan-pmc.md)

## Objective
Write the pure pricing engine module `SADS_CM_price_engine.js` that implements RN-01 to RN-10 with an explicit rounding rule, verified with Jest against the reference case and user-supplied items, with no writes to NetSuite.

## Includes
- Pure module `SADS_CM_price_engine.js` (no N/ imports) implementing RN-01 to RN-10.
- An explicit rounding rule: where every intermediate and final value rounds, and the base of level 6 (RN-07) — the unrounded price without margin or the stored rounded copy (audit 2.2).
- The read format of the percent fields `custitem_drt_ci_flete`, `custitem_drt_ci_maniobras` and `custitem_drt_ci_cargo_seguro` (audit gap 11).
- Jest scenarios: the reference case, the worked scenarios of the audit (section 4), a 0.25 boundary, a USD item, non-zero percentages, weight different from the conversion, a missing family (DEC-08) and margin >= 100 (RN-09).
- Reconciliation against 4 to 6 items supplied by the user, with their input values and the results shown by the item form, to the cent.

## Excludes
- Any write to NetSuite, any deployment and any script object.
- The queue record and the processor (P001-S04).
- The Suitelet, the family lock, the watcher and the manual item edit suite.

## Acceptance criteria
1. `SADS_CM_price_engine.js` is a pure module with no N/ imports and `npm test` passes every engine scenario.
2. The reference case recomputes to the cent: unit base 29,954.34; with charges 32,293.40; insurance 322.93; without margin 32,616.33; profit 10,872.11; final 43,488.50; level 6 35,225.64.
3. The user-supplied items recompute to the values shown by the item form, to the cent; every difference is written and explained.
4. The rounding rule and the base of level 6 are explicit and recorded in the plan.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | `npm test` (engine suite). | All tests pass. |
| 2 | Recompute the reference case with the engine. | Same values to the cent. |
| 3 | Recompute the user-supplied items with the engine. | Same values to the cent, or differences written and explained. |
| 4 | `git -c core.hooksPath=.githooks hook run pre-commit`. | 0 failed. |

## Dependencies
- P001-S01 and P001-S02 (closed): item field IDs and the write-mechanism decision.
- User input: 4 to 6 items with their input values and the results shown by the item form, including one in USD and one with non-zero percentages (gaps 2, 3, 11, 12 of the audit).
- Supporting research: [audit before redefining P001-S03](evidence/Audit-s03.md).

## Rollback
No irreversible step. The engine is a pure module with no NetSuite writes; revert the commit to undo.
