# Audit before redefining P001-S03

Date: 2026-12-16. Requested by the user after the close of [P001-S02](../P001-S02-mr-vs-csv-spike.md).
Type: evidence. Findings only. No plan, slice, risk or status file was changed by this audit.
Labels used: Fact (read in a file or run in the sandbox), Inference (derived, not verified), Unknown (no source).

## 1. Scope and method

The audit has two parts.

| Part | Question |
| --- | --- |
| A | Do the plan, the slices and the supporting documents still agree after the changes made in P001-S02? |
| B | What does the candidate P001-S03 assume that no document, test or run supports? |

For part B the candidate row of [plan-pmc.md](../plan-pmc.md) was split into the chain of claims below. Each claim was checked against a test or run of P001-S02, a field or workflow XML, or a statement by the user.

| Link in the S03 chain | Support | State |
| --- | --- | --- |
| 1. Read the 11 item inputs with SuiteQL | All 11 are stored (`storevalue` T) with normal display (XML). SuiteQL read the quote and the margin in S02. | Partial: the percent fields were not read. |
| 2. Recompute RN-01 to RN-07 | Formula structure in XML. | Structure yes, rounding no. |
| 3. Build the CSV | Module `SADS_CM_spike_csv_rows.js` with Jest tests. | Proven. |
| 4. Write `custitem11`, `custitem_alm_preciofinal_cargos`, levels 1 and 6 | Write run of 2026-12-16: 95 of 95 valid items equal to the cent. | Proven. |
| 5. Write the quote and the margin with a new value | S02 wrote the value the items already had. | No support. |
| 6. Know which items failed | Read-back query Q5. | Proven. |
| 7. Know why they failed and show it in the queue | Only the response CSV of the Import Status page. | No support. |
| 8. Reconcile against the item formula fields | R02, R08, dependency note of S02. | Contradictory. |

## 2. Part A: consistency after P001-S02

### 2.1 Lines of the S02 slice file that no longer describe what happened

| Section, line | Says | Verified fact |
| --- | --- | --- |
| Includes, 15 | Remove the entry form and the quote mapping; start from `custimportcustimport_sads_sample1`. | The import is `custimport_sads_prices_update`. It keeps the entry form and the quote and also maps the margin (5 fields). |
| Includes, 22 | The manifest declares dependencies on `custitem11` and `custitem_alm_preciofinal_cargos`. | It declares 5 objects plus the `INVENTORY` feature. |
| Includes, 16 | The variant A probe is not deployed. | `customscript_sads_mr_spike_price` was deployed (P001-S02-T14). |
| Includes, 10 | Failure cases carry an invalid value in the write payload. | They carry the nonexistent price level `99` (P001-F14). |
| Excludes, 30 | No writes to the quote or the margin. | The CSV writes both, with the value the item already had. |
| Decision criteria 0(d), 38 | Pending Q26. | Q26 was answered: a read-back counts. |

The plan links this file as the evidence of DEC-03. Whether to rewrite Includes and Excludes or keep them as the record of the original design is a decision of the user.

### 2.2 Plan

| Point | Finding |
| --- | --- |
| Scope, line 12 | "Map/Reduce or generated CSV, chosen in P001-S02". It was chosen. |
| Components, processor row | The processor is `SADS_MR_price_update.js`, a Map/Reduce. With DEC-03 it must be a Scheduled script: only Scheduled scripts, RESTlets and bundle scripts can call `CsvImportTask.submit()` (S02 criterion 0(b), confirmed by the run). The Suitelet must start that Scheduled script, not the import. |
| Components | The saved import, the Scheduled script and the CSV rows module are not listed. |
| Queue record | No fields for the job message, the percent complete, the CSV file ID or the link to the response CSV. The user asked for them in Q26. P001-R04 says "goes to P001-S03", but the candidate row does not include it. |
| Retries (DEC-11) | Finding the failed items depends on the read-back (closure of P001-R04). Neither Components nor the S03 row says so. |
| Relative folder path | The user asked for a relative path so the folder ID does not matter in production (2026-12-16). A text search in the plan, TESTS.md, STATUS.md and the S02 slice found no record of it. |
| Level 6 | RN-07 applies 1.08 to the price without margin, unrounded. The S02 test rule applies it to the stored value rounded to 2 decimals. They can differ by one cent. No decision is recorded. |
| Other stored price fields | `custitem_drt_ci_precio_sin_margen`, `custitem_alm_preciofinal_almacenado` and `custitem_drt_ci_cargos_flete_mxn` have no decision. D-17 covers item cost only. No slice replaces the rounding of `customworkflow_alm_precios_a_centesimas` (P001-F13). |

