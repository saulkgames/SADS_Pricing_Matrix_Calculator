/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S05: reads what the user submitted and what the queue records say about past changes. No N/ imports.
 * Messages are shown to the user, so they are in Spanish.
 */
define([], () => {
    const ID_PATTERN = /^[1-9]\d*$/;
    // 1234.5 or 1,234.5. Any other use of the comma is rejected, not guessed.
    const NUMBER_PATTERN = /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/;
    const TYPES = ['price', 'margin'];
    // Sinaloa is UTC-7 all year. Calendar days are counted there, not in the server time zone.
    const UTC_OFFSET_MS = -7 * 60 * 60 * 1000;
    const DAY_MS = 24 * 60 * 60 * 1000;

    const parseType = (value) => (TYPES.includes(value) ? value : 'price');

    const parseNumber = (text) => {
        const trimmed = String(text === null || text === undefined ? '' : text).trim();
        return NUMBER_PATTERN.test(trimmed) ? Number(trimmed.replace(/,/g, '')) : null;
    };

    /**
     * Keeps the lines where the user wrote a new value.
     *
     * @param {Array<{id: string, shown: string, next: string}>} lines Sublist lines.
     * @returns {Array<{id: string, shown: number|null, next: number|null}>} Changes. `next` is null when it is not a number.
     * @throws {Error} When there is no change or a line is not valid.
     */
    const readChanges = (lines) => {
        const changes = lines
            .filter((line) => String(line.next || '').trim() !== '')
            .map((line) => ({ id: String(line.id), shown: parseNumber(line.shown), next: parseNumber(line.next) }));
        if (changes.length === 0) {
            throw new Error('Escribe al menos un valor nuevo.');
        }
        if (!changes.every(({ id }) => ID_PATTERN.test(id)) || new Set(changes.map(({ id }) => id)).size !== changes.length) {
            throw new Error('La lista de familias no es válida. Recarga la página.');
        }
        return changes;
    };

    const parseFamily = (text) => {
        try {
            return JSON.parse(text) || {};
        } catch (error) {
            return {};
        }
    };

    /**
     * Last change date and open queue records of the families of one type.
     * A record is a change only when it carries `at`, the date the Suitelet saved the family value.
     *
     * @param {Array<{statusid: number|string, family: string}>} entries Queue records.
     * @param {string} type `price` or `margin`.
     * @param {Array<number|string>} openStatusIds Status IDs of records that are not finished.
     * @returns {{lastChange: Object<string, string>, open: Set<string>}} Last change (ISO date) and open family IDs.
     */
    const readHistory = (entries, type, openStatusIds) => {
        const openIds = new Set(openStatusIds.map(String));
        const lastChange = {};
        const open = new Set();
        entries.forEach((entry) => {
            const family = parseFamily(entry.family);
            if (family.type !== type) {
                return;
            }
            const id = String(family.id);
            if (openIds.has(String(entry.statusid))) {
                open.add(id);
            }
            if (family.at && (!lastChange[id] || family.at > lastChange[id])) {
                lastChange[id] = family.at;
            }
        });
        return { lastChange, open };
    };

    const localDay = (iso) => Math.floor((new Date(iso).getTime() + UTC_OFFSET_MS) / DAY_MS);

    const daysBetween = (fromIso, toIso) => localDay(toIso) - localDay(fromIso);

    const formatDay = (iso) => new Date(new Date(iso).getTime() + UTC_OFFSET_MS).toISOString().slice(0, 10);

    return { parseType, parseNumber, readChanges, parseFamily, readHistory, daysBetween, formatDay };
});
