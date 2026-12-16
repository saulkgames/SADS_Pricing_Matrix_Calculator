# Status
Updated: 2026-12-15

## Current state
- Active slice: [P001-S02](plans/P001-pricing-matrix/P001-S02-mr-vs-csv-spike.md) Map/Reduce vs CSV import write spike. Objective: Determine on a sandbox sample of 100 inventory items whether a scripted CSV import can write the stored price fields `custitem11` and `custitem_alm_preciofinal_cargos` and price levels 1 and 6 fully automated, and fall back to a Map/Reduce write if it cannot, so DEC-03 is decided on evidence.

## Next step
User: (1) re-author the saved import in the sandbox UI as the slice Includes describes and tell the agent; (2) deactivate in the sandbox UI workflows 48, 49 and `customworkflow_alm_precios_a_centesimas`, and the deployments of `customscript_drt_item_ue`; (3) approve the deletion of the 7 files created in `src/Objects/SADS/` for the dropped dependency route; (4) answer Q26 and Q27 of `plans/P001-pricing-matrix/evidence/P001-S02-gap-research.md`.
Agent, after (1): run `suitecloud object:import` for the saved import (A-07), then build the CSV generator and its row validator on top of `SADS_CM_spike_price_rules.js`.

## Blockers
None

## Unverified
- `suitecloud project:validate` on a fresh clone: `deploy.xml` paths point to folders git does not track.