### 2.3 Other files

| File | Finding |
| --- | --- |
| `AGENTS.md` | Says "PENDING: subfolders", but `spike/` is in use and S02 confirms the name. `git hook run pre-commit` and `core.hooksPath` are not mentioned. `core.hooksPath` is not set on this machine, so `git commit` did not run the hook for commit `3eae7b2`. The hook was run by hand before the commit and passed. |
| `STATUS.md` | Does not say what was left in the sandbox: workflows and user event deactivated by hand, 95 items with test values, spike objects deployed. |
| `plans/INDEX.md` | "Updated 2026-12-10". The plan changed until 2026-12-16. |
| Requirement document (written by the user) | By text search it describes a Map/Reduce `sads_pmc_mr.js`, records `customrecord_sads_*` and fields `custitem_sads_*`. The project uses `customrecord_pfp_*`, `custitem_pfp_*` and a CSV import. Not edited. Only excerpts were read. |

### 2.4 Candidate slices

| Slice | Still correct | Change needed |
| --- | --- | --- |
| P001-S03 | No | See section 5. |
| P001-S04 Suitelet | Yes | State that it starts the Scheduled script. |
| P001-S05 Family lock | Yes | None. |
| P001-S06 Exchange rate watcher | Yes | Depends on the processor. |
| P001-S07 Production | No | Exclude or retire the spike objects. Parameterize file and folder per environment. Define who replaces the rounding of P001-F13. |
| P001-S08 Manual edit suite | Yes, with reservations | Depends on gate (c) of section 5 and on `INVTITEM.RUNITPRICE`. Add a regression run of the processor with the guards active. |

## 3. Part B: gaps in the S03 chain

