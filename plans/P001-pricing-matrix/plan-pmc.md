# P001: Pricing matrix calculator

## Reference
Requirement: [docs/documentaci_n_del_proyecto_sads_pricing_matrix_calculator.md](../../docs/documentaci_n_del_proyecto_sads_pricing_matrix_calculator.md), refined in design sessions on 2026-12-09 and 2026-12-10 (design v1 approved by the user on 2026-12-10).

## Objective
Update inventory item prices in bulk and with traceability from a single Suitelet, driven by Price Family and Margin Family changes and by USD exchange rate changes, through a processing queue that doubles as audit log.

## Scope
- Suitelet to edit Price Families and Margin Families: filter, editable sublist, validations, per-family impact preview, confirmation, queue status view and retry of failed items.
- Own pricing engine (pure module, Jest-tested) that computes every stored price field and price levels 1 "Precio base" and 6 "SUBSIDIARIAS" in MXN.
- Processor (Scheduled script that generates a CSV and submits a saved CSV import; DEC-03) that recalculates affected items and writes the queue log.
- Queue and audit custom record with status, origin, totals and detail.
- Daily exchange rate watcher that queues a recalculation of USD-quoted items when the USD rate moves beyond a threshold.
- Lock of direct edits on the two family records (permissions first, User Event as backup).
- Manual item edit suite that replaces the existing writers (DEC-17): a Client Script recalculates prices on manual item edits and User Event guards on items keep stored fields and price levels consistent.

## Out of scope
- Per-customer, discount or promotion pricing. Taxes.
- Item creation. Item types other than inventory items.
- Locking item fields (decision DEC-04).
- Retiring the existing workflows, user events, saved searches, locked script and CSV process before the project suite covers their writes (DEC-17, DEC-18, P001-S09).

