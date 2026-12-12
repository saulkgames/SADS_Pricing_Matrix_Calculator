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
En [Q3-P001-S02](../Q03-P001-S02-Items-by-PriceFamily.json). Mas de 600 lineas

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
En [Q4-P001-S02](../Q04-P001-S02-100items-Sample.json). Mas de 1000 lineas
