# Tests

Rules: [WORKFLOW.md](WORKFLOW.md), section Tests.

## Fast-track
| ID | Reference | Case | Status | Result or evidence | Date | Run by |
| --- | --- | --- | --- | --- | --- | --- |
| F001 | Pricing matrix design v1 (approved 2026-12-10) | AGENTS.md: fill Purpose, Boundaries and Structural style; doc check passes | Ok | verify-docs.ps1: 20 checks, 0 failed; diff limited to AGENTS.md (3 lines) and TESTS.md (1 row); approved by user | 2026-12-10 | Claude |
| F002 | Documentation audit 2026-12-11 | AGENTS.md: Commands, Sandbox account, Documentation map and Folder structure; STATUS.md: remove sandbox line; pre-commit hook passes | Ok | `git hook run pre-commit`: "verify-docs: 35 checks, 0 failed."; diff limited to AGENTS.md, STATUS.md and TESTS.md (1 row); approved by user | 2026-12-11 | Claude |

## Pricing matrix calculator
Plan: [P001](plans/P001-pricing-matrix/plan-pmc.md) Pricing matrix calculator

### Cases
| ID | Slice | Case | Expected | Status | Result or evidence | Date | Run by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P001-S01-T01 | P001-S01 | Every pending item field in the plan Data model is resolved from an imported XML | Script ID, type, formula or source and stored setting listed for each | Ok | 29 item field XML files present in `src/Objects/Reference/itemcustomfield/`; type and stored setting match the Evidence table of P001-S01 | 2026-12-10 | Claude |
| P001-S01-T02 | P001-S01 | Insurance field definition | Fixed amount or formula confirmed from XML | Ok | Formula, not stored: `{custitem_articulo_preciomascargo}*{custitem_drt_ci_cargo_seguro}` (percent field) | 2026-12-10 | Claude |
| P001-S01-T03 | P001-S01 | Workflows and scripts on inventory items and family records | Trigger, contexts, fields written, price level writes and flag usage listed for each | Ok | 9 objects documented in P001-S01 Evidence; `customscript_drt_ci_update_family_precio` locked, not readable; user confirmed on review that levels 1 and 6 are written by CSV import and that locked script | 2026-12-10 | Claude |
| P001-S01-T04 | P001-S01 | Account features from config:import | Multiple Currencies, Quantity Pricing and Multiple Prices states recorded | Ok | features.xml: MULTICURRENCY, MULTPRICE, QUANTITYPRICING enabled; ADVANCEDPRICING disabled | 2026-12-10 | Claude |
| P001-S01-T05 | P001-S01 | deploy.xml excludes imported reference objects; suitecloud project:validate | No reference object deployed; validation without errors | Ok | deploy.xml limited to `SuiteScripts/SADS_Pricing_Matrix_Calculator/*` and `Objects/SADS/*`; project:validate 15/15 steps passed. Not verified on a fresh clone (empty folders are not tracked) | 2026-12-10 | Claude |
| P001-S01-T06 | P001-S01 | Reference case recomputed with confirmed fields | Same results to the cent | Ok | Python Decimal recompute with insurance = 1% of price with charges: 29,954.34; 32,293.40; 322.93; 32,616.33; 10,872.11; 43,488.50; 35,225.64. Limit: freight and handling taken as their total 2,339.06; per-kg rates and weight of the item were not available, so their split is verified in the P001-S03 reconciliation (P001-R02) | 2026-12-10 | Claude |

