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
    // Size of the Detail summary in the list of queue records.
    const SUMMARY_LINES = 5;
    const SUMMARY_LINE_LENGTH = 200;
    // `SKIPPED 335: INACTIVE`. Error messages, totals and the complete-list note do not match.
    const ITEM_LINE = /^(FAILED|SKIPPED) \d+: /;
    const FAILED_LINE = /^FAILED ([1-9]\d*): /;
    const FILE_NOTE = /^Complete list: file (\d+)$/;

    const parseType = (value) => (TYPES.includes(value) ? value : 'price');

    const parseId = (value) => (ID_PATTERN.test(String(value)) ? Number(value) : null);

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

    const cutLine = (line) =>
        line.length > SUMMARY_LINE_LENGTH ? `${line.slice(0, SUMMARY_LINE_LENGTH - 3)}...` : line;

    /**
     * Short version of the Detail of a queue record, which can have hundreds of lines.
     * Records without totals only have item lines, so their first ones are shown.
     *
     * @param {string|null} text Stored detail.
     * @returns {{summary: string, isLong: boolean}} Summary and whether it leaves something out.
     */
    const summarizeDetail = (text) => {
        const lines = String(text || '').split(/\r?\n/).filter(Boolean);
        const others = lines.filter((line) => !ITEM_LINE.test(line));
        const many = lines.length > SUMMARY_LINES;
        const chosen = many && others.length > 0 ? others : lines;
        const shown = chosen.slice(0, SUMMARY_LINES);
        return {
            summary: shown.map(cutLine).join('\n'),
            isLong: many || shown.some((line) => line.length > SUMMARY_LINE_LENGTH)
        };
    };

    /**
     * Family a retry works on. It carries no `at`, so it does not restart the minimum days between changes.
     *
     * @param {string|null} text Affected family of the original record.
     * @returns {{type: string, id: number}} Family.
     * @throws {Error} When the family is missing or not valid.
     */
    const readRetryFamily = (text) => {
        const { type, id } = parseFamily(text);
        if (!TYPES.includes(type) || parseId(id) === null) {
            throw new Error('El registro no tiene una familia válida.');
        }
        return { type, id: Number(id) };
    };

    const distinct = (ids) => Array.from(new Set(ids), Number);

    // The SKIPPED section can have its own complete-list note, so the search stops where it starts.
    const readFailedSection = (detail) => {
        const lines = String(detail || '').split(/\r?\n/);
        const end = lines.findIndex((line) => line.startsWith('SKIPPED '));
        const section = end < 0 ? lines : lines.slice(0, end);
        const note = section.map((line) => FILE_NOTE.exec(line)).find(Boolean);
        return {
            ids: distinct(section.map((line) => FAILED_LINE.exec(line)).filter(Boolean).map((match) => match[1])),
            fileId: note ? note[1] : null
        };
    };

    // Columns: internalid,status,reason.
    const readFailedCsv = (text) =>
        distinct(
            String(text || '')
                .split(/\r?\n/)
                .map((line) => line.split(','))
                .filter(([id, status]) => status === 'FAILED' && ID_PATTERN.test(id))
                .map(([id]) => id)
        );

    const readFailedItems = (detail, failed, loadFile) => {
        const section = readFailedSection(detail);
        if (section.ids.length === failed) {
            return section.ids;
        }
        const ids = section.fileId === null ? [] : readFailedCsv(loadFile(section.fileId));
        if (ids.length !== failed) {
            throw new Error(`No se pudo obtener la lista completa de los ${failed} artículos fallidos.`);
        }
        return ids;
    };

    // An unreadable list must not become an empty one, which means the whole family.
    const readItemList = (text) => {
        if (!text) {
            return [];
        }
        const list = parseFamily(text);
        if (!Array.isArray(list) || !list.every((id) => parseId(id) !== null)) {
            throw new Error('La lista de artículos del registro no es válida.');
        }
        return list.map(Number);
    };

    /**
     * Items of the retry of a Partial or Failed record.
     *
     * @param {{failed: number|string|null, items: string|null, detail: string|null}} entry Original record.
     * @param {boolean} isFailed True when its status is Failed.
     * @param {function(string): string} loadFile Contents of a file by ID.
     * @returns {number[]} Item IDs. Empty means the whole family.
     * @throws {Error} When there is nothing to retry or the failed items are not all known.
     */
    const readRetryItems = (entry, isFailed, loadFile) => {
        const failed = Number(entry.failed) || 0;
        if (failed > 0) {
            return readFailedItems(entry.detail, failed, loadFile);
        }
        if (!isFailed) {
            throw new Error('El registro no tiene artículos fallidos.');
        }
        return readItemList(entry.items);
    };

    return {
        parseId,
        summarizeDetail,
        parseType,
        parseNumber,
        readChanges,
        parseFamily,
        readHistory,
        daysBetween,
        formatDay,
        readRetryFamily,
        readRetryItems
    };
});
