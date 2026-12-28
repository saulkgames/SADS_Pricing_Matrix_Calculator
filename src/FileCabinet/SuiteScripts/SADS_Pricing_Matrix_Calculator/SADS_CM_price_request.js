/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S05: validation of a price update request. No N/ imports.
 * Messages are shown to the user, so they are in Spanish.
 */
define([], () => {
    const ID_PATTERN = /^[1-9]\d*$/;

    /**
     * Reads the submitted form.
     *
     * @param {{priceFamily?: string, marginFamily?: string, items?: string, wholeFamily?: boolean}} input Form values.
     * @returns {{family: {type: string, id: number}, items: number[]}} Request. No items means the whole family.
     * @throws {Error} When the request is not valid.
     */
    const parseRequest = (input) => {
        const price = String(input.priceFamily || '').trim();
        const margin = String(input.marginFamily || '').trim();
        if (Boolean(price) === Boolean(margin)) {
            throw new Error('Elige una familia de precio o una de margen, solo una.');
        }
        if (!ID_PATTERN.test(price || margin)) {
            throw new Error('La familia no es válida.');
        }
        const tokens = String(input.items || '').split(/[\s,]+/).filter(Boolean);
        if (!tokens.every((token) => ID_PATTERN.test(token))) {
            throw new Error('Los artículos deben ser IDs internos separados por comas.');
        }
        if (tokens.length === 0 && !input.wholeFamily) {
            throw new Error('Escribe los IDs de los artículos o marca "Procesar toda la familia".');
        }
        if (tokens.length > 0 && input.wholeFamily) {
            throw new Error('Usa la lista de artículos o "Procesar toda la familia", no ambas.');
        }
        return {
            family: { type: price ? 'price' : 'margin', id: Number(price || margin) },
            items: [...new Set(tokens)].map(Number)
        };
    };

    /**
     * Checks the request against the items of the family.
     *
     * @param {number[]} items Requested item IDs. Empty means every row.
     * @param {Object[]} familyRows Item rows of the family.
     * @returns {number} Items that the queue record will process.
     * @throws {Error} When an item is not in the family.
     */
    const checkItems = (items, familyRows) => {
        const wanted = new Set(items.map(String));
        const rows = wanted.size > 0 ? familyRows.filter((row) => wanted.has(String(row.id))) : familyRows;
        if (rows.length === 0) {
            throw new Error('La familia no tiene artículos de inventario que coincidan.');
        }
        const found = new Set(rows.map((row) => String(row.id)));
        const missing = [...wanted].filter((id) => !found.has(id));
        if (missing.length > 0) {
            throw new Error(`Estos artículos no pertenecen a la familia: ${missing.join(', ')}.`);
        }
        return rows.length;
    };

    return { parseRequest, checkItems };
});