| # | Finding | Type | Consequence |
| --- | --- | --- | --- |
| 1 | S02 never changed the quote or the margin. The CSV repeated their value and the system notes (Q6) show neither field as modified. Both fields have sourcing (`sourcelist` and `sourcefrom` in the XML). Unknown: whether the import keeps a different value or sources it again on save. | Fact and unknown | RN-08 and all of S03 depend on it. If it fails, the processor cannot be CSV only. |
| 2 | Intermediate rounding is not specified. The formula fields checked as CURRENCY are `custitem_alm_preciounitario_base`, `custitem_articulo_preciomascargo`, `custitem_alm_cargos_importetotal`, `custitem_drt_ci_cargo_seguro_mxn`, `custitem_precio_sinmargen`, `custitem_alm_art_imp_utilidad` and `custitem_alm_art_preciofinal`. The type of `custitem7`, `custitem9`, `custitem10` and `custitem_drt_ci_maniobras_mxn` was not read. Only the final price has an explicit `ROUND` and `CEIL`. RN-10 asks for the cent without saying where to round. The level 6 case (39.90 against 39.91 in the worked example) is one instance. An earlier check that the final price does not change covered one scenario only. | Fact | The engine and its tests cannot be written until the rule is fixed with real data. |
| 3 | The reconciliation targets production, but the rule is sandbox only. P001-R08 and P001-R09 defer the reconciliation "against production in P001-S03 (P001-R02)". The input of 2026-12-11 says sandbox only until P001 concludes. The sandbox is outdated and the user tests with fictitious data. | Contradiction | S03 cannot meet its reconciliation criterion. The source of the test data must be defined. |
| 4 | The queue status list (Queued, Running, Succeeded, Failed, Partial) has no state for "import submitted, waiting". `submit()` returned `PENDING` at once and the job took about 1 minute for 100 rows. The read-back can run only after the job ends. | Fact | The processor needs two phases: submit, then reconcile. The plan describes one step. |
| 5 | The queue Detail promises "failed items with reason". The reason exists only in the response CSV of the Import Status page. The read-back gives the item, not the cause. Whether a script can read the job message, the percent or the response CSV is not verified (`CsvImportTaskStatus` documents only `status` and `taskId`). | Contradiction | The Q26 requirement has no technical support yet. |
| 6 | `custitem_drt_ci_precio_sin_margen` is stored but its display type is static text, and the saved import has `ignorereadonly` T. This matches the user's observation that some fields do not appear in the mapping list. P001-F10 records only formula fields. | Inference | A stored field is not always writable by CSV. |
| 7 | `custitem_alm_preciofinal_almacenado` appears only in a commented line of `drt_item_cm.js`. `custitem_drt_ci_cargos_flete_mxn` appears nowhere in the imported code. The centésimas workflow only rounds `custitem_drt_ci_precio_sin_margen`. Objects not imported to `src/` could use them. | Fact, limited | The three fields remain undecided. |
| 8 | There is no count per Margin Family. Q03 counted per Price Family only (largest 192 items). A margin change affects items of several Price Families. The 100-item sample has 4 margin values (20, 25, 27 and 40). | Fact and inference | It is an inference that margin batches are the largest. The S02 extrapolation does not cover them. |
| 9 | An item can be affected by a Price Family and a Margin Family in the same entry. The plan has no rule to deduplicate. | Gap | Two rows for one ID break the import. `parseSample` rejects repeated IDs, the processor has no such rule. |
| 10 | There is no rule for inactive items. The S02 queries filter `isinactive = 'F'`. DEC-08 covers only items without a family. | Gap | A reactivated item keeps old prices. |
| 11 | `custitem_drt_ci_flete`, `custitem_drt_ci_maniobras` and `custitem_drt_ci_cargo_seguro` are `PERCENT` fields. How SuiteQL returns them (1, 0.01 or text) was not tested. S02 read one currency field and one float field. | Unknown | A factor 100 error would pass tests with invented data. |
| 12 | RN-01 uses the rate of the run date. The item formulas use the sourced, non-stored field `custitem_drt_ci_exchangerate`. P001-R09 was dismissed because the sample was all MXN. | Contradiction | USD items can differ between the engine and the item form. S03 has no USD scenario. |
| 13 | Price level IDs 1 and 6 and the currency `MXN` are constants of the rows module. They were checked in the sandbox only. | Fact | P001-R11 does not include them in the pre-production comparison. |
| 14 | Spike objects sit in the deploy path: the Map/Reduce spike, the Scheduled spike with sandbox IDs `3162769` (file) and `1124946` (folder), and the variant A modules. The saved import has `allroles` T and `ispublic` T, wider than the user intention of 2026-12-11 (import runs only by script). | Fact | No risk row exists. S03 must decide whether to promote, rename or retire this code. |

### 3.1 Risks not in TESTS.md

| Statement | Basis | Consequence |
| --- | --- | --- |
| A production deploy would carry the spike objects. | `src/deploy.xml` deploys `Objects/SADS/*` and the whole script folder. The files listed are the Map/Reduce spike, the Scheduled spike and the saved import. The Scheduled spike XML holds the sandbox file and folder IDs. | Test code in production, or a deployment with IDs that do not exist. P001-S07 does not mention it. |
| It is unknown whether the option "Run Server SuiteScript and Trigger Workflows" off prevents user events and workflows in a scripted import. | P001-R12 was closed because the deployments were off (P001-S02-T11), not because it was tested. | S03 would run with the S08 guards active, and D-18 assumes a "processor context" that was not measured. No risk tracks it. |