## Decisions
| ID | Decision |
| --- | --- |
| DEC-01 | Own engine computes and writes all stored price fields and price levels; it does not rely on the existing workflow or script. |
| DEC-02 | The Suitelet is the only trigger for bulk updates. Individual item edits follow DEC-17. |
| DEC-03 | Write mechanism decided by a feasibility spike (P001-S02; user, 2026-12-15): the scripted CSV import if it can be automated end to end, Map/Reduce if its automation fails at any point. It is not a ranking of the two. Decided 2026-12-16 (user): the scripted CSV import. Gates (a) to (c) of the spike held and gate (d) held through the read-back (Q26); variant A did not run. Evidence: [P001-S02](P001-S02-mr-vs-csv-spike.md) Map/Reduce vs CSV import write spike, section Evidence. |
| DEC-04 | Lock applies to the Price Family and Margin Family records only. |
| DEC-05 | An exchange rate change queues a recalculation automatically (daily Scheduled script). |
| DEC-06 | Conversion currency: US Dollar (id 2). Base currency: MXN (id 1). |
| DEC-07 | Price level 1 = final price. Price level 6 = price without margin x 1.08, rounded to 2 decimals. |
| DEC-08 | Items missing a family are skipped and reported in the queue record. |
| DEC-09 | Inventory items only; sales currency MXN; families apply equally to all subsidiaries. |
| DEC-10 | Notifications live in the queue record only; no email. |
| DEC-11 | Failed items leave the entry as "Partial"; a Suitelet button creates a retry entry linked to the original with only the failed items. |
| DEC-12 | Exchange rate threshold is a script parameter; the watcher runs daily with the rate of the day; changes below the threshold are logged and ignored. |
| DEC-13 | Suitelet screen: filter (price or margin, text or group) and editable sublist (current value, new value, % change, last change date). |
| DEC-14 | Mandatory preview before confirmation: per family, affected items and range of final price change. |
| DEC-15 | Price Family: max +/-6% per change and at least 7 days between changes. Margin Family: no minimum interval; margin must not be 0 and may change by at most 50% up or down per edit (user, 2026-12-22). |
| DEC-16 | Revised 2026-12-10 after P001-S01: the engine replicates the item formulas for freight, handling and insurance (RN-03, RN-04); they are not fixed amounts. |
| DEC-17 | Resolves D-12 (2026-12-10): `customworkflow48`, `customworkflow49`, the locked `customscript_drt_ci_update_family_precio` and the CSV import of price levels are replaced by the project suite (bulk processor, plus a Client Script and User Event guards for manual item edits) and retired in P001-S09. Extended by DEC-18. |
| DEC-18 | Control scope (user, 2026-12-15). Every element that is a component of the price calculation fields is controlled from this project, and any other element that writes or derives those fields or the price levels is disabled. This extends DEC-17 to `customscript_drt_item_ue` (module `drt_item_cm`, function `setPreciosFinales`), `customscript_drt_ci_coto_articulo_ue`, `customworkflow_alm_precios_a_centesimas` and the saved searches `customsearch2607` and `customsearch2608`, which become useless once workflows 48 and 49 are retired. Their functions are replaced by functions in the Client Script and User Event of the project suite (P001-S10) and they are retired in P001-S09. |
| DEC-19 | The rules that validate prices when the CSV or the processor builds its rows are written once, in pure modules, and also run as guards on the item record (Client Script and User Event), to prevent manual errors from the UI (user, 2026-12-15). Level 6 uses the factor 1.08 and the production rounding formulas (RN-06, RN-07). |
| DEC-20 | Resolves D-13 (user, 2026-12-22): families are created only through the Suitelet; family creation via the UI is blocked with a non-script permission change (record access type to a permission list with no Create for the relevant roles). |
| DEC-21 | Resolves D-16 (user, 2026-12-22): each family change creates one queue record; the processor runs one execution per family, up to 10 families per Suitelet submission. Gains error isolation, a precise history and simpler reports; removes the deduplication concern of gap 9. |
| DEC-22 | Resolves D-17 (user, 2026-12-22): the project takes over writing item Cost and Cost Estimate. Cost is the landed cost = base price plus freight, handling and insurance (the price without margin `custitem_alm_preciofinal_cargos`), not the base-only `custitem_alm_preciounitario_base` that `customworkflow48` writes today. Superseded by DEC-28. |
| DEC-23 | Exchange rate threshold = 1% relative change vs. the last applied rate (user, 2026-12-22). The watcher run time is pending until the rate-update schedule is known. |
| DEC-24 | Resolves D-18 (user, 2026-12-22): level 6 uses factor 1.08 (confirming DEC-07 and DEC-19). Recalculation on manual edit triggers on any stored field that is a formula input — unit conversion `custitem_alm_articulo_conversionunidad`, quote `custitemalm_articulo_preciocotizacion`, weight `custitem_drt_ci_precio_teorico`, the charge fields (`custitem_cargofijo_flete`, `custitem_drt_ci_flete`, `custitem_alm_cargofijo_maniobra`, `custitem_drt_ci_maniobras`), insurance `custitem_drt_ci_cargo_seguro`, and a Price Family or Margin Family change. |
| DEC-25 | Resolves gap 10 (user, 2026-12-22): the processor skips inactive inventory items (`isinactive` = T) in the family and reports them as skipped with reason `INACTIVE` in the queue detail, like DEC-08. |
| DEC-26 | Resolves gaps 6 and 7 (user, 2026-12-22): the three stored legacy fields `custitem_drt_ci_precio_sin_margen`, `custitem_alm_preciofinal_almacenado` and `custitem_drt_ci_cargos_flete_mxn` are not written or rounded by the project; they stay out of the engine and the CSV. |
| DEC-27 | Resolves the centésimas rounding (user, 2026-12-22): the legacy fields rounded by `customworkflow_alm_precios_a_centesimas` are out of scope and are no longer part of the price calculation; RN-06 covers the final price rounded by the project. The workflow is retired in P001-S09 without a replacement for those fields. |
| DEC-28 | Resolves the Cost and Cost Estimate semantics (user, 2026-12-27, revised same day): the project does not write Purchase Price (`cost`); NetSuite derives it natively from the latest purchase. Cost Estimate (`costestimate`, Item Defined Cost) = final price `custitem11`, rounded to 2 decimals (RN-06). Supersedes DEC-22, which wrote both as the landed cost `custitem_alm_preciofinal_cargos`. |
| DEC-29 | The Suitelet deployment always runs as Administrator, and its audience limits who can open it: Administrator and the five approved roles (user, 2026-12-30). The roles need no permission on the families, so DEC-20 can remove their Create and Edit. The audience and the validations of the Suitelet are the only access control. |
| DEC-30 | The family lock is configuration only, without a guard script, and P001-S07 is merged into P001-S06 (user, 2026-12-30). Both family records use a permission list: only Administrators edit from the record, the other roles only view, and everyone else changes families through the Suitelet. Accepted risk: a price or margin that an Administrator changes on the record does not update the items and does not count for the 7-day rule of DEC-15. |

