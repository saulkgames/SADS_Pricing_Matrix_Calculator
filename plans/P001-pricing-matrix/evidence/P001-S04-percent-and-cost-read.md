# P001-S04: Percent and cost SuiteQL read

Run by the user in the sandbox and pasted on 2026-12-23. Read-only.

```sql
SELECT id, custitem_drt_ci_flete, custitem_drt_ci_maniobras,
       custitem_drt_ci_cargo_seguro, cost, costestimate
FROM item
WHERE itemtype = 'InvtPart'
  AND (NVL(custitem_drt_ci_flete, 0) <> 0
    OR NVL(custitem_drt_ci_maniobras, 0) <> 0
    OR NVL(custitem_drt_ci_cargo_seguro, 0) <> 0)
  AND ROWNUM <= 5
```

| Item ID | Freight % | Handling % | Insurance % | Cost | Cost Estimate |
| --- | ---: | ---: | ---: | ---: | ---: |
| 26 | 0 | 0 | 0.01 | 0 | 0 |
| 28 | 0 | 0 | 0.01 | 0 | 0 |
| 30 | 0 | 0 | 0.01 | 2600 | 2600 |
| 31 | 0 | 0 | 0.01 | 0 | 0 |
| 33 | 0 | 0 | 0.01 | 0 | 0 |

## Second sample: non-zero freight (2026-12-27)

Query:

```sql
SELECT id, itemid, custitem_drt_ci_flete, custitem_drt_ci_maniobras
FROM item
WHERE itemtype = 'InvtPart'
  AND (NVL(custitem_drt_ci_flete, 0) <> 0 OR NVL(custitem_drt_ci_maniobras, 0) <> 0)
  AND ROWNUM <= 5
```

| Item ID | Item | Freight % | Handling % |
| --- | --- | ---: | ---: |
| 1069 | Lamina Acrilica Traslucida Kr-18 18' | 0.03 | 0 |
| 1068 | Lamina Acrilica R-101 1.07 X 6.80m | 0.03 | 0 |
| 1071 | Lamina Acrilica Traslucida R-101 08' | 0.03 | 0 |
| 1073 | Lamina Acrilica Traslucida R-101 22' | 0.03 | 0 |
| 1075 | Lamina Acrilica Traslucida R-101 26' | 0.03 | 0 |

## Findings and limits
- The non-zero insurance value `0.01` is consistent with a 1% decimal ratio, as expected by `SADS_CM_price_engine.parsePercent`.
- Freight non-zero is confirmed as a decimal ratio: `0.03` is 3%. The field XML `custitem_drt_ci_flete.xml` declares `fieldtype` PERCENT and the formula `custitem10` multiplies `quote * exchangeRate * custitem_drt_ci_flete` directly; `parsePercent(0.03)` returns `0.03`. The Suitelet guard now blocks only non-zero `custitem_drt_ci_maniobras`.
- Handling was zero in all five rows. The deployed guard later reported item 12561 (Margin Family 85) with `custitem_drt_ci_maniobras = 0.02`; the field formula multiplies it directly, so it is 2%. P001-F16 closed on 2026-12-28 and the guard was removed for both fields.
- Cost and Cost Estimate are readable as numeric fields. The 2026-12-27 pilot confirmed the saved import writes Cost Estimate (`costestimate`) and that NetSuite stores it in the item base unit; Purchase Price (`cost`) is derived natively and is not written (DEC-28).
- The local `custimport_sads_prices_update.xml` maps `COSTESTIMATE` only; `COST` was removed under DEC-28.