Also recorded: the read-back shows `INVTITEM.RUNITPRICE` changing with level 1 (inference: it follows level 1). S08 must account for it.

### 3.2 Confirmed from XML

All 13 fields below are stored (`storevalue` T) with normal display.

| Field | Type | Note |
| --- | --- | --- |
| `custitem_pfp_famprecios_` | List | Price Family of the item |
| `custitem_pfp_fammargenes_` | List | Margin Family of the item |
| `custitem_moneda_cotizacion` | List | Quote currency |
| `custitem_alm_articulo_conversionunidad` | Currency | Conversion, input of RN-02 |
| `custitem_drt_ci_precio_teorico` | Float | Weight. Independent field, not a formula of the conversion |
| `custitem_cargofijo_flete` | Currency | Default 0.00 |
| `custitem_drt_ci_flete` | Percent | Default 0.0% |
| `custitem_alm_cargofijo_maniobra` | Currency | Default 0.00 |
| `custitem_drt_ci_maniobras` | Percent | Default 0.0% |
| `custitem_drt_ci_cargo_seguro` | Percent | Default 0.0% |
| `custitem26` | Currency | Compensatory charge |
| `custitemalm_articulo_preciocotizacion` | Currency | Sourced from `custrecord_drt_ci_f_precio` through `custitem_pfp_famprecios_` |
| `custitem_drt_ci_margen_para_venta` | Float | Sourced from `custrecord_drt_ci_m_margen` through `custitem_pfp_fammargenes_` |

Formula chain (all formula fields have `storevalue` F):

| Field | Formula |
| --- | --- |
| `custitem_alm_preciounitario_base` | quote x `custitem_drt_ci_exchangerate` x conversion |
| `custitem10` | quote x exchange rate x % freight |
| `custitem_drt_ci_maniobras_mxn` | quote x exchange rate x % handling |
| `custitem9` | `custitem_cargofijo_flete` x weight + `custitem10` |
| `custitem7` | `custitem_alm_cargofijo_maniobra` x weight + `custitem_drt_ci_maniobras_mxn` |
| `custitem_alm_cargos_importetotal` | `custitem9` + `custitem7` |
| `custitem_articulo_preciomascargo` | `custitem_alm_cargos_importetotal` + `custitem_alm_preciounitario_base` |
| `custitem_drt_ci_cargo_seguro_mxn` | `custitem_articulo_preciomascargo` x % insurance |
| `custitem_precio_sinmargen` | `custitem_drt_ci_cargo_seguro_mxn` + `custitem_articulo_preciomascargo` |
| `custitem_alm_art_imp_utilidad` | `custitem_precio_sinmargen` x (100 / (100 - margin) - 1) |
| `custitem_alm_art_preciofinal` | CEIL(ROUND((`custitem_precio_sinmargen` + `custitem_alm_art_imp_utilidad` + NVL(`custitem26`, 0)) x 4, 6)) / 4 |

This resolves the structure that the limit of P001-S01-T06 left open (the split between freight and handling). The remaining unknown is the rounding (gap 2).

## 4. Worked scenarios of the session

Assumptions: currency MXN (rate 1), conversion 1.78, theoretical weight 1.78, freight 1.72 per kg, handling 0.15 per kg, % freight 0, % handling 0, insurance 1%, compensatory charge 0. Figures computed with Python `Decimal`, half-up rounding.

| Scenario | Price without margin (stored) | Final price | Level 1 | Level 6 |
| --- | --- | --- | --- | --- |
| Quote 19.5, margin 25 | 38.42 | 51.25 | 51.25 | 41.49 |
| Quote 19.8, margin 25 (+1.54%, within the +/-6% of DEC-15) | 38.96 | 52.00 | 52.00 | 42.08 |
| Quote 19.5, margin 27 | 38.42 | 52.75 | 52.75 | 41.49 |

