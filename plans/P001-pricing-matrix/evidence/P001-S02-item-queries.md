# Item-Querys-S02.md

## Descripcion:
Este archivo se guardaran los resultados de las querys necesarias para continuar con el desarrollo del [P001-S02](../P001-S02-mr-vs-csv-spike.md), con el objetivo de dejar persistidos los resultados de las pruebas mas a detalle, este no es un formato ni forma parte de la plantilla de documentacion, se crea para ppersistir contexto.

Se uso el siguiente codigo para obtener los resultados:
```javascript
require(['N/query'], (query) => {
  const custquery = `[query]`;
  console.table(query.runSuiteQL({ query: custquery }).asMappedResults());
});
```
### Q1 - Itemprice Columns:
`SELECT * FROM itemprice WHERE ROWNUM <= 5`

### ### Results:
``` JSON 
[
  {
        "pricelevel": 1,
        "isinactive": "F",
        "item": 37031,
        "datelastmodified": "23/11/2019",
        "priceqty": 1,
        "price": 14995.35,
        "itempriceextid": null,
        "currencypage": 1,
        "pricelevelname": "Precio base",
        "discountdisplay": null,
        "isonline": "No"
    },
    {
        "pricelevel": 6,
        "isinactive": "F",
        "item": 37031,
        "datelastmodified": "22/05/2024",
        "priceqty": 1,
        "price": 11808.8355,
        "itempriceextid": null,
        "currencypage": 1,
        "pricelevelname": "SUBSIDIARIAS",
        "discountdisplay": null,
        "isonline": "No"
    },
    {
        "pricelevel": 1,
        "isinactive": "F",
        "item": 37037,
        "datelastmodified": "23/11/2019",
        "priceqty": 1,
        "price": 2469.72,
        "itempriceextid": null,
        "currencypage": 1,
        "pricelevelname": "Precio base",
        "discountdisplay": null,
        "isonline": "No"
    },
    {
        "pricelevel": 1,
        "isinactive": "F",
        "item": 10656,
        "datelastmodified": "23/11/2019",
        "priceqty": 1,
        "price": 553916.81,
        "itempriceextid": null,
        "currencypage": 1,
        "pricelevelname": "Precio base",
        "discountdisplay": null,
        "isonline": "No"
    },
    {
        "pricelevel": 6,
        "isinactive": "F",
        "item": 37037,
        "datelastmodified": "22/05/2024",
        "priceqty": 1,
        "price": 1944.9045,
        "itempriceextid": null,
        "currencypage": 1,
        "pricelevelname": "SUBSIDIARIAS",
        "discountdisplay": null,
        "isonline": "No"
    }
]
```

## Q2 - Eligible Items:
```SQL
SELECT COUNT(*) AS elegibles
FROM item
WHERE itemtype = 'InvtPart'
  AND isinactive = 'F'
  AND custitem_pfp_famprecios_ IS NOT NULL
  AND custitem_pfp_fammargenes_ IS NOT NULL
  AND custitem_moneda_cotizacion IS NOT NULL
``` 
### Results:
``` JSON
[
    {
        "elegibles": 2938
    }
]
```

## Q3 - Items by Price Family
```SQL
SELECT custitem_pfp_famprecios_ AS id_familia,
       BUILTIN.DF(custitem_pfp_famprecios_) AS familia,
       COUNT(*) AS articulos
FROM item
WHERE itemtype = 'InvtPart'
  AND isinactive = 'F'
  AND custitem_pfp_famprecios_ IS NOT NULL
  AND custitem_pfp_fammargenes_ IS NOT NULL
  AND custitem_moneda_cotizacion IS NOT NULL
GROUP BY custitem_pfp_famprecios_, BUILTIN.DF(custitem_pfp_famprecios_)
ORDER BY articulos DESC 
```
### Results:
En [Q3-P001-S02](Q03-P001-S02-Items-by-PriceFamily.json). Mas de 600 lineas

## Q4 - Show 100 items whit original values:
```SQL
SELECT * FROM (
      SELECT i.id,
             i.itemid,
             BUILTIN.DF(i.custitem_pfp_famprecios_) AS familia_precio,
             i.custitem_pfp_fammargenes_ AS id_familia_margen,
             i.custitem_moneda_cotizacion AS id_moneda,
             i.custitem11 AS precio_final_almacenado,
             i.custitem_alm_preciofinal_cargos AS precio_sin_margen_almacenado,
             p1.price AS nivel_1,
             p6.price AS nivel_6
      FROM item i
      LEFT JOIN itemprice p1 ON p1.item = i.id AND p1.pricelevel = 1
                            AND p1.currencypage = 1 AND p1.priceqty = 1
      LEFT JOIN itemprice p6 ON p6.item = i.id AND p6.pricelevel = 6
                            AND p6.currencypage = 1 AND p6.priceqty = 1
      WHERE i.itemtype = 'InvtPart'
        AND i.isinactive = 'F'
        AND i.custitem_pfp_famprecios_ IN (24, 68, 85)
        AND i.custitem_pfp_fammargenes_ IS NOT NULL
        AND i.custitem_moneda_cotizacion IS NOT NULL
      ORDER BY i.custitem_pfp_famprecios_, i.id
    )
    WHERE ROWNUM <= 100
```
### ### Results:
En [Q4-P001-S02](Q04-P001-S02-100items-Sample.json). Mas de 1000 lineas

