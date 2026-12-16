/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S02 spike: builds and validates the rows of the CSV that the saved import
 * `custimport_sads_prices_update` reads. No N/ imports.
 * The header names are the column names of the saved import XML, written exactly (no leading spaces).
 * A Scheduled script calls `buildCsv` and submits the file only when no row was rejected, or submits the accepted rows.
 * Price rules come from SADS_CM_spike_price_rules (RN-06, RN-07, DEC-19).
 */
define(['./SADS_CM_spike_price_rules'], (priceRules) => {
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
        'Item Pricing 2: Price'
    ];
    const COL = {
        id: HEADERS[0],
        quote: HEADERS[1],
        margin: HEADERS[2],
        cargos: HEADERS[3],
        custitem11: HEADERS[4],
        qty1: HEADERS[5],
        currency1: HEADERS[6],
        level1Id: HEADERS[7],
        price1: HEADERS[8],
        qty2: HEADERS[9],
        currency2: HEADERS[10],
        level6Id: HEADERS[11],
        price6: HEADERS[12]
    };
    // The one-row import of 2026-12-15 worked with these constants. Whether quantity 0 is the first
    // quantity break that SuiteQL reports as priceqty 1 is checked by the read-back of the write run.
    const QUANTITY = '0';
    const CURRENCY = 'MXN';
    const LEVEL1_ID = '1';
    const LEVEL6_ID = '6';
    const ID_PATTERN = /^[1-9]\d*$/;
    const PRICE_PATTERN = /^\d+\.\d{2}$/;
    const QUOTE_PATTERN = /^\d+(\.\d{1,4})?$/;
    const MARGIN_PATTERN = /^\d+(\.\d{1,4})?$/;
    const MARGIN_LIMIT = 100;

    const formatPrice = (value) => value.toFixed(2);

    // The quote is written as received. A value that is not a plain decimal fails QUOTE_PATTERN in validateRow.
    const formatQuote = (value) => String(value);

    /**
     * Builds the cells of one item row from its current values and the test increment of the spike.
     * The quote price and the margin are written as given; the caller decides which values they carry.
     *
     * @param {{id: number|string, quote: number, margin: number, custitem11: number, cargos: number}} item Item and its
     *     current values.
     * @returns {Object<string, string>} Cells keyed by header name.
     * @throws {Error} When the original `custitem11` or `cargos` is not a positive number.
     */
    const buildRow = (item) => {
        const values = priceRules.buildTestValues({ custitem11: item.custitem11, cargos: item.cargos });
        return {
            [COL.id]: String(item.id),
            [COL.quote]: formatQuote(item.quote),
            [COL.margin]: String(item.margin),
            [COL.cargos]: formatPrice(values.cargos),
            [COL.custitem11]: formatPrice(values.custitem11),
            [COL.qty1]: QUANTITY,
            [COL.currency1]: CURRENCY,
            [COL.level1Id]: LEVEL1_ID,
            [COL.price1]: formatPrice(values.level1),
            [COL.qty2]: QUANTITY,
            [COL.currency2]: CURRENCY,
            [COL.level6Id]: LEVEL6_ID,
            [COL.price6]: formatPrice(values.level6)
        };
    };

    /**
     * Validates one row as text, the way the import will read it, then runs the price rules on the parsed numbers.
     * Every broken check is reported.
     *
     * @param {Object<string, string>} row Cells keyed by header name.
     * @returns {{ok: boolean, errors: string[]}} Error codes: UNKNOWN_COLUMN_<name>, EMPTY_<name>, BAD_ID,
     *     BAD_QUOTE, BAD_MARGIN, MARGIN_NOT_BELOW_100 (RN-09), BAD_PRICE_<name>, BAD_QUANTITY_<name>, BAD_CURRENCY_<name>, BAD_LEVEL_<name>, plus the codes
     *     of `validatePriceSet`.
     */
    const validateRow = (row) => {
        const errors = [];
        const cells = row || {};
        Object.keys(cells).forEach((key) => {
            if (!HEADERS.includes(key)) {
                errors.push(`UNKNOWN_COLUMN_${key}`);
            }
        });
        HEADERS.forEach((header) => {
            const cell = cells[header];
            if (cell === undefined || cell === null || String(cell).trim() === '') {
                errors.push(`EMPTY_${header}`);
            }
        });
        if (errors.length > 0) {
            return { ok: false, errors };
        }
        if (!ID_PATTERN.test(cells[COL.id])) {
            errors.push('BAD_ID');
        }
        if (!QUOTE_PATTERN.test(cells[COL.quote])) {
            errors.push('BAD_QUOTE');
        }
        if (!MARGIN_PATTERN.test(cells[COL.margin])) {
            errors.push('BAD_MARGIN');
        } else if (Number(cells[COL.margin]) >= MARGIN_LIMIT) {
            errors.push('MARGIN_NOT_BELOW_100');
        }
        [COL.cargos, COL.custitem11, COL.price1, COL.price6].forEach((header) => {
            if (!PRICE_PATTERN.test(cells[header])) {
                errors.push(`BAD_PRICE_${header}`);
            }
        });
        [COL.qty1, COL.qty2].forEach((header) => {
            if (cells[header] !== QUANTITY) {
                errors.push(`BAD_QUANTITY_${header}`);
            }
        });
        [COL.currency1, COL.currency2].forEach((header) => {
            if (cells[header] !== CURRENCY) {
                errors.push(`BAD_CURRENCY_${header}`);
            }
        });
        if (cells[COL.level1Id] !== LEVEL1_ID) {
            errors.push(`BAD_LEVEL_${COL.level1Id}`);
        }
        if (cells[COL.level6Id] !== LEVEL6_ID) {
            errors.push(`BAD_LEVEL_${COL.level6Id}`);
        }
        if (errors.length > 0) {
            return { ok: false, errors };
        }
        const priceCheck = priceRules.validatePriceSet({
            custitem11: Number(cells[COL.custitem11]),
            cargos: Number(cells[COL.cargos]),
            level1: Number(cells[COL.price1]),
            level6: Number(cells[COL.price6])
        });
        return { ok: priceCheck.ok, errors: priceCheck.errors };
    };

    const escapeCell = (text) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

    /**
     * Turns rows into CSV text: header line first, comma delimiter, period as decimal mark, lines ended by "\n".
     *
     * @param {Array<Object<string, string>>} rows Valid rows.
     * @returns {string} CSV text.
     */
    const toCsv = (rows) => {
        const lines = [HEADERS.map(escapeCell).join(',')];
        rows.forEach((row) => lines.push(HEADERS.map((header) => escapeCell(row[header])).join(',')));
        return `${lines.join('\n')}\n`;
    };

    // A price level ID that does not exist. It has the right type, so submit() accepts the file and the import
    // engine has to reject the row (a wrong type in any cell makes submit() reject the whole file, P001-F14).
    const INVALID_LEVEL_ID = '99';

    /**
     * Builds the CSV of an item list. A row that cannot be built or fails validation is rejected with its error
     * codes and does not enter the file.
     * Spike fault injection (slice Includes, 5 failure cases): after validation, the level 6 price level cell of each
     * item in `options.invalidIds` is replaced by a nonexistent ID, so the row reaches the import and the import has to
     * report it.
     *
     * @param {Array<{id: number|string, quote: number, margin: number, custitem11: number, cargos: number}>} items
     *     Items to write.
     * @param {{invalidIds?: string[]}} [options] Item IDs whose payload is deliberately invalid.
     * @returns {{csv: string, accepted: string[], rejected: Array<{id: string, errors: string[]}>,
     *     injected: string[]}} Result. `accepted` includes the injected IDs.
     */
    const buildCsv = (items, options) => {
        const invalidIds = new Set(((options && options.invalidIds) || []).map(String));
        const rows = [];
        const accepted = [];
        const rejected = [];
        const injected = [];
        (items || []).forEach((item) => {
            const id = String(item && item.id);
            let row;
            try {
                row = buildRow(item);
            } catch (error) {
                rejected.push({ id, errors: ['INVALID_ORIGINAL'] });
                return;
            }
            const check = validateRow(row);
            if (!check.ok) {
                rejected.push({ id, errors: check.errors });
                return;
            }
            if (invalidIds.has(id)) {
                row[COL.level6Id] = INVALID_LEVEL_ID;
                injected.push(id);
            }
            rows.push(row);
            accepted.push(id);
        });
        return { csv: toCsv(rows), accepted, rejected, injected };
    };

    /**
     * Reads the snapshot JSON of the sample (an array of items with `id`, `precio_final_almacenado` and
     * `precio_sin_margen_almacenado`, the stored `custitem11` and `custitem_alm_preciofinal_cargos`).
     * The snapshot only supplies the item list and the original stored values; the quote price is read from the item.
     *
     * @param {string} text JSON text.
     * @returns {Array<{id: number, custitem11: number, cargos: number}>} Items in file order.
     * @throws {Error} When the text is not a JSON array, is empty, or has a non-integer or repeated item ID.
     */
    const parseSample = (text) => {
        let data;
        try {
            data = JSON.parse(text);
        } catch (error) {
            throw new Error('Sample file is not valid JSON');
        }
        if (!Array.isArray(data) || data.length === 0) {
            throw new Error('Sample file must be a non-empty JSON array');
        }
        const seen = new Set();
        return data.map((entry, index) => {
            const id = entry && entry.id;
            if (!Number.isInteger(id) || id <= 0) {
                throw new Error(`Sample row ${index + 1} has no valid item ID`);
            }
            if (seen.has(id)) {
                throw new Error(`Sample repeats item ID ${id}`);
            }
            seen.add(id);
            return { id, custitem11: entry.precio_final_almacenado, cargos: entry.precio_sin_margen_almacenado };
        });
    };

    return { HEADERS, INVALID_LEVEL_ID, buildRow, validateRow, toCsv, buildCsv, parseSample };
});