### Risks and findings
| ID | Slice | Type | Statement | Basis | Consequence | Mitigation | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P001-R01 | P001-S07 | Risk | The existing workflow and script keep writing the same price fields and levels. | The workflow copies formula values to `custitem11` and `custitem_alm_preciofinal_cargos`; a script writes price levels (user statement, 2026-12-10). | Two writers; the last one wins if results differ. | DEC-17: replace them with the project suite and retire them in P001-S07. | Open |
| P001-R02 | P001-S03 | Risk | The engine and the formula fields may differ by cents. | Two implementations of the same rule. | Item shows one price and sells at another. | Reconciliation test on a sample of items. | Open |
| P001-R03 | P001-S06 | Risk | The USD rate changes daily. | Exchange rates are updated daily in the account (assumption). | Daily recalculation of every USD-quoted item. | Threshold parameter (DEC-12, D-14). | Open |
| P001-R04 | P001-S02 | Risk | Scripted CSV import does not expose per-row errors through the API (assumption). | `task.checkStatus` returns only the overall status. | Incomplete audit log. | Measured in the spike; if confirmed, Map/Reduce is chosen. | Open |
| P001-R05 | P001-S03 | Risk | An item is saved by the processor and by a user at the same time. | Concurrent edits. | Save error or overwrite. | Retry in the processor and log in the entry detail. | Open |
| P001-R06 | P001-S03 | Risk | A wrong bulk calculation reaches sales transactions. | Price levels 1 and 6 feed quotes and sales orders. | Mispriced sales. | Validations, sandbox first, one-family pilot. | Open |
| P001-R07 | P001-S01 | Risk | Insurance may not be a fixed amount. | In the reference case insurance is 1.000% of base price with charges (322.93 / 32,293.40). | If it is a formula, the engine underprices. | Confirmed as a formula in P001-S01 (P001-F06). | Closed |
| P001-F01 | P001-S07 | Finding | Both family records have an "Actualizar Articulo" checkbox (`custrecord_drt_ci_f_actualiazcion`, `custrecord_drt_ci_m_actualizacion`). | Imported XML in `src/Objects/CustomRecs/`. | Inference: an existing process updates items from flagged families, a third writer for P001-R01. | No consumer in readable code; inferred consumer is the locked `customscript_drt_ci_update_family_precio`. Retired with it under DEC-17 in P001-S07. | Open |
| P001-F02 | P001-S05 | Finding | Both family records allow inline editing. | `allowinlineediting` = T in both XML files. | Families can change from list views without opening the record. | Guard User Event handles xedit, or inline editing is disabled. | Open |
| P001-F03 | P001-S05 | Finding | Both family records use access type "Require custom record entries permission" and have no permission list. | `accesstype` = CUSTRECORDENTRYPERM in both XML files. | The permission lock needs an object change to a permission list. | Change the access type in P001-S05. | Open |
| P001-F04 | P001-S01 | Finding | `src/deploy.xml` deploys `~/Objects/*`, which now includes objects imported from the account. | `src/deploy.xml`. | A deploy would overwrite the account definitions of the family records with the local copies. | P001-S01 restricted `deploy.xml` to objects owned by the project (P001-S01-T05). | Closed |
| P001-F06 | P001-S01 | Finding | Freight, handling and insurance are formulas, not fixed amounts. | Field XML: per-kg rate x theoretical weight plus % of quote x rate; insurance = % of price with charges. | DEC-16 and RN-03, RN-04 are wrong as written. | DEC-16 revised by the user on 2026-12-10; RN-03 and RN-04 rewritten from the field XML. | Closed |
| P001-F07 | P001-S01 | Finding | No writer of price levels 1 and 6 was found. | Imported workflows and non-bundle scripts; `customscript_drt_ci_coto_articulo_ue` is inactive and writes nothing. | Unknown third writer, or levels are set manually or by CSV. | User confirmed on 2026-12-10: CSV import and the locked `customscript_drt_ci_update_family_precio`. Replaced under DEC-17. | Closed |
| P001-F08 | P001-S07 | Finding | `customworkflow48` and `customworkflow49` overwrite `custitem11` and `custitem_alm_preciofinal_cargos` from the formula fields every 30 minutes, and set item cost and cost estimate. | Workflow XML. | Any value the engine writes to those fields is replaced by the formula value within 30 minutes. | DEC-17: retire both workflows in P001-S07, after the project suite covers their writes (D-17 for item cost). | Open |
| P001-F05 | P001-S01 | Finding | The Price Family record has no currency field. | Field list in `customrecord_pfp_famprecios.xml`. | The quote currency comes from the item; its field ID is still pending. | Resolved: `custitem_moneda_cotizacion` (P001-S01-T01). | Closed |
