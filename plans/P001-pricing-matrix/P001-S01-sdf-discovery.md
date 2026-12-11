# P001-S01: Discovery of existing pricing objects with SDF

- Status: closed
- Plan: [P001](plan-pmc.md)

## Objective
Resolve the pending item field IDs and document every existing workflow, script and account feature that touches item prices, so the engine and processor can be designed on verified facts.

## Includes
- Read-only commands against the sandbox account (approval A-07 required, not in the Commands table of AGENTS.md):
  - `suitecloud object:list` filtered to item custom fields (`itemcustomfield`), workflows (`workflow`) and scripts (`usereventscript`, `scheduledscript`, `mapreducescript`, `clientscript`, `suitelet`, `workflowactionscript`).
  - `suitecloud object:import` of the item custom fields involved, of the workflows on items and on the two family records, and of the scripts deployed on them (their script files come with them).
  - `suitecloud config:import` to read the account features.
- Keep the three objects already imported by the user (`src/Objects/CustomRecs/`) as evidence.
- Change `src/deploy.xml` so that imported reference objects are never deployed; only objects owned by this project are deployed.
- Write the discovery report in the Evidence section of this file.

## Excludes
- Any change in the NetSuite account. Any deployment.
- Production code.
- Deciding what to do with the existing workflow and scripts (D-12); this slice only documents facts.

## Acceptance criteria
1. Every PENDING item field in the plan Data model has its script ID, type, formula or source, and stored value setting, taken from an imported XML.
2. The insurance field `custitem_drt_ci_cargo_seguro_mxn` is confirmed as a fixed amount or not, from its XML definition.
3. For each workflow and script that runs on inventory items or on the two family records, the report lists trigger, execution contexts, fields written, whether it writes price levels, and how it uses the "Actualizar Articulo" flags.
4. The state of Multiple Currencies, Quantity Pricing and Multiple Prices is recorded from `config:import`.
5. `src/deploy.xml` no longer includes the imported reference objects, and `suitecloud project:validate` passes.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | Compare the report against the imported XML files. | Each ID and setting in the report appears in a file under `src/`. |
| 2 | Recompute the reference case of the plan with the confirmed fields. | Same results to the cent. |
| 3 | Run `suitecloud project:validate`. | No errors. |
| 4 | Run `.agents/tools/verify-docs.ps1`. | 0 failed. |

## Dependencies
None.

## Rollback
No irreversible step. Imports only write local files; revert the slice commit to undo.

## Evidence
Run on 2026-12-10 against sandbox (auth ID Almetal_SB). Sources: `src/Objects/Reference/`, `src/Objects/CustomRecs/`, `src/FileCabinet/SuiteScripts/` (imported reference code), `src/AccountConfiguration/features.xml`.

### Commands
| Command | Result |
| --- | --- |
| `object:list` (item fields, workflows, 7 script types) | 1,605 objects listed. |
| `object:import` targeted | 1 Suitelet, 3 Map/Reduce, 1 Scheduled, 5 User Event, 5 workflows imported. `customscript_drt_ci_update_family_precio` not imported: locked. Banxico Scheduled script file not imported: it lives in Bundle 320221. |
| `object:import` item custom fields, ALL | 121 imported; the rest are locked bundle fields unrelated to pricing. |
| `object:import` ALL workflows, UE, MR and Scheduled XML without files | Imported to `src/Objects/Reference/_scan/` to find what runs on items. |
| `config:import` | `features.xml` imported. |
| `project:validate` after the `deploy.xml` change | 15 steps passed. |

### Item price chain (from field XML)
| Field | Type | Stored | Definition |
| --- | --- | --- | --- |
| `custitem_pfp_famprecios_` | List: Price Family | Yes | Item's price family. |
| `custitem_pfp_fammargenes_` | List: Margin Family | Yes | Item's margin family. |
| `custitemalm_articulo_preciocotizacion` | Currency | Yes | Sourced from `custitem_pfp_famprecios_` → `custrecord_drt_ci_f_precio`. |
| `custitem_moneda_cotizacion` | List: currency | Yes | Quote currency. |
| `custitem_drt_ci_exchangerate` | Currency | No | Sourced from `custitem_moneda_cotizacion` exchange rate; always current. |
| `custitem_alm_articulo_conversionunidad` | Currency | Yes | Quote unit to base unit conversion. |
| `custitem_drt_ci_precio_teorico` | Float | Yes | Theoretical weight. |
| `custitem_alm_preciounitario_base` | Formula | No | quote x rate x conversion. |
| `custitem10` | Formula | No | quote x rate x `custitem_drt_ci_flete` (% freight). |
| `custitem9` | Formula | No | `custitem_cargofijo_flete` (freight per kg) x weight + `custitem10`. |
| `custitem_drt_ci_maniobras_mxn` | Formula | No | quote x rate x `custitem_drt_ci_maniobras` (% handling). |
| `custitem7` | Formula | No | `custitem_alm_cargofijo_maniobra` (handling per kg) x weight + `custitem_drt_ci_maniobras_mxn`. |
| `custitem_alm_cargos_importetotal` | Formula | No | `custitem9` + `custitem7`. |
| `custitem_articulo_preciomascargo` | Formula | No | charges + unit base price. |
| `custitem_drt_ci_cargo_seguro_mxn` | Formula | No | `custitem_articulo_preciomascargo` x `custitem_drt_ci_cargo_seguro` (% insurance). |
| `custitem_precio_sinmargen` | Formula | No | insurance + price with charges. |
| `custitem_drt_ci_margen_para_venta` | Float | Yes | Sourced from `custitem_pfp_fammargenes_` → `custrecord_drt_ci_m_margen`. |
| `custitem_alm_art_imp_utilidad` | Formula | No | without margin x (100 / (100 - margin) - 1). |
| `custitem_alm_art_preciofinal` | Formula | No | CEIL(ROUND((without margin + profit + NVL(`custitem26`, 0)) x 4, 6)) / 4. |
| `custitem11` | Currency | Yes | Final price stored copy. |
| `custitem_alm_preciofinal_cargos` | Currency | Yes | Without-margin stored copy. |
| `custitem_alm_preciofinal_almacenado` | Currency | Yes | Second final price copy; no writer found. |
| `custitem8` "TOTAL SEGURO" | Formula | No | `custitem_cargo_fijo_seguro` x weight; not used by the chain. |

