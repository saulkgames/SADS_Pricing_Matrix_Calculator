/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S04: turns item rows into the CSV of the saved import and reconciles the read-back. No N/ imports.
 */
define(['./SADS_CM_price_engine'], (engine) => {
    const HEADERS = [
        'internalid',
        'custitemalm_articulo_preciocotizacion',
        'custitem_drt_ci_margen_para_venta',
        'custitem_alm_preciofinal_cargos',
        'custitem11',
        'Item Pricing 1: Quantity',
        'Item Pricing 1: Price Currency',
        'Item Pricing 1: Price Level',
        'Item Pricing 1: Price',
        'Item Pricing 2: Quantity',
        'Item Pricing 2: Price Currency',
        'Item Pricing 2: Price Level',
        'Item Pricing 2: Price',
        'costestimate'
    ];
    // Read-back key -> CSV header.
    const COMPARED = {
        quote: 'custitemalm_articulo_preciocotizacion',
        margin: 'custitem_drt_ci_margen_para_venta',
        cargos: 'custitem_alm_preciofinal_cargos',
        finalPrice: 'custitem11',
        level1: 'Item Pricing 1: Price',
        level6: 'Item Pricing 2: Price',
        costEstimate: 'costestimate'
    };
    const TOLERANCE = 0.005;
    // The Detail field is Long Text (100,000 characters from SuiteScript); half is kept as margin.
    const FAILED_SECTION_LIMIT = 40000;
    const SKIPPED_SECTION_LIMIT = 10000;
    const DETAIL_LIMIT = FAILED_SECTION_LIMIT + SKIPPED_SECTION_LIMIT;
    const SECTION_LIMITS = { FAILED: FAILED_SECTION_LIMIT, SKIPPED: SKIPPED_SECTION_LIMIT };

    const money = (value) => value.toFixed(2);

    const toRow = (id, values) => [
        String(id),
        money(values.quotePrice),
        String(values.margin),
        money(values.priceWithoutMargin),
        money(values.finalPrice),
        '0',
        'MXN',
        String(engine.PRICE_LEVEL_BASE_ID),
        money(values.level1),
        '0',
        'MXN',
        String(engine.PRICE_LEVEL_SUBSIDIARIAS_ID),
        money(values.level6),
        // DEC-28: cost estimate = final price (already rounded to 2 decimals by RN-06).
        // Purchase Price (`cost`) is not written: NetSuite derives it from the latest purchase.
        money(values.finalPrice)
    ];

    /**
     * Prices the items of one queue record. The preview uses it too, so both count the same items.
     * Inactive items (DEC-25) and items the engine rejects are skipped.
     * Item values come from the row; quote and margin come from the families (`row.quote`, `row.margin`).
     *
     * @param {Object[]} rows Item rows keyed by item field ID, plus `id`, `isinactive`, `quote` and `margin`.
     * @param {{usdExchangeRate?: number}} context Run context.
     * @returns {{priced: Array<{id: string, row: Object, values: Object}>, skipped: Array<{id: string, reason: string}>}} Result.
     */
    const priceRows = (rows, context) => {
        const priced = [];
        const skipped = [];
        const seen = new Set();
        (rows || []).forEach((row) => {
            const id = String(row.id);
            if (seen.has(id)) {
                return;
            }
            seen.add(id);
            if (row.isinactive === 'T' || row.isinactive === true) {
                skipped.push({ id, reason: 'INACTIVE' });
                return;
            }
            const result = engine.calculateFromNetSuiteRow(row, context, { quotePrice: row.quote, margin: row.margin });
            if (!result.ok) {
                skipped.push({ id, reason: result.reason });
                return;
            }
            priced.push({ id, row, values: result.values });
        });
        return { priced, skipped };
    };

    /**
     * Builds the CSV of one queue record.
     *
     * @param {Object[]} rows Item rows, as in `priceRows`.
     * @param {{usdExchangeRate?: number}} context Run context.
     * @returns {{csv: string, written: string[], skipped: Array<{id: string, reason: string}>}} Batch.
     */
    const buildBatch = (rows, context) => {
        const { priced, skipped } = priceRows(rows, context);
        const lines = [HEADERS.join(','), ...priced.map(({ id, values }) => toRow(id, values).join(','))];
        return { csv: `${lines.join('\n')}\n`, written: priced.map(({ id }) => id), skipped };
    };

    /**
     * Reads a CSV made by `buildBatch`. No cell carries a comma or a quote.
     *
     * @param {string} text CSV text.
     * @returns {Array<Object<string, string>>} Rows keyed by header.
     */
    const parseCsv = (text) => {
        const lines = String(text).split(/\r?\n/).filter(Boolean);
        const headers = (lines.shift() || '').split(',');
        return lines.map((line) => {
            const cells = line.split(',');
            return headers.reduce((row, header, index) => ({ ...row, [header]: cells[index] }), {});
        });
    };

    const isSame = (actual, expected) =>
        actual !== null && actual !== undefined && actual !== '' && Math.abs(Number(actual) - Number(expected)) < TOLERANCE;

    // NetSuite stores Cost Estimate in the base unit: sale-unit value / conversion rate.
    const costEstimateInSaleUnit = (row) => {
        const conversion = Number(row.saleConversion);
        if (
            row.costEstimate === null ||
            row.costEstimate === undefined ||
            row.costEstimate === '' ||
            !(conversion > 0)
        ) {
            return null;
        }
        return Number(row.costEstimate) * conversion;
    };

    /**
     * Compares the written rows with the values read back from the account.
     *
     * @param {Array<Object<string, string>>} written Rows of the submitted CSV.
     * @param {Object[]} actual Read-back rows with `id`, the keys of the compared values and `saleConversion`.
     * @returns {{updated: string[], failed: Array<{id: string, reason: string}>}} Result.
     */
    const reconcile = (written, actual) => {
        const byId = {};
        (actual || []).forEach((row) => {
            byId[String(row.id)] = row;
        });
        const updated = [];
        const failed = [];
        written.forEach((row) => {
            const id = row.internalid;
            const found = byId[id];
            if (!found) {
                failed.push({ id, reason: 'NOT_FOUND' });
                return;
            }
            const actualValue = (key) =>
                key === 'costEstimate' ? costEstimateInSaleUnit(found) : found[key];
            const different = Object.keys(COMPARED).filter(
                (key) => !isSame(actualValue(key), row[COMPARED[key]])
            );
            if (different.length > 0) {
                failed.push({ id, reason: `MISMATCH ${different.join(' ')}` });
                return;
            }
            updated.push(id);
        });
        return { updated, failed };
    };

    /**
     * Final status of a queue record from its counts.
     *
     * @param {number} updated Items written and confirmed.
     * @param {number} failed Items written but not confirmed.
     * @returns {string} `succeeded`, `partial` or `failed`.
     */
    const finalStatus = (updated, failed) => {
        if (failed === 0) {
            return 'succeeded';
        }
        return updated > 0 ? 'partial' : 'failed';
    };

    // Totals per reason stay readable when item lines are left out. It must not parse as an item line.
    const summaryLine = (label, entries) => {
        const counts = new Map();
        entries.forEach(({ reason }) => counts.set(reason, (counts.get(reason) || 0) + 1));
        return [`${label} total ${entries.length}`, ...Array.from(counts, ([reason, count]) => `${reason} ${count}`)].join(' | ');
    };

    /**
     * Builds one bounded section of the Detail field: a summary line and as many whole item lines as fit.
     *
     * @param {'FAILED'|'SKIPPED'} label Section label.
     * @param {Array<{id: string, reason: string}>} entries Items of the section.
     * @param {number|string} [fileId] File with the complete list, named at the end of a truncated section.
     * @returns {{text: string, truncated: boolean}} Section and whether lines were left out.
     */
    const buildSection = (label, entries, fileId) => {
        if (entries.length === 0) {
            return { text: '', truncated: false };
        }
        const summary = summaryLine(label, entries);
        const lines = entries.map(({ id, reason }) => `${label} ${id}: ${reason}`);
        // One character is left for the newline that joins the sections.
        const limit = SECTION_LIMITS[label] - 1;
        const full = [summary, ...lines].join('\n');
        if (full.length <= limit) {
            return { text: full, truncated: false };
        }
        const note = fileId === undefined ? [] : [`Complete list: file ${fileId}`];
        const kept = [summary];
        let length = [summary, ...note].join('\n').length;
        for (const line of lines) {
            length += line.length + 1;
            if (length > limit) {
                break;
            }
            kept.push(line);
        }
        return { text: [...kept, ...note].join('\n'), truncated: true };
    };

    /**
     * CSV with every item of a section. No reason carries a comma or a quote.
     *
     * @param {'FAILED'|'SKIPPED'} label Section label.
     * @param {Array<{id: string, reason: string}>} entries Items of the section.
     * @returns {string} CSV text.
     */
    const buildDetailCsv = (label, entries) =>
        `${['internalid,status,reason', ...entries.map(({ id, reason }) => `${id},${label},${reason}`)].join('\n')}\n`;

    /**
     * Joins the parts of the Detail field, cutting at a line end when they exceed the limit.
     *
     * @param {Array<string|null|undefined>} parts Texts in order of priority.
     * @returns {string} Detail.
     */
    const joinDetail = (parts) => {
        const text = parts.filter(Boolean).join('\n');
        if (text.length <= DETAIL_LIMIT) {
            return text;
        }
        const end = text.lastIndexOf('\n', DETAIL_LIMIT);
        return text.slice(0, end > 0 ? end : DETAIL_LIMIT);
    };

    return {
        HEADERS,
        FAILED_SECTION_LIMIT,
        SKIPPED_SECTION_LIMIT,
        DETAIL_LIMIT,
        priceRows,
        buildBatch,
        parseCsv,
        reconcile,
        finalStatus,
        buildSection,
        buildDetailCsv,
        joinDetail
    };
});
