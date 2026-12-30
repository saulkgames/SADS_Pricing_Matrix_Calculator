/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S04: NetSuite access of the price processor (queue record, items, files, saved import).
 */
define(['N/query', 'N/record', 'N/file', 'N/task', 'N/currency', 'N/runtime'], (query, record, file, task, currency, runtime) => {
    const QUEUE = 'customrecord_sads_price_update';
    const FIELD = 'custrecord_sads_pu_';
    const IMPORT_ID = 'custimport_sads_prices_update';
    // A file that exists only to resolve the CSV folder by path, so no folder ID is stored.
    const FOLDER_MARKER = 'SuiteScripts/SADS_Pricing_Matrix_Calculator/csv/sads_csv_folder.txt';
    const PAGE_SIZE = 1000;
    const HISTORY_ROWS = 5000;
    const ID_PATTERN = /^[1-9]\d*$/;
    const FAMILY_COLUMN = {
        price: 'custitem_pfp_famprecios_',
        margin: 'custitem_pfp_fammargenes_'
    };

    const run = (statement, params) => {
        const pages = query.runSuiteQLPaged({ query: statement, params: params || [], pageSize: PAGE_SIZE });
        return pages.pageRanges.reduce(
            (rows, range) => rows.concat(pages.fetch({ index: range.index }).data.asMappedResults()),
            []
        );
    };

    const idList = (ids) => {
        const list = (ids || []).map(String);
        if (list.length === 0 || !list.every((id) => ID_PATTERN.test(id))) {
            throw new Error('Item IDs must be positive integers');
        }
        return list.join(',');
    };

    const listIds = (list) =>
        run(`SELECT id, scriptid FROM ${list}`).reduce(
            (map, row) => ({ ...map, [String(row.scriptid).toLowerCase().replace('val_sads_pu_', '')]: row.id }),
            {}
        );

    const statusIds = () => listIds('customlist_sads_pu_status');

    /**
     * Creates a queue record.
     *
     * @param {{family: {type: string, id: number}, items: number[], requestedBy: number, origin?: string, original?: number}} request
     *     Valid request. `origin` is a key of the origin list (default `suitelet`); `original` is the retried record.
     * @returns {number} Queue record ID.
     */
    const createEntry = (request) => {
        const status = statusIds().queued;
        const origin = listIds('customlist_sads_pu_origin')[request.origin || 'suitelet'];
        if (!status || !origin) {
            throw new Error('Queue status or origin list values were not found');
        }
        const entry = record.create({ type: QUEUE });
        const values = {
            status,
            origin,
            family: JSON.stringify(request.family),
            items: request.items.length > 0 ? JSON.stringify(request.items) : '',
            requested_by: request.requestedBy
        };
        if (request.original) {
            values.original = request.original;
        }
        Object.keys(values).forEach((key) => entry.setValue({ fieldId: `${FIELD}${key}`, value: values[key] }));
        return entry.save();
    };

    // What the Suitelet shows of a queue record.
    const ENTRY_SELECT = `SELECT id, ${FIELD}status AS statusid, BUILTIN.DF(${FIELD}status) AS statusname, BUILTIN.DF(${FIELD}origin) AS originname, ${FIELD}original AS original, ${FIELD}items AS items, ${FIELD}family AS family, ${FIELD}processed AS processed, ${FIELD}updated AS updated, ${FIELD}skipped AS skipped, ${FIELD}failed AS failed, ${FIELD}detail AS detail FROM ${QUEUE}`;

    // The paged run does not keep the order of the subquery, so the newest 20 are sorted here.
    const latestEntries = () =>
        [...run(`SELECT * FROM (${ENTRY_SELECT} ORDER BY id DESC) WHERE ROWNUM <= 20`)].sort(
            (a, b) => Number(b.id) - Number(a.id)
        );

    /**
     * One queue record, with the same columns as `latestEntries`.
     *
     * @param {number} id Queue record ID.
     * @returns {Object|null} Record values or null.
     */
    const readEntry = (id) => {
        const rows = run(`${ENTRY_SELECT} WHERE id = ?`, [id]);
        return rows.length > 0 ? rows[0] : null;
    };

    /**
     * Retry of a queue record.
     *
     * @param {number} id Queue record ID.
     * @returns {number|null} ID of the record that retries it, or null.
     */
    const findRetry = (id) => {
        const rows = run(`SELECT id FROM ${QUEUE} WHERE ${FIELD}original = ? ORDER BY id DESC`, [id]);
        return rows.length > 0 ? rows[0].id : null;
    };

    /**
     * Status and family of the newest queue records, to find open records and the last family changes.
     *
     * @returns {Array<{id: number, statusid: number, family: string}>} Newest first.
     */
    const familyEntries = () =>
        run(
            `SELECT * FROM (SELECT id, ${FIELD}status AS statusid, ${FIELD}family AS family FROM ${QUEUE} ORDER BY id DESC) WHERE ROWNUM <= ${HISTORY_ROWS}`
        );

    /**
     * Oldest queue record in one of the given states.
     *
     * @param {Object} ids Status internal IDs by name.
     * @param {string} status Status name.
     * @returns {Object|null} Record values or null.
     */
    const findEntry = (ids, status) => {
        const rows = run(
            `SELECT id, ${FIELD}family AS family, ${FIELD}items AS items, BUILTIN.DF(${FIELD}origin) AS originname, ${FIELD}task_id AS taskid, ${FIELD}csv_file AS csvfile, ${FIELD}detail AS detail FROM ${QUEUE} WHERE ${FIELD}status = ? AND isinactive = 'F' ORDER BY id`,
            [ids[status]]
        );
        return rows.length > 0 ? rows[0] : null;
    };

    const updateEntry = (id, values) => {
        const fields = Object.keys(values).reduce((map, key) => ({ ...map, [`${FIELD}${key}`]: values[key] }), {});
        record.submitFields({ type: QUEUE, id, values: fields });
    };

    /**
     * Item rows of a family, or of an explicit item list (retry), with the quote and margin of their families.
     *
     * @param {{type?: string, id?: number}} family Affected family.
     * @param {Array<number|string>} [items] Explicit item IDs.
     * @returns {Object[]} Item rows.
     */
    const fetchItems = (family, items) => {
        let filter;
        const params = [];
        if (items && items.length > 0) {
            filter = `i.id IN (${idList(items)})`;
        } else {
            const column = family && FAMILY_COLUMN[family.type];
            if (!column || !ID_PATTERN.test(String(family.id))) {
                throw new Error('Affected family needs a type (price or margin) and an ID');
            }
            filter = `i.${column} = ?`;
            params.push(Number(family.id));
        }
        return run(
            `SELECT i.id, i.isinactive, i.custitem_pfp_famprecios_, i.custitem_pfp_fammargenes_, i.custitem_moneda_cotizacion, i.custitem_alm_articulo_conversionunidad, i.custitem_drt_ci_precio_teorico, i.custitem_cargofijo_flete, i.custitem_drt_ci_flete, i.custitem_alm_cargofijo_maniobra, i.custitem_drt_ci_maniobras, i.custitem_drt_ci_cargo_seguro, i.custitem26, i.custitem11, p.custrecord_drt_ci_f_precio AS quote, m.custrecord_drt_ci_m_margen AS margin FROM item i LEFT JOIN customrecord_pfp_famprecios p ON p.id = i.custitem_pfp_famprecios_ LEFT JOIN customrecord_pfp_fammargenes_ m ON m.id = i.custitem_pfp_fammargenes_ WHERE i.itemtype = 'InvtPart' AND ${filter} ORDER BY i.id`,
            params
        );
    };

    const readBack = (ids) =>
        run(
            `SELECT i.id, i.custitemalm_articulo_preciocotizacion AS quote, i.custitem_drt_ci_margen_para_venta AS margin, i.custitem_alm_preciofinal_cargos AS cargos, i.custitem11 AS finalprice, i.costestimate, su.conversionrate AS saleconversion, p1.price AS level1, p6.price AS level6 FROM item i LEFT JOIN unitstypeuom su ON su.internalid = i.saleunit LEFT JOIN itemprice p1 ON p1.item = i.id AND p1.pricelevel = 1 AND p1.currencypage = 1 AND p1.priceqty = 1 LEFT JOIN itemprice p6 ON p6.item = i.id AND p6.pricelevel = 6 AND p6.currencypage = 1 AND p6.priceqty = 1 WHERE i.id IN (${idList(ids)})`
        ).map((row) => ({
            ...row,
            finalPrice: row.finalprice,
            costEstimate: row.costestimate,
            saleConversion: row.saleconversion
        }));

    const usdRate = () => currency.exchangeRate({ source: 'USD', target: 'MXN' });

    const saveCsv = (name, contents) =>
        file
            .create({
                name,
                fileType: file.Type.CSV,
                contents,
                folder: file.load({ id: FOLDER_MARKER }).folder
            })
            .save();

    const loadFile = (id) => file.load({ id }).getContents();

    const submitImport = (csvFileId, name) => {
        const importTask = task.create({ taskType: task.TaskType.CSV_IMPORT });
        importTask.mappingId = IMPORT_ID;
        importTask.importFile = file.load({ id: csvFileId });
        importTask.name = name;
        return importTask.submit();
    };

    const importStatus = (taskId) => task.checkStatus({ taskId }).status;

    const reschedule = () => {
        const script = runtime.getCurrentScript();
        task.create({
            taskType: task.TaskType.SCHEDULED_SCRIPT,
            scriptId: script.id,
            deploymentId: script.deploymentId
        }).submit();
    };

    const startProcessor = () =>
        task.create({
            taskType: task.TaskType.SCHEDULED_SCRIPT,
            scriptId: 'customscript_sads_ss_price_processor',
            deploymentId: 'customdeploy_sads_ss_price_processor'
        }).submit();

    const remainingUsage = () => runtime.getCurrentScript().getRemainingUsage();

    return {
        createEntry,
        latestEntries,
        readEntry,
        findRetry,
        familyEntries,
        run,
        startProcessor,
        remainingUsage,
        statusIds,
        findEntry,
        updateEntry,
        fetchItems,
        readBack,
        usdRate,
        saveCsv,
        loadFile,
        submitImport,
        importStatus,
        reschedule
    };
});
