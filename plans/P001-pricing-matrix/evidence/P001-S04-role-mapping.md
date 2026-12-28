# P001-S04: Sandbox role mapping and access controls

The user ran this read-only SuiteQL query in the sandbox and pasted the result on 2026-12-23:

```sql
SELECT id, name, scriptid, coreadminpermission
FROM role
WHERE id IN (1079, 1028, 1031, 1018, 1015)
ORDER BY id
```

| Internal ID | Name | SDF script ID | Core Admin Permission |
| ---: | --- | --- | --- |
| 1015 | Almetal - PFP Gerente de Sucursal | `customrole1030` | F |
| 1018 | Almetal - PFP Compras | `customrole1012` | T |
| 1028 | Almetal - ACG Gerente de Sucursal | `customrole1028` | T |
| 1031 | Almetal - ACG Compras | `customrole1014` | T |
| 1079 | Coordinador | `customrolealm_cordinador` | T |

## Applied sandbox controls

Deployed to account `5490848_SB1` on 2026-12-23:

- The saved CSV import has `ispublic=F`, `allroles=F`, and an empty roles audience. The processor calls it programmatically.
- The queue custom record uses a permission list, disallows UI access, and grants the five roles `FULL` permission for Suitelet and Scheduled-script access.
- `SADS_UE_price_queue_guard` permits queue creation only in `SUITELET` execution context, updates only in `SCHEDULED`, and denies deletion.
- The processor accepts only the three configured origins: Suitelet, Exchange rate, and Retry.
- The Map/Reduce spike, CSV spike Scheduled script, and gate probes are inactive/undeployed.

Validation proves that the project objects deploy. It does not prove effective account UI permissions for each role. The controlled role-based access check and processor pilot remain pending.