A quote change moves the quote, the price without margin, the final price and both levels. A margin change moves the margin, the final price and level 1 only.

## 5. Proposed redefinition of P001-S03

WORKFLOW "When to split" applies: deployment or external writes together with other work (criterion 2) and more files than the threshold of 5 (criterion 3). Numbering of the later slices is a decision of the user.

| Slice | Content | Closes when |
| --- | --- | --- |
| S03 Engine | Pure module with RN-01 to RN-10 and an explicit rounding rule. Jest scenarios: reference case, the scenarios of section 4, a 0.25 boundary, USD, non-zero percentages, weight different from the conversion, missing family, margin >= 100. Decides the base of level 6. No writes to NetSuite. | Scenarios pass against the expected results supplied by the user. |
| S04 Queue and processor | Gates first, each with evidence: (a) write the quote and the margin with a different value and read them back; (b) read the job message, percent or response CSV by script; (c) what user events and workflows run in a scripted import with the option off. Then: queue record with waiting and verification states, deduplication, inactive items, folder by path, retirement or promotion of the spike code, pilot of one Price Family and one Margin Family. | Sandbox pilot with a read-back that shows no differences. |
| Later slices | Suitelet, lock, watcher, production and manual edit suite move one number up. | Decision of the user. |

If gate (a) fails, the write mechanism changes, so it runs before any queue code. P001-R02, P001-R05 and P001-R06 are assigned to P001-S03 today and must be reassigned on the split (WORKFLOW: every risk of a slice is closed, dismissed or written as a new slice before its commit).

## 6. Inputs and decisions needed from the user

| Item | Used for |
| --- | --- |
| Read-only SuiteQL result of inventory items per Margin Family (the agent can write the query) | Gap 8 |
| 4 to 6 items with their input values and the results shown by the item form, including one in USD and one with non-zero percentages | Gaps 2, 3, 11 and 12 |
| Decision on the three other stored fields and on who replaces the rounding of the centésimas workflow | Gaps 6 and 7 |
| Decision on inactive items | Gap 10 |
| Decision to rewrite or keep the Includes and Excludes of the closed S02 slice | Section 2.1 |
| Decision on the numbering after the split | Section 5 |

## Assumptions, sources and limits

Assumptions (marked as such):
- The worked scenarios of section 4 assume the percentages of freight and handling and the compensatory charge are 0. The user did not state them.
- Gap 8 assumes the margin families are fewer and larger than the price families. The sample covers 3 price families and 100 items.

Sources:
- `plans/P001-pricing-matrix/plan-pmc.md`, `P001-S01-sdf-discovery.md`, `P001-S02-mr-vs-csv-spike.md`, `TESTS.md`, `STATUS.md`, `plans/INDEX.md`, `README.md`, `AGENTS.md`, `src/deploy.xml`.
- Field XML in `src/Objects/Reference/itemcustomfield/`, the saved import `src/Objects/SADS/custimport_sads_prices_update.xml`, the workflow `customworkflow_alm_precios_a_centesimas.xml` and `drt_item_cm.js`.
- Evidence of S02: `Q05-P001-S02-readback-1.json`, `results.csv`, `P001-S02-item-queries.md` (Q3, Q4, Q5, Q6).
- Statements of the user in the session of 2026-12-16.

Limits:
- Nothing was run in NetSuite for this audit. The facts about runs come from the S02 evidence.
- The search for writers of the extra stored fields covers only objects and scripts imported to `src/`, not the whole account.
- Of the requirement document and S01 only excerpts were read.
- The type of four formula fields of the chain (`custitem7`, `custitem9`, `custitem10`, `custitem_drt_ci_maniobras_mxn`) was not read.
- `verify-docs.ps1` was not run after creating this file.
