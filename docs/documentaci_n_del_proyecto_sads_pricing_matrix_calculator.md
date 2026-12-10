# SADS_Pricing_Matrix_Calculator — Documentación Técnica y Funcional

## 1. Visión General del Proyecto
**`SADS_Pricing_Matrix_Calculator`** es una solución de personalización para **Oracle NetSuite** diseñada para centralizar, estandarizar y automatizar el cálculo de precios de los artículos (`Item`) y el llenado automático de su sublista de niveles de precio (`price`).

El sistema opera bajo un modelo matricial basado en dos entidades maestras: **Familia de Precio** (que determina el precio base) y **Familia de Margen** (que determina el margen de utilidad aplicable).

---

## 2. Modelo de Datos y Parámetros Principales

### 2.1 Entidades Maestras (Custom Records / Listas)
> **Nota técnica:** Dado que las listas personalizadas nativas de NetSuite (*Custom Lists*) no soportan campos adicionales como *Precio base* o *Margen de Utilidad*, tanto **Familia de Precio** como **Familia de Margen** deben implementarse como **Custom Records** para permitir atributos configurables y consultas eficientes vía SuiteScript / SuiteQL.

1. **Familia de Precio (`customrecord_sads_price_family`)**
   * `name`: Nombre / Código de la familia de precio.
   * `isinactive`: Control de estado activo/inactivo.
   * `custrecord_sads_pf_base_price`: **Precio base** (Currency / Decimal). Valor de referencia sobre el cual se calculan los niveles de precio.

2. **Familia de Margen (`customrecord_sads_margin_family`)**
   * `name`: Nombre / Código de la familia de margen.
   * `isinactive`: Control de estado activo/inactivo.
   * `custrecord_sads_mf_margin_pct`: **Margen de Utilidad** (Percent / Decimal). Porcentaje de margen asociado a la familia.

---

### 2.2 Campos en el Registro de Artículo (`Item`)
En la ficha del artículo se alojan los cuatro parámetros clave del motor de precios:

| Etiqueta | ID Sugerido | Tipo de Dato | Comportamiento / Origen (*Sourcing*) |
| :--- | :--- | :--- | :--- |
| **Familia de Margen** | `custitem_sads_margin_family` | List/Record (`customrecord_sads_margin_family`) | Selección manual o importación masiva. |
| **Familia de Precio** | `custitem_sads_price_family` | List/Record (`customrecord_sads_price_family`) | Selección manual o importación masiva. |
| **Precio Base** | `custitem_sads_base_price` | Currency | **Sourcing:** Obtiene el valor desde `custrecord_sads_pf_base_price` del elemento seleccionado en *Familia de Precio*. |
| **Margen de Utilidad** | `custitem_sads_profit_margin` | Percent | **Sourcing:** Obtiene el valor desde `custrecord_sads_mf_margin_pct` del elemento seleccionado en *Familia de Margen*. |

---

## 3. Arquitectura y Componentes SuiteScript 2.1

Para respetar los límites de gobernanza (*Governance Limits*) y tiempos de espera (*Timeouts*) de Oracle NetSuite, la solución se divide en **4 componentes**:

1. **Suitelet (`sads_pmc_sl.js`) — Interfaz de Gestión Masiva**
   * Punto de entrada administrativo para actualizar valores maestros de *Familia de Precio* o *Familia de Margen* en lote.
2. **Map/Reduce Script (`sads_pmc_mr.js`) — Motor de Propagación Masiva**
   * Procesa de forma asíncrona todos los artículos activos vinculados a las familias modificadas, recalculando y actualizando su sublista `price`.
3. **Client Script (`sads_pmc_cs.js`) — Experiencia Interactiva en Ficha de Artículo**
   * Escucha cambios en tiempo real (`fieldChanged`) cuando un usuario edita un artículo individualmente, actualizando los valores en pantalla antes de guardar.
4. **User Event Script (`sads_pmc_ue.js`) — Garantía de Integridad en Servidor**
   * Se ejecuta en `beforeSubmit` sobre el registro del artículo para asegurar que los niveles de precio queden correctamente calculados incluso si el registro se crea/edita vía CSV Import, RESTlet o SOAP.

---

## 4. Flujo de Trabajo Detallado

### Flujo A: Actualización Masiva desde el Suitelet

