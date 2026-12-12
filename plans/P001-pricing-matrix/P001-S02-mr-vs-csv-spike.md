# P001-S02: Map/Reduce vs CSV import write spike

- Status: in-progress
- Plan: [P001](plan-pmc.md)

## Objective
Measure on a sandbox sample of 100 inventory items how a Map/Reduce script and a scripted CSV import each write price levels 1 and 6, so DEC-03 is decided on evidence.

## Includes
- Select the sample with a read-only SuiteQL query, run by the user because the agent cannot authenticate the NetSuite connector: 100 inventory items that have a Price Family, a Margin Family and a quote currency, of which 95 are valid cases and 5 are deliberate failure cases (an invalid value in the write payload). The query and the 100 item IDs go in Evidence.
- Count, with read-only SuiteQL, the inventory items per Price Family in the sandbox, to extrapolate run time to the largest family.
- Snapshot the original values of the sample before any write: price levels 1 and 6 (first quantity break, MXN), `custitem11` and `custitem_alm_preciofinal_cargos`. The snapshot is the Q04 result file `Q04-P001-S02-100items-Sample.json` in this plan folder; the project keeps every artifact used by a plan inside its plan folder (user, 2026-12-11).
- Spike variant A: a Map/Reduce script that loads each item, sets price levels 1 and 6 (first quantity break) to a test value and saves it.
- Spike variant B: a script that generates a CSV file and starts a saved CSV import through `N/task`, writing the same test values. The CSV column to field mapping is defined first. The user then authors the saved CSV import once in the sandbox UI from that mapping, and it is brought into the project with `suitecloud object:import` into `src/Objects/SADS/` (the folder `deploy.xml` deploys; the import destination option is unverified). From then on it is deployed as XML and run only by script through `N/task`.
- Test value rule, identical in both variants: new level value = original level value + 0.25. It is checkable per item and needs no engine.
- Run each variant once on the same 100 items, restoring the snapshot between runs.
- Measure per variant: end-to-end time from task start to finished status, governance or yield behavior, items written, items failed, whether the failure reason of each item is readable by script, and every field that changed on the items besides levels 1 and 6 (side effects of workflows and User Events).
- Apply the decision criteria below, write DEC-03 in the plan, and update P001-R04 in TESTS.md.
- Spike code lives in a `spike/` subfolder of `src/FileCabinet/SuiteScripts/SADS_Pricing_Matrix_Calculator/` (subfolder name is a proposal; AGENTS.md lists subfolders as PENDING). Script IDs follow the project naming rules.
- Restore the sample to the snapshot values at the end.

Approvals needed during the slice, each asked when reached: A-04 for `suitecloud project:deploy` to the sandbox; A-05 for the writes to sandbox items; A-07 for `object:import` or `object:list` if the saved CSV import is created in the account and imported back.

## Excludes
- The production account. Any deployment to production.
- The pricing engine, the queue record, the Suitelet and the family lock. The spike uses the test value rule, not RN-01 to RN-10.
- Writes to the stored price fields on purpose. Only price levels 1 and 6 are written; any change to other fields is observed and recorded, not produced.
- Retiring `customworkflow48`, `customworkflow49` or the locked script (P001-S07), and deciding D-17.
- Deleting the spike scripts from the sandbox. That needs its own approval (U-06).
- Running the CSV import from the UI as a user process. Granting a role import permissions would let it use the import tool for other purposes (user, 2026-12-11); the import runs only by script.

## Decision criteria
Applied in this order. Criteria 0 to 2 are gates; criterion 3 decides among the variants that pass them.
0. Feasibility of variant B: the saved CSV import, authored in the sandbox UI, can be imported into the project as XML and deployed from it, and run by script. If it cannot, and its results cannot be read by script, Map/Reduce is chosen without further measurement. If it cannot, but its results can be read by script, stop and consult the user, because the import would then live only in the account and could not be automated.
1. Correctness: after the run, levels 1 and 6 equal original + 0.25 to the cent for every valid item. A variant that fails this is discarded.
2. Per-item failure reporting: the processor can read which item failed and why, and write it to the queue Detail (DEC-11). A variant that cannot is discarded unless the other fails criterion 1.
3. Performance: no maximum run time exists (user, 2026-12-11), so the variant with the shorter extrapolated run time for the largest family is used.

Side effects on other fields are recorded and reviewed with the user; they do not decide. If the times are equal, Map/Reduce is chosen because the processor logic then stays in one script type (assumption, to confirm in review).

## Acceptance criteria
1. The sample has 100 distinct inventory item IDs (95 valid, 5 failure cases), and the snapshot has one row per item with all the captured values. Both are verified by count.
2. Variant A and variant B each ran once on the same 100 items.
3. After each run, a read-back query shows levels 1 and 6 (first quantity break) equal to original + 0.25 for every valid item the variant reports as written; a mismatch list is in Evidence.
4. Evidence has, per variant: elapsed time, items written, items failed, failure reasons as the script could read them (or "not available" with the call that returned it), and the list of side-effect field changes.
5. Evidence has the item count per Price Family and the run time extrapolated to the largest family, written as an extrapolation.
6. The plan records DEC-03 with the variant chosen, the criterion that decided it and a link to this file. P001-R04 is Closed or Open with its new basis in TESTS.md.
7. After the restore, levels 1 and 6 of the 100 items equal the snapshot.

## Verification
| Step | Procedure | Expected result |
| --- | --- | --- |
| 1 | Count the rows of the sample query result and of the snapshot file. | 100 and 100. |
| 2 | After each run, query levels 1 and 6 (first quantity break) of the sample and compare with snapshot + 0.25 in a script. | 0 mismatches among valid items reported as written. |
| 3 | Compare the failure cases against what each variant reports. | The 5 failure cases are reported failed, or the gap is written in Evidence. |
| 4 | After the restore, query levels 1 and 6 and compare with the snapshot. | 0 differences. |
| 5 | Run `suitecloud project:validate`. | No errors, including the `spike/` subfolder (unverified whether `deploy.xml` `*` includes subfolders). |
| 6 | Run `git hook run pre-commit`. | 0 failed. |

## Dependencies
- [P001-S01](P001-S01-sdf-discovery.md), closed: item field IDs, and the fact that workflows run on items in the account.
- Inputs given by the user on 2026-12-11: no maximum run time; sandbox only until P001 is concluded, production afterwards; the saved CSV import is authored once in the UI after the field mapping is defined, imported into the project and deployed as XML.

## Rollback
The writes are reversible only because the snapshot exists: the restore step rewrites levels 1 and 6 from it. If the restore cannot finish, stop and report which items differ; do not retry outside this slice's approvals. Production is never touched. Reverting the slice commit removes the repository files; the spike scripts left in the sandbox are removed only with separate approval.

## Evidence
None.
