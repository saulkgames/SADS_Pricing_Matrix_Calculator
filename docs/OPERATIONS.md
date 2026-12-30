# Operations

Deployment checklist of the price update project. Decisions, findings and test results stay in their owner files; this file only points to them.

## Environments
| Environment | Account | Legacy price writers |
| --- | --- | --- |
| Sandbox | 5490848_SB1 | Deactivated by hand in the UI (user). They come back if the sandbox is refreshed from production. |
| Production | PENDING: account and auth ID | PENDING: state of each writer. Assume active until it is checked. |

Legacy price writers to deactivate (DEC-17, DEC-18, DEC-27):
| Element | What it does | Finding |
| --- | --- | --- |
| `customworkflow48`, `customworkflow49` | Overwrite the stored prices every 30 minutes | P001-F08 |
| `customscript_drt_item_ue` | Derives price levels 1 and 6 with the old factor 1.05; the current factor is 1.08 | P001-F09 |
| `customworkflow_alm_precios_a_centesimas` | Rounds legacy price fields after each item save | P001-F13 |
| `customscript_drt_ci_update_family_precio` | Locked script; inferred consumer of the "Actualizar Articulo" checkbox | P001-F01 |
| `customscript_drt_ci_coto_articulo_ue` | Item user event listed in DEC-18 | P001-R01 |
| Saved searches `customsearch2607`, `customsearch2608` | Feed workflows 48 and 49 | P001-R01 |
| CSV import of price levels | Manual load of price levels | P001-R01 |

## Deployment

### Before
- [ ] The user approved this deploy (A-04).
- [ ] `npm test` and `suitecloud project:validate` pass.
- [ ] The auth ID is the one of the target account.
- [ ] The queue has no record in Queued, Running or Waiting.
- [ ] `src/deploy.xml` includes only project files and `Objects/SADS`. `Objects/Reference` is never deployed: its XML has the legacy workflows and script active.

Production only:
- [ ] Script IDs and definitions were compared between sandbox and production (P001-R11).
- [ ] The slices that replace the legacy writers are finished: P001-S08 for exchange rate changes and P001-S10 for manual item edits. Without them, those changes stop reaching the stored prices once the writers are off.
- [ ] Current state of each legacy writer (active, deployed, status) is written down for the rollback.
- [ ] Stored prices and price levels 1 and 6 are exported as a baseline.
- [ ] Every legacy writer of the table is deactivated, in the window agreed with the user, before the first price change from the Suitelet.
- [ ] File and folder IDs are set for the target account.

### Deploy
- [ ] `suitecloud project:deploy` ends with 0 errors. Compare the warnings with the previous deploy.

## Rollback
1. Stop new changes: undeploy the Suitelet. Let the open queue records finish.
2. Deploy the previous commit of the project.
3. Production: restore the stored prices and levels from the baseline, then reactivate the legacy writers in the state that was written down.

PENDING: the production rollback is not tested. P001-S09 defines it in detail.

## Post-deployment checks
- [ ] The files in the File Cabinet have the date of the deploy.
- [ ] The Suitelet deployment runs as Administrator and its audience has only Administrator and the five approved roles (DEC-29).
- [ ] The Suitelet opens with an authorized role that is not Administrator, and a role outside the audience is rejected.
- [ ] Production: the user added the menu link of the Suitelet in the UI (P001-F21). Copy it to the deployment XML before the next deploy; it is not verified whether a deploy without it removes the link.
- [ ] The limit parameters have their approved values (DEC-15). "SADS Min Days Between Price Changes" is 7, also after a test that set it to 0.
- [ ] The legacy writers are still inactive.
- [ ] Pilot with one small family: the record reaches Succeeded, level 1 equals `custitem11` and level 6 equals `custitem_alm_preciofinal_cargos` x 1.08.
- [ ] At least one hour later the prices of the pilot are unchanged, and the system notes show no writer other than the CSV import.
- [ ] Every test family has its original value.
