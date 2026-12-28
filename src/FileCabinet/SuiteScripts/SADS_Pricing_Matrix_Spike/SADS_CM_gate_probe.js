/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S04 gate probe. Pure helpers for the sandbox write that checks sourcing (gate a)
 * and for the task-status dump (gate b). No N/ imports.
 * Header names match the saved import `custimport_sads_prices_update`.
 */
define([], () => {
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
    const QUANTITY = '0';
    const CURRENCY = 'MXN';
    const LEVEL1_ID = '1';
    const LEVEL6_ID = '6';
    const SCALE = 10000;
    const MAX_ITEMS = 2;
    const ID_PATTERN = /^[1-9]\d*$/;
    const UE_LOG_NAME = 'sads_gate_ue_log.txt';
    const STATUS_METHODS = ['getPercentageCompleted', 'getStage', 'getCurrentStage'];

    const toScaled = (value) => {
        const number = Number(value);
        if (!Number.isFinite(number)) {
            return null;
        }
        return Math.round(number * SCALE);
    };

    /**
     * Adds a delta using 4-decimal integer units so 12.5 + 0.01 stays 12.51.
     *
     * @param {number|string} value Current quote or margin.
     * @param {number|string} delta Amount to add. The gate run uses 0.01.
     * @returns {number} Shifted value.
     * @throws {Error} When either input is not a finite number.
     */
    const addDelta = (value, delta) => {
        const base = toScaled(value);
        const extra = toScaled(delta);
        if (base === null || extra === null) {
            throw new Error('Quote, margin and delta must be finite numbers');
        }
        return (base + extra) / SCALE;
    };

    /**
     * Formats a quote or margin with up to 4 decimals and no trailing zeros.
     *
     * @param {number} value Number to format.
     * @returns {string} Decimal text.
     */
    const formatAmount = (value) => Number(value).toFixed(4).replace(/0+$/, '').replace(/\.$/, '');

    /**
     * Formats a price to 2 decimals. Values with more than 2 decimals change by less than one cent.
     *
     * @param {number|string} value Price to format.
     * @returns {string|null} Two-decimal text, or null when the value is not a positive number.
     */
    const formatPrice = (value) => {
        const number = Number(value);
        if (!Number.isFinite(number) || number <= 0) {
            return null;
        }
        return number.toFixed(2);
    };

    /**
     * Parses the item-id parameter. The approved gate write is exactly two items.
     *
     * @param {string} text Comma-separated internal IDs.
     * @returns {number[]} Two positive integer IDs.
     * @throws {Error} When the list is empty, has a bad ID, repeats an ID, or is not exactly two IDs.
     */
    const parseIdList = (text) => {
        const tokens = String(text || '')
            .split(',')
            .map((token) => token.trim())
            .filter(Boolean);
        if (tokens.length !== MAX_ITEMS) {
            throw new Error(`Expected ${MAX_ITEMS} item IDs`);
        }
        const seen = new Set();
        return tokens.map((token) => {
            if (!ID_PATTERN.test(token) || seen.has(token)) {
                throw new Error(`Invalid item ID ${token}`);
            }
            seen.add(token);
            return Number(token);
        });
    };

    const escapeCell = (text) => (/[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

    /**
     * Builds one CSV of two items. Quote and margin move by the delta. Price cells repeat the current
     * values at 2 decimals so the saved import, which maps every column, can accept the file.
     *
     * @param {Array<{id: number|string, quote: number, margin: number, finalPrice: number, cargos: number, level1: number, level6: number}>} items
     *     Current values. Must be the two approved items.
     * @param {number|string} delta Quote and margin delta.
     * @returns {{csv: string, written: Array<{id: string, quote: number, margin: number}>, priceRewrite: Array<{id: string, finalPrice: string, cargos: string, level1: string, level6: string}>}}
     *     CSV text and the values the file claims to write.
     * @throws {Error} When an item is missing a positive price or a numeric quote or margin.
     */
    const buildGateCsv = (items, delta) => {
        if (!Array.isArray(items) || items.length !== MAX_ITEMS) {
            throw new Error(`Expected ${MAX_ITEMS} items`);
        }
        const written = [];
        const priceRewrite = [];
        const lines = [HEADERS.map(escapeCell).join(',')];
        items.forEach((item) => {
            const id = String(item && item.id);
            if (!ID_PATTERN.test(id)) {
                throw new Error(`Invalid item ID ${id}`);
            }
            const quote = addDelta(item.quote, delta);
            const margin = addDelta(item.margin, delta);
            const finalPrice = formatPrice(item.finalPrice);
            const cargos = formatPrice(item.cargos);
            const level1 = formatPrice(item.level1);
            const level6 = formatPrice(item.level6);
            if (!finalPrice || !cargos || !level1 || !level6) {
                throw new Error(`Item ${id} is missing a positive price`);
            }
            const cells = [
                id,
                formatAmount(quote),
                formatAmount(margin),
                cargos,
                finalPrice,
                QUANTITY,
                CURRENCY,
                LEVEL1_ID,
                level1,
                QUANTITY,
                CURRENCY,
                LEVEL6_ID,
                level6
            ];
            lines.push(cells.map(escapeCell).join(','));
            written.push({ id, quote, margin });
            priceRewrite.push({ id, finalPrice, cargos, level1, level6 });
        });
        return { csv: `${lines.join('\n')}\n`, written, priceRewrite };
    };

    const sameAmount = (left, right) => {
        const a = toScaled(left);
        const b = toScaled(right);
        return a !== null && a === b;
    };

    /**
     * Compares the read-back with the values written in the CSV.
     * A kept write means sourcing did not replace the quote or the margin.
     *
     * @param {Array<{id: string, quote: number, margin: number}>} written Values from the CSV.
     * @param {Array<{id: number|string, quote: number, margin: number}>} actual Read-back rows.
     * @returns {Array<{id: string, found: boolean, quoteKept: boolean, marginKept: boolean, sourcingKeptWrite: boolean}>}
     *     One result per written item.
     */
    const assessReadBack = (written, actual) => {
        const byId = {};
        (actual || []).forEach((row) => {
            byId[String(row.id)] = row;
        });
        return (written || []).map((row) => {
            const found = byId[row.id];
            if (!found) {
                return { id: row.id, found: false, quoteKept: false, marginKept: false, sourcingKeptWrite: false };
            }
            const quoteKept = sameAmount(found.quote, row.quote);
            const marginKept = sameAmount(found.margin, row.margin);
            return {
                id: row.id,
                found: true,
                quoteKept,
                marginKept,
                sourcingKeptWrite: quoteKept && marginKept
            };
        });
    };

    const probeMethod = (status, name) => {
        let method;
        try {
            method = status[name];
        } catch (error) {
            return { error: error.message || String(error) };
        }
        if (typeof method !== 'function') {
            return null;
        }
        try {
            return method.call(status);
        } catch (error) {
            return { error: error.message || String(error) };
        }
    };

    /**
     * Copies the own fields of a task status and probes the known status methods by name, so
     * prototype methods are not missed. Unknown methods are named, not called.
     *
     * @param {Object} status Value returned by `task.checkStatus`.
     * @returns {{fields: Object<string, *>, methods: Object<string, *>}} Dump safe to log.
     */
    const describeTaskStatus = (status) => {
        const value = status && typeof status === 'object' ? status : {};
        let names = [];
        try {
            names = Object.getOwnPropertyNames(value);
        } catch (error) {
            return { fields: { error: error.message || String(error) }, methods: {} };
        }
        const fields = {};
        names.forEach((name) => {
            if (name === 'constructor') {
                return;
            }
            let current;
            try {
                current = value[name];
            } catch (error) {
                fields[name] = { error: error.message || String(error) };
                return;
            }
            if (typeof current === 'function') {
                fields[name] = 'function';
                return;
            }
            fields[name] = current;
        });
        const methods = {};
        STATUS_METHODS.forEach((name) => {
            methods[name] = probeMethod(value, name);
        });
        return { fields, methods };
    };

    return {
        HEADERS,
        UE_LOG_NAME,
        parseIdList,
        addDelta,
        formatAmount,
        formatPrice,
        buildGateCsv,
        assessReadBack,
        describeTaskStatus
    };
});