Facts that contradict the design:
- Freight and handling are not fixed amounts: each one is a per-kg rate x theoretical weight plus a percentage of quote x rate. This contradicts DEC-16.
- Insurance is a percentage of price with charges, not a fixed amount. This confirms P001-R07 and contradicts DEC-16. Reference case check: 32,293.40 x 1% = 322.93.
- The exchange rate field is not stored, so the formula fields already follow every rate change. The stored copies and the price levels do not.

### Existing automation on items and families
| Object | Status | Trigger | What it does |
| --- | --- | --- | --- |
| `customworkflow48` "ACS - Precio Final Almacenado" | Released | Scheduled every 30 minutes over saved search `customsearch2607`; inventory, lot, serialized and non-inventory items | Sets `custitem11` = `custitem_alm_art_preciofinal`; sets item cost and cost estimate = `custitem_alm_preciounitario_base`. |
| `customworkflow49` "ACS - Precio Final Cargos Almacenado" | Released | Scheduled every 30 minutes over `customsearch2608` | Sets `custitem_alm_preciofinal_cargos` = `custitem_precio_sinmargen`. |
| `customworkflow_alm_precios_a_centesimas` | Released | After submit on item create and edit, all contexts | Rounds legacy fields `custitem_drt_ci_precio_sin_margen`, `custitem_drt_ci_precio_final`, `custitem_drt_ci_precio_integrado` and the item base rate to 2 decimals. |
| `customscript_drt_ci_coto_articulo_ue` | Script inactive | After submit on items | Meant to copy `custitem11` and `custitem_alm_preciofinal_cargos` to the price sublist; its payload is always empty, so it writes nothing even when active. |
| `customscript_drt_ci_update_family_sl` + `customscript_drt_ci_update_family_spot` | Released | Manual | Legacy family update on a different record (`customrecord_drt_ci_familia`), not on `customrecord_pfp_famprecios`. |
| `customscript_drt_ci_update_family_margen` | Deployed, not scheduled | Manual | Copies `custrecord_drt_ci_m_margen` to `custitem_drt_ci_margen_para_venta` for items in saved search `customsearch_drt_margen`. |
| `customscript_drt_ci_item_update_mr` | Deployed, not scheduled | Manual | Loads and saves items (re-triggers sourcing and workflows). |
| `customscript_drt_exchangerate_banxico_sc` | Deployed, not scheduled | Bundle 320221 | Banxico exchange rate load; code not available. |
| Workflows `customworkflow_alm_block_add_edit_item`, `customworkflow_alm_des_desc_art` | Released | UI only | Field and access restrictions by role; no price writes. |

Not found: the process that writes price levels 1 and 6. None of the imported workflows or non-bundle scripts writes the price sublist. Candidates: the locked `customscript_drt_ci_update_family_precio`, a bundle script, or a manual or CSV process.

No consumer found for the "Actualizar Articulo" checkboxes (`custrecord_drt_ci_f_actualiazcion`, `custrecord_drt_ci_m_actualizacion`) in the imported code; the locked family price script is the remaining candidate.

### Account features
| Feature | State |
| --- | --- |
| Multiple Currencies | Enabled |
| Currency Exchange Rate Integration | Enabled |
| Multiple Prices | Enabled |
| Quantity Pricing | Enabled: price sublist columns are per quantity break (`price_1_`, ...) |
| Advanced Pricing | Disabled |
| Tax Inclusive Pricing | Disabled |

### deploy.xml
Now deploys only `~/FileCabinet/SuiteScripts/SADS_Pricing_Matrix_Calculator/*` and `~/Objects/SADS/*`; the configuration path was removed so `features.xml` is never deployed. Both folders are empty and git does not track empty folders: unverified whether validation passes on a fresh clone.

### Review decisions (user, 2026-12-10)
- DEC-16 revised: the engine replicates the freight, handling and insurance formulas.
- Price levels 1 and 6 are written today by CSV import and the locked `customscript_drt_ci_update_family_precio`.
- D-12 resolved as DEC-17: replace the existing writers with the project suite (Client Script and item User Event guards for manual edits).
- `src/Objects/Reference/_scan/` deleted after review.
