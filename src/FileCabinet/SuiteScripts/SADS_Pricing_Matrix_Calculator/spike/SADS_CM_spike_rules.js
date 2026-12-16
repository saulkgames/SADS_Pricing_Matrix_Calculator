/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S02 spike: pure helpers with no N/ imports.
 * The test value rule for the write run is added here when the write run is approved.
 */
define([], () => {
    const DEFAULT_MAX_ITEMS = 20;
    const DEFAULT_LOG_CHUNK_SIZE = 3500;

    /**
     * Parses a free-text list of item internal IDs.
     * Separators are commas, semicolons and whitespace. Duplicates are dropped and the order is kept.
     *
     * @param {string} text Raw parameter value.
     * @param {number} [maxItems] Maximum number of accepted IDs.
     * @returns {{ids: string[], rejected: string[]}} Accepted IDs and tokens that are not digits only.
     * @throws {Error} When more than maxItems IDs are accepted.
     */
    const parseItemIds = (text, maxItems = DEFAULT_MAX_ITEMS) => {
        const tokens = String(text === null || text === undefined ? '' : text)
            .split(/[\s,;]+/)
            .filter((token) => token !== '');
        const ids = [];
        const rejected = [];
        tokens.forEach((token) => {
            if (!/^\d+$/.test(token)) {
                rejected.push(token);
            } else if (!ids.includes(token)) {
                ids.push(token);
            }
        });
        if (ids.length > maxItems) {
            throw new Error(`Too many item IDs: ${ids.length} (maximum ${maxItems})`);
        }
        return { ids, rejected };
    };

    /**
     * Splits a text into parts that fit a log message (N/log truncates long messages).
     *
     * @param {string} text Text to split.
     * @param {number} [size] Maximum characters per part.
     * @returns {string[]} Parts in order; one empty part for an empty text.
     */
    const chunkText = (text, size = DEFAULT_LOG_CHUNK_SIZE) => {
        const value = String(text === null || text === undefined ? '' : text);
        if (value.length <= size) {
            return [value];
        }
        const parts = [];
        for (let start = 0; start < value.length; start += size) {
            parts.push(value.slice(start, start + size));
        }
        return parts;
    };

    return { parseItemIds, chunkText, DEFAULT_MAX_ITEMS, DEFAULT_LOG_CHUNK_SIZE };
});