## Business rules (pure domain, no N/ modules)
| ID | Rule |
| --- | --- |
| RN-01 | Exchange rate = 1 when the quote currency is MXN; for USD, the NetSuite USD to MXN rate in effect on the run date. |
| RN-02 | Unit base price = quote price x exchange rate x `custitem_alm_articulo_conversionunidad`. |
| RN-03 | Freight = `custitem_cargofijo_flete` x weight (`custitem_drt_ci_precio_teorico`) + quote x rate x `custitem_drt_ci_flete` (%). Handling = `custitem_alm_cargofijo_maniobra` x weight + quote x rate x `custitem_drt_ci_maniobras` (%). Base price with charges = unit base price + freight + handling. |
| RN-04 | Insurance = base price with charges x `custitem_drt_ci_cargo_seguro` (%). Price without margin = base price with charges + insurance. |
| RN-05 | Profit amount = price without margin x (100 / (100 - margin) - 1). |
| RN-06 | Final price = CEIL(ROUND((price without margin + profit + NVL(`custitem26`, 0)) x 4, 6)) / 4. |
| RN-07 | Price level 1 = final price; price level 6 = ROUND(price without margin x 1.08, 2), computed on the stored `priceWithoutMargin` rounded to 2 decimals (`custitem_alm_preciofinal_cargos`); currency MXN; first quantity break column only (Quantity Pricing is enabled). |
| RN-08 | Stored fields written: `custitemalm_articulo_preciocotizacion` (quote), `custitem_drt_ci_margen_para_venta` (margin), `custitem11` (final), `custitem_alm_preciofinal_cargos` (without margin). The exchange rate field `custitem_drt_ci_exchangerate` is not stored and is not written. |
| RN-09 | Skip the item, with a reason, when a family is missing or margin >= 100. |
| RN-10 | Controlled rounding (verified 47/47 items to the cent against FAM 012 MXN and FAM 063 USD, confirmed 2026-12-22): every intermediate currency value (`unitBasePrice`, `freightPercentAmount`, `handlingPercentAmount`, fixed freight x weight, fixed handling x weight, `freightTotal`, `handlingTotal`, `totalCharges`, `priceWithCharges`, `insuranceAmount`, `priceWithoutMargin`, `profitAmount`) is rounded half away from zero to 2 decimals before the next step. Only RN-06 applies `CEIL(ROUND(x * 4, 6)) / 4`. |

Reference case (item form screenshot, recomputed to the cent): quote 25.10; rate 1.00; conversion 1,193.40; freight + handling 2,339.06; insurance 1% (322.93); margin 25. Results: unit base 29,954.34; with charges 32,293.40; without margin 32,616.33; profit 10,872.11; final 43,488.50; level 6 35,225.64.

## Components
Architecture level 2 (ports and adapters): several script types share the same rules and a queue, and the write adapter is interchangeable.

| Component | File / script ID | Trigger | Responsibility |
| --- | --- | --- | --- |
| Suitelet | `SADS_SL_price_update.js` / `customscript_sads_sl_price_update`, with `SADS_CS_price_update.js` (on-screen help), `SADS_CM_price_request.js` and `SADS_CM_price_preview.js` (pure) and `SADS_CM_family_data.js` (adapter) | User | Edit, validate, preview, confirm, save families, create queue entry, show status, retry failed items. |
| Processor | `SADS_SS_price_processor.js` / `customscript_sads_ss_price_processor`, with `SADS_CM_price_batch.js` (pure) and `SADS_CM_price_data.js` (adapter) | Suitelet, watcher, previous run | Take next queued entry, compute values with the engine, build and validate the CSV, submit the saved import, reconcile the read-back, update the entry, chain the next entry. |
| Saved CSV import | `custimport_sads_prices_update` (SDF object, per P001-S02) | Processor | Map the item Internal ID, `custitem11`, `custitem_alm_preciofinal_cargos`, the quote, the margin and price levels 1 and 6. |
| CSV rows module | `SADS_CM_price_batch.js` (replaces the spike module) | Processor | Build the CSV rows from the engine results, skip items with a reason, reconcile the read-back. |
| Exchange rate watcher | `SADS_SS_fx_watch.js` / `customscript_sads_ss_fx_watch` | Daily schedule | Compare the USD rate of the day with the last applied rate; queue an entry when the change reaches the threshold. |
| Item price client | `SADS_CS_item_price.js` / `customscript_sads_cs_item_price` | Manual item edit in the UI | Recalculates prices with the engine when a stored formula-input field changes (DEC-24); runs the same rules as the processor validation (DEC-19). |
| Item price guard | `SADS_UE_item_price_guard.js` / `customscript_sads_ue_item_price_guard` | beforeSubmit / afterSubmit on inventory items | Keeps stored price fields and price levels consistent outside the processor, with the same rules as the processor validation (DEC-19); level 6 uses factor 1.08 (DEC-24). |
| Pricing engine | `SADS_CM_price_engine.js` | - | RN-01 to RN-10. |
| Family rules | `SADS_CM_family_rules.js` | - | DEC-15 validations; limits as script parameters. |

