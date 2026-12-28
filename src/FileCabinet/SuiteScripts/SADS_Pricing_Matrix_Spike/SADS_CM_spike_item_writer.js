/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S02 spike adapter for the item Pricing sublists.
 * This version only reads: it loads an item and reports how its pricing sublists look,
 * to resolve gap A1 (which sublist, column and line hold price levels 1 and 6).
 * It never saves a record. The write function is added when the write run is approved.
 */
define([], () => {
    const CANDIDATE_SUBLISTS = [
        'price', 'price1', 'price2', 'price3', 'price4', 'price5',
        'price6', 'price7', 'price8', 'price9', 'price10'
    ];
    const DEFAULT_MAX_LINES = 20;
    const DEFAULT_MAX_COLUMNS = 5;
    const PRICE_FIELD_ID = 'price';
    const PRICE_LEVEL_FIELD_ID = 'pricelevel';
    const INVENTORY_ITEM_TYPE = 'inventoryitem';

    /**
     * @param {*} error Thrown value.
     * @returns {string} Short text with the error name and message.
     */
    const describeError = (error) => {
        if (error && (error.name || error.type)) {
            return `${error.name || error.type}: ${error.message || ''}`;
        }
        return String(error);
    };

    /**
     * Runs a read and never throws, so one unsupported call does not hide the others.
     *
     * @param {function(): *} read Function that reads from the record.
     * @returns {{value: *}|{error: string}} The value read, or the error text.
     */
    const attempt = (read) => {
        try {
            return { value: read() };
        } catch (error) {
            return { error: describeError(error) };
        }
    };

    /**
     * @param {{value: *}|{error: string}} result Result of attempt().
     * @returns {*} The value, or an object with the error text.
     */
    const valueOrError = (result) => (result.error === undefined ? result.value : { error: result.error });

    /**
     * @param {Object} recordModule The N/record module (injected so tests can fake it).
     * @returns {{probeItem: function(Object): Object}} Probe with a single read-only operation.
     */
    const createPricingProbe = (recordModule) => {
        const inventoryItemType = (recordModule.Type && recordModule.Type.INVENTORY_ITEM) || INVENTORY_ITEM_TYPE;

        const probeSublist = (rec, sublistId, maxLines, maxColumns) => {
            const lineCount = attempt(() => rec.getLineCount({ sublistId }));
            if (lineCount.error !== undefined) {
                return { sublistId, present: false, error: lineCount.error };
            }
            const headerCount = attempt(() => rec.getMatrixHeaderCount({ sublistId, fieldId: PRICE_FIELD_ID }));
            const columnCount = Math.min(Number(headerCount.value) || 0, maxColumns);
            const headers = [];
            for (let column = 0; column < columnCount; column += 1) {
                headers.push(valueOrError(attempt(() => rec.getMatrixHeaderValue({ sublistId, fieldId: PRICE_FIELD_ID, column }))));
            }
            const lines = [];
            const linesToRead = Math.min(Number(lineCount.value) || 0, maxLines);
            for (let line = 0; line < linesToRead; line += 1) {
                const prices = [];
                for (let column = 0; column < columnCount; column += 1) {
                    prices.push(valueOrError(attempt(() => rec.getMatrixSublistValue({ sublistId, fieldId: PRICE_FIELD_ID, column, line }))));
                }
                lines.push({
                    line,
                    pricelevel: valueOrError(attempt(() => rec.getSublistValue({ sublistId, fieldId: PRICE_LEVEL_FIELD_ID, line }))),
                    prices
                });
            }
            return {
                sublistId,
                present: true,
                lineCount: lineCount.value,
                fields: valueOrError(attempt(() => rec.getSublistFields({ sublistId }))),
                matrixColumnCount: valueOrError(headerCount),
                matrixHeaders: headers,
                lines
            };
        };

        return {
            /**
             * Loads an inventory item in standard mode and describes its pricing sublists.
             * Read only: never saves.
             *
             * @param {Object} options Probe options.
             * @param {string|number} options.itemId Item internal ID.
             * @param {number} [options.maxLines] Maximum lines read per sublist.
             * @param {number} [options.maxColumns] Maximum matrix columns read per line.
             * @returns {{itemId: (string|number), sublists: Object[], absentSublists: string[]}} Findings.
             */
            probeItem({ itemId, maxLines = DEFAULT_MAX_LINES, maxColumns = DEFAULT_MAX_COLUMNS }) {
                const rec = recordModule.load({ type: inventoryItemType, id: itemId, isDynamic: false });
                const sublists = [];
                const absentSublists = [];
                CANDIDATE_SUBLISTS.forEach((sublistId) => {
                    const findings = probeSublist(rec, sublistId, maxLines, maxColumns);
                    if (findings.present) {
                        sublists.push(findings);
                    } else {
                        absentSublists.push(sublistId);
                    }
                });
                return { itemId, sublists, absentSublists };
            }
        };
    };

    return { createPricingProbe, CANDIDATE_SUBLISTS };
});