```text
[Usuario abre Suitelet]
        │
        ▼
[Paso 1: Selector de Modo] ──► Elige: "Familia de Precio" o "Familia de Margen"
        │
        ▼ (Ej. Selecciona "Familia de Precio")
[Paso 2: Carga de Registros Activos]
   • Consulta customrecord_sads_price_family con filtro isinactive = false
   • Despliega sublista editable con Nombre y Precio Base actual
        │
        ▼
[Paso 3: Edición y Envío (POST)]
   • Usuario modifica uno o varios valores de Precio Base
   • Suitelet valida datos (> 0, formato numérico) y guarda cambios en los Custom Records
        │
        ▼
[Paso 4: Disparo Asíncrono (Map/Reduce)]
   • Suitelet crea tarea con task.create({ taskType: task.TaskType.MAP_REDUCE })
   • Pasa como parámetro el arreglo de IDs de familias modificadas
   • Muestra mensaje de confirmación con el Task ID / estado del proceso
        │
        ▼
[Paso 5: Ejecución del Map/Reduce]
   ├── getInputData: Busca artículos activos cuya Familia de Precio esté en la lista modificada.
   ├── map: Por cada artículo:
   │        1. Lee Precio Base (Familia de Precio) y Margen de Utilidad (Familia de Margen).
   │        2. Calcula los precios correspondientes por cada nivel de precio configurado.
   │        3. Actualiza la sublista 'price' del artículo y guarda el registro.
   └── summarize: Consolida estadísticas (éxitos, errores, unidades consumidas) en el Execution Log.
```

---

### Flujo B: Edición Individual en el Registro del Artículo

```text
[Usuario edita un Artículo]
        │
        ▼
[Cambia "Familia de Precio" o "Familia de Margen"]
        │
        ├──► [Client Script - fieldChanged]
        │       • Consulta el Precio Base / Margen de la familia seleccionada.
        │       • Actualiza los campos custitem_sads_base_price / custitem_sads_profit_margin.
        │       • Ejecuta la fórmula de cálculo y rellena las líneas de la sublista 'price' en UI.
        │
        └──► [User Event - beforeSubmit (Al Guardar)]
                • Valida si hubo cambios en las familias o parámetros base.
                • Recalcula y asegura los valores en la sublista 'price' en servidor.
```

---

## 5. Estructura de Proyecto SDF (SuiteCloud Development Framework)

```text
SADS_Pricing_Matrix_Calculator/
├── src/
│   ├── FileCabinet/
│   │   └── SuiteScripts/
│   │       └── SADS_Pricing_Matrix_Calculator/
│   │           ├── sads_pmc_sl.js          # Suitelet de gestión de familias
│   │           ├── sads_pmc_mr.js          # Map/Reduce de actualización masiva de ítems
│   │           ├── sads_pmc_cs.js          # Client Script en registro de Artículo
│   │           ├── sads_pmc_ue.js          # User Event Script en registro de Artículo
│   │           └── lib/
│   │               └── sads_pmc_calc.js    # Módulo compartido con fórmulas de cálculo
│   ├── Objects/
│   │   ├── customrecord_sads_price_family.xml
│   │   ├── customrecord_sads_margin_family.xml
│   │   ├── custitem_sads_price_family.xml
│   │   ├── custitem_sads_margin_family.xml
│   │   ├── custitem_sads_base_price.xml
│   │   ├── custitem_sads_profit_margin.xml
│   │   ├── customscript_sads_pmc_sl.xml
│   │   ├── customscript_sads_pmc_mr.xml
│   │   ├── customscript_sads_pmc_cs.xml
│   │   └── customscript_sads_pmc_ue.xml
│   ├── manifest.xml
│   └── deploy.xml
└── README.md
```

---

## 6. Consideraciones Técnicas y Restricciones de NetSuite

1. **Manipulación de la sublista `price`:**
   * En NetSuite, la sublista de precios se estructura por niveles de precio (`pricelevel`) y columnas de cantidad (`price_1_`, `price_2_`, etc., dependiendo de si están habilitados *Quantity Pricing* y *Multiple Currencies*).
   * Es indispensable definir la regla exacta de negocio para cada nivel de precio (ej. Nivel 1 = Precio Base; Nivel 2 = Precio Base + Margen; Nivel 3 = Descuento sobre Nivel 2, etc.) dentro del módulo compartido `sads_pmc_calc.js`.
2. **Gobernanza y Concurrencia:**
   * `record.load` + `record.save` en un artículo consume **15 unidades de gobernanza** (10 por carga + 5 por guardado). El uso de **Map/Reduce** permite procesar miles de artículos sin riesgo de `SSS_USAGE_LIMIT_EXCEEDED`.
   * Si un usuario ejecuta el Suitelet mientras ya existe una instancia del Map/Reduce en ejecución, se debe contemplar el manejo de múltiples *Deployments* del Map/Reduce o una cola de pendientes.
3. **Artículos con Parámetros Incompletos:**
   * Si un artículo tiene asignada una *Familia de Precio* pero aún no tiene una *Familia de Margen* (o viceversa), el motor debe definir un comportamiento seguro (por ejemplo: omitir el cálculo y registrar advertencia en log, o usar margen `0%` por defecto).