## Data model
Verified (query results and imported objects in `src/Objects/CustomRecs/`):
- Price levels 1 "Precio base" and 6 "SUBSIDIARIAS"; currencies MXN (1) and US Dollar (2).
- Price Family: `customrecord_pfp_famprecios` ("DRT- Familia de precios"); base price `custrecord_drt_ci_f_precio` (Currency, label "Precio Base de Calculo"); spot price `custrecord_drt_ci_f_precio_spot` (Float); quote unit `custrecord_alm_unidaddecotizacion_fam` (list `customlist_alm_lista_unidadcotizacion`); flag `custrecord_drt_ci_f_actualiazcion` (Checkbox "Actualizar Articulo").
- Margin Family: `customrecord_pfp_fammargenes_` ("DRT CI - Familia de margenes"); margin `custrecord_drt_ci_m_margen` (Float); flag `custrecord_drt_ci_m_actualizacion` (Checkbox "Actualizar Articulo").
- Writers found in the sandbox (P001-S02 research, imported objects): the scheduled workflows 48 and 49 write `custitem11` and `custitem_alm_preciofinal_cargos` from formula fields; the user event `customscript_drt_item_ue` sets level 1 = `custitem11` and level 6 = `custitem_alm_preciofinal_cargos` x 1.05 (P001-F08, P001-F09). The formula fields have `storevalue` F and cannot be written by a CSV import; only stored fields and price levels can (P001-F10).
- Item fields: resolved from imported XML in [P001-S01](P001-S01-sdf-discovery.md) Discovery of existing pricing objects with SDF, section Evidence. Inputs: `custitem_pfp_famprecios_`, `custitem_pfp_fammargenes_`, `custitem_moneda_cotizacion`, `custitem_alm_articulo_conversionunidad`, `custitem_drt_ci_precio_teorico`, `custitem_cargofijo_flete`, `custitem_drt_ci_flete`, `custitem_alm_cargofijo_maniobra`, `custitem_drt_ci_maniobras`, `custitem_drt_ci_cargo_seguro`, `custitem26`.

### Price chain: item fields sourced from the families
Verified in the field XML under `src/Objects/Reference/itemcustomfield/` and `src/Objects/CustomRecs/`, except where marked.

| Item field | Label | Sourced from | Stored |
| --- | --- | --- | --- |
| `custitemalm_articulo_preciocotizacion` | Precio de cotizacion | `custrecord_drt_ci_f_precio` of the Price Family, through `custitem_pfp_famprecios_` | Yes |
| `custitem_drt_ci_margen_para_venta` | Margen para venta | `custrecord_drt_ci_m_margen` of the Margin Family, through `custitem_pfp_fammargenes_` | Yes |
| `custitem_drt_ci_precio_spot_in` | Precio Spot | `custrecord_drt_ci_f_precio_spot` of the Price Family, through `custitem_pfp_famprecios_` | No |
| `custitem_drt_ci_exchangerate` | Tipo de cambio a moneda base | Exchange rate of the currency in `custitem_moneda_cotizacion` | No |

- The Suitelet edits `custrecord_drt_ci_f_precio` ("Precio Base de Calculo") on the Price Family and `custrecord_drt_ci_m_margen` ("Margen") on the Margin Family. The quote price of the items follows the Price Family through sourcing (user, 2026-12-16).
- Sourcing refreshes the stored item values only when the item record is opened, not when the family changes (user, 2026-12-16). The processor therefore writes the quote price and the margin on every affected item (RN-08), and the CSV carries both fields.
- The checkbox "Actualizar Articulo" on both families belongs to a previous development and has no function. The project does not use it unless a later decision gives it one (user, 2026-12-16).
- `custitem_alm_articulo_conversionunidad` is filled manually and is an input of RN-02. `custitemalm_articulo_unidadcotizacion` is filled manually and is informational; it is not part of the calculation (user, 2026-12-16). The user believes it may be sourced from the Price Family; its field XML shows no sourcing. PENDING: confirm.
- `custitem_alm_articulo_basedelcalculo` ("BASE DEl CALCULO (MXN)") is a formula field and informational: nothing copies it. It is the base that is multiplied by the unit conversion to obtain the unit base price `custitem_alm_preciounitario_base` (user, 2026-12-16).
- PENDING: relation between the stored item field `custitem_drt_ci_precio_spot` (label "Precio Base de Calculo") and the family field with the same label.

