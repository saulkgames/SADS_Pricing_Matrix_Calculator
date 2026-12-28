# P001-S04: Items per Margin Family (gap 8)

Run by the user in the sandbox and pasted on 2026-12-23. Read-only.

```sql
SELECT custitem_pfp_fammargenes_ AS margin_family_id,
       BUILTIN.DF(custitem_pfp_fammargenes_) AS margin_family,
       COUNT(*) AS all_items,
       SUM(CASE WHEN isinactive = 'F' THEN 1 ELSE 0 END) AS active_items,
       SUM(CASE WHEN isinactive = 'T' THEN 1 ELSE 0 END) AS inactive_items
FROM item
WHERE itemtype = 'InvtPart'
  AND custitem_pfp_famprecios_ IS NOT NULL
  AND custitem_pfp_fammargenes_ IS NOT NULL
  AND custitem_moneda_cotizacion IS NOT NULL
GROUP BY custitem_pfp_fammargenes_, BUILTIN.DF(custitem_pfp_fammargenes_)
ORDER BY all_items DESC
```

## Largest families

| ID | Margin Family | All | Active | Inactive |
| --- | --- | --- | --- | --- |
| 49 | Cold Rolled | 499 | 455 | 44 |
| 52 | Placa Completa | 488 | 483 | 5 |
| 61 | PTR | 277 | 141 | 136 |
| 67 | Material Plataforma | 236 | 131 | 105 |
| 60 | Soleras | 215 | 113 | 102 |

## Observations
- The result has 48 Margin Families. Only the five largest are copied here.
- The largest batch for one queue record is 455 active items (family 49) or 483 (family 52). Inactive items are skipped (DEC-25).
- Families 52 and 64 are both named "Placa Completa": a screen must show the ID next to the name.
- Some names come back with HTML entities (`&lt;`, `&gt;`), in families 37 and 38.