## Q5 - Read-back of the 100 sample items after a write run
Read-only. Run in the sandbox after each write run and save the result as `Q05-P001-S02-readback-<run>.json` in this folder. The item IDs are the 100 IDs of Q4.
```SQL
  SELECT i.id,
        i.custitemalm_articulo_preciocotizacion AS precio_cotizacion,
        i.custitem_drt_ci_margen_para_venta AS margen,
        i.custitem11 AS precio_final_almacenado,
        i.custitem_alm_preciofinal_cargos AS precio_sin_margen_almacenado,
        p1.price AS nivel_1,
        p6.price AS nivel_6,
        i.lastmodifieddate
  FROM item i
  LEFT JOIN itemprice p1 ON p1.item = i.id AND p1.pricelevel = 1
                        AND p1.currencypage = 1 AND p1.priceqty = 1
  LEFT JOIN itemprice p6 ON p6.item = i.id AND p6.pricelevel = 6
                        AND p6.currencypage = 1 AND p6.priceqty = 1
  WHERE i.id IN (1486,1512,1541,1545,1546,1549,1554,1555,1556,8904,10447,10547,10548,10549,10556,10558,10559,10560,10561,10562,10563,10564,10565,10566,10567,10571,10572,10573,10574,10575,10576,10577,10578,10690,11203,11205,11206,11217,11218,11224,11228,11229,11230,11232,11233,11234,11236,11238,11239,11240,11241,11242,11243,11245,11246,11247,11248,11249,11250,11251,11253,11254,11255,11256,11257,11258,11259,11261,11262,11263,11264,11265,11508,11606,11607,11608,12389,12393,12469,12568,12678,12679,12680,12687,12696,12776,12816,12818,12826,12829,12896,12913,12918,12922,12940,12965,12967,13833,14267,39405)
  ORDER BY i.id
```
### Results:
Run after the variant B write run of 2026-12-16: [Q05-P001-S02-readback-1.json](Q05-P001-S02-readback-1.json), 100 rows. Compared by script with the snapshot (Q4) and the dry-run CSV, which holds the quote and margin values before the write; result in P001-S02-T03 of TESTS.md.

## Q6 - Fields changed on the sample items by the write run
Read-only. Lists the fields that the system notes record as changed on the 100 sample items on 2026-12-16, so the side-effect fields of the variant B run are known. The import has `logsystemnotescustfields` on, so custom fields should appear. Column names of `systemnote` and the item record type ID (-10) are not verified in this account: if it returns no rows, remove the `recordtypeid` filter and look at the `recordtypeid` values that come back.
```SQL
SELECT field,
       COUNT(*) AS cambios,
       COUNT(DISTINCT recordid) AS items
FROM systemnote
WHERE recordtypeid = -10
  AND recordid IN (1486,1512,1541,1545,1546,1549,1554,1555,1556,8904,10447,10547,10548,10549,10556,10558,10559,10560,10561,10562,10563,10564,10565,10566,10567,10571,10572,10573,10574,10575,10576,10577,10578,10690,11203,11205,11206,11217,11218,11224,11228,11229,11230,11232,11233,11234,11236,11238,11239,11240,11241,11242,11243,11245,11246,11247,11248,11249,11250,11251,11253,11254,11255,11256,11257,11258,11259,11261,11262,11263,11264,11265,11508,11606,11607,11608,12389,12393,12469,12568,12678,12679,12680,12687,12696,12776,12816,12818,12826,12829,12896,12913,12918,12922,12940,12965,12967,13833,14267,39405)
  AND date >= TO_DATE('16/12/2026', 'DD/MM/YYYY')
GROUP BY field
ORDER BY cambios DESC
```
### Results:
``` JSON
[
    {
        "field": "CUSTITEM11",
        "cambios": 95,
        "items": 95
    },
    {
        "field": "INVTITEM.PRICELIST",
        "cambios": 95,
        "items": 95
    },
    {
        "field": "CUSTITEM_ALM_PRECIOFINAL_CARGOS",
        "cambios": 95,
        "items": 95
    },
    {
        "field": "INVTITEM.RUNITPRICE",
        "cambios": 95,
        "items": 95
    }
]
```