New queue record `customrecord_sads_price_update`:
| Field | Type | Rule |
| --- | --- | --- |
| Status | List `customlist_sads_pu_status`: Queued, Running, Waiting, Succeeded, Failed, Partial | Waiting = import submitted, awaiting completion; Partial = at least one item failed. |
| Origin | List: Suitelet, Exchange rate, Retry | - |
| Original entry | Record `customrecord_sads_price_update` | Retries only. |
| Items to process | Long text (IDs) | Retries only. |
| Affected family | Long text (JSON: ID, old value, new value) | One family per record (DEC-21). |
| Applied exchange rate | Decimal | Used by the watcher. |
| Requested by, created, started, finished | Employee / date-time | - |
| Totals | Integers | Processed, updated, skipped, failed. |
| Detail | Long text | Skipped and failed items with reason; overflow to an attached CSV file. |
| Task ID | Text | - |
| Job message | Text | Import job result message (Q26). |
| Percent complete | Text | Import job percent complete (Q26). |
| CSV file ID | Text | Generated CSV file ID. |
| Response CSV | Text | Link or ID to the import response CSV (Q26). |

## Slices
| Slice | Title |
| --- | --- |
| [P001-S01](P001-S01-sdf-discovery.md) | Discovery of existing pricing objects with SDF |
| [P001-S02](P001-S02-mr-vs-csv-spike.md) | Map/Reduce vs CSV import write spike |
| [P001-S03](P001-S03-pricing-engine.md) | Pricing engine (pure module) |
| [P001-S04](P001-S04-queue-processor.md) | Queue record and processor |
| [P001-S05](P001-S05-suitelet.md) | Price update Suitelet |

Candidate slices, written as files once the previous ones settle the unknowns:
| Candidate | Result |
| --- | --- |
| P001-S06 | Family lock by configuration, no script (DEC-20, DEC-30). Both family records: access type "Use Permission List" with View for every role that uses families today, and inline editing, inline deleting and quick add turned off. Starts with two checks: the inventory of those roles, and a sandbox test of whether the Core Admin Permission, which three of the five approved roles have, bypasses the list. Verified by hand in the sandbox with two or three roles, including that the Suitelet still saves and creates families. |
| P001-S07 | Merged into P001-S06 (DEC-30). The ID is not reused. |
| P001-S08 | Exchange rate watcher; depends on the processor. |
| P001-S09 | Production deployment, retiring `customworkflow48`, `customworkflow49`, `customscript_drt_item_ue`, `customscript_drt_ci_coto_articulo_ue`, `customworkflow_alm_precios_a_centesimas`, the saved searches `customsearch2607` and `customsearch2608`, the locked script and the CSV process (DEC-17, DEC-18), with written rollback. Excludes or retires the spike objects, parameterizes file and folder per environment, and defines who replaces the rounding of the centésimas workflow (P001-F13). Starts with the scriptid and definition comparison between sandbox and production (P001-R11). |
| P001-S10 | Manual item edit suite: Client Script recalculation and item User Event guards, which replace the derivation of `customscript_drt_item_ue` (DEC-17, DEC-18, DEC-24). Depends on gate (c) and on `INVTITEM.RUNITPRICE`; adds a regression run of the processor with the guards active. |

## Open decisions
| ID | Question | Blocks |
| --- | --- | --- |
| D-11 | Resolved 2026-12-22 by DEC-15. | - |
| D-12 | Resolved 2026-12-10 by DEC-17. | - |
| D-17 | Resolved 2026-12-22 by DEC-22. | - |
| D-18 | Resolved 2026-12-22 by DEC-24. | - |
| D-13 | Resolved 2026-12-22 by DEC-20. | - |
| D-14 | Watcher run time (threshold 1% resolved by DEC-23). | Closing P001-S08 |
| D-16 | Resolved 2026-12-22 by DEC-21. | - |

## Risks
Risks and findings live in [TESTS.md](../../TESTS.md), section Pricing matrix calculator.
