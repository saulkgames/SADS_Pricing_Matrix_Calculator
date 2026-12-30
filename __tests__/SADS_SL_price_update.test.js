import serverWidget from 'N/ui/serverWidget';
import message from 'N/ui/message';
import redirect from 'N/redirect';
import runtime from 'N/runtime';
import url from 'N/url';
import query from 'N/query';
import record from 'N/record';
import task from 'N/task';
import cache from 'N/cache';
import currency from 'N/currency';
import file from 'N/file';
import log from 'N/log';
import suitelet from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_SL_price_update';

jest.mock('N/ui/serverWidget');
jest.mock('N/ui/message');
jest.mock('N/redirect');
jest.mock('N/runtime');
jest.mock('N/url');
jest.mock('N/log');
jest.mock('N/query');
jest.mock('N/record');
jest.mock('N/file');
jest.mock('N/task');
jest.mock('N/cache');
jest.mock('N/currency');

const NOW = '2026-12-28T18:00:00.000Z';
const STATUS = { QUEUED: 1, RUNNING: 2, WAITING: 3, SUCCEEDED: 4, PARTIAL: 5, FAILED: 6 };

const UNITS = [
    { id: 1, name: 'KG' },
    { id: 2, name: 'TON' }
];

const paged = (rows) => ({
    pageRanges: [{ index: 0 }],
    fetch: () => ({ data: { asMappedResults: () => rows } })
});

const item = (id, values) => ({
    id,
    isinactive: 'F',
    custitem_pfp_famprecios_: 24,
    custitem_pfp_fammargenes_: 85,
    custitem_moneda_cotizacion: 1,
    custitem_alm_articulo_conversionunidad: 1.78,
    custitem_drt_ci_precio_teorico: 1.78,
    custitem_cargofijo_flete: 1.72,
    custitem_alm_cargofijo_maniobra: 0.15,
    custitem_drt_ci_cargo_seguro: 0.01,
    custitem11: 51.25,
    quote: 19.5,
    margin: 25,
    ...values
});

let families;
let entries;
let items;
let form;
let sublists;
let fields;
let stored;
let saves;
let submit;

const cells = (sublistId) =>
    sublists[sublistId].setSublistValue.mock.calls.reduce((rows, [{ id, line, value }]) => {
        rows[line] = { ...rows[line], [id.replace('custpage_', '')]: value };
        return rows;
    }, []);

const notice = () => form.addPageInitMessage.mock.calls[0][0];

const send = (method, parameters, lines = []) => {
    const response = { writePage: jest.fn() };
    suitelet.onRequest({
        request: {
            method,
            parameters,
            getLineCount: () => lines.length || -1,
            getSublistValue: ({ name, line }) => lines[line][name.replace('custpage_fam_', '')]
        },
        response
    });
    return response;
};

const preview = (lines, type = 'price') =>
    send('POST', { custpage_action: 'preview', custpage_listed_type: type, custpage_listed_text: '' }, lines);

const confirm = () => send('POST', { custpage_action: 'confirm', custpage_token: fields.custpage_token.defaultValue });

const expectNoWrites = () => {
    expect(record.submitFields).not.toHaveBeenCalled();
    expect(record.create).not.toHaveBeenCalled();
    expect(task.create).not.toHaveBeenCalled();
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date(NOW) });
    families = [
        { id: 24, name: 'FAM 024', familyvalue: 19.5 },
        { id: 25, name: 'Tubo &lt;2"&gt;', familyvalue: 100 }
    ];
    entries = [];
    items = [item(1486), item(1512, { isinactive: 'T' })];
    stored = {};
    fields = {};
    sublists = {};
    saves = [];
    submit = jest.fn(() => 'TASK');

    const field = () => ({ updateDisplayType: jest.fn(), addSelectOption: jest.fn() });
    serverWidget.FieldType = {
        SELECT: 'SELECT',
        TEXTAREA: 'TEXTAREA',
        TEXT: 'TEXT',
        URL: 'URL',
        INLINEHTML: 'INLINEHTML'
    };
    serverWidget.SublistType = { LIST: 'LIST' };
    serverWidget.FieldDisplayType = { HIDDEN: 'HIDDEN', ENTRY: 'ENTRY', DISABLED: 'DISABLED' };
    serverWidget.createForm.mockImplementation(() => {
        form = {
            addField: jest.fn(({ id }) => {
                fields[id] = field();
                return fields[id];
            }),
            addButton: jest.fn(),
            addSubmitButton: jest.fn(),
            addSublist: jest.fn(({ id }) => {
                sublists[id] = { addField: jest.fn(field), setSublistValue: jest.fn() };
                return sublists[id];
            }),
            addPageInitMessage: jest.fn()
        };
        return form;
    });
    message.Type = { ERROR: 'ERROR', CONFIRMATION: 'CONFIRMATION', WARNING: 'WARNING', INFORMATION: 'INFORMATION' };
    task.TaskType = { SCHEDULED_SCRIPT: 'SCHEDULED_SCRIPT' };
    task.create.mockReturnValue({ submit });
    url.resolveScript.mockImplementation(({ params }) =>
        `/suitelet?script=1&deploy=1${params ? `&detail=${params.detail}` : ''}`
    );
    currency.exchangeRate.mockReturnValue(18);
    cache.Scope = { PRIVATE: 'PRIVATE' };
    cache.getCache.mockReturnValue({
        put: ({ key, value }) => {
            stored[key] = value;
        },
        get: ({ key }) => stored[key] || null,
        remove: ({ key }) => {
            delete stored[key];
        }
    });
    record.create.mockImplementation(() => {
        const values = {};
        return {
            setValue: ({ fieldId, value }) => {
                values[fieldId.replace('custrecord_sads_pu_', '')] = value;
            },
            save: () => {
                saves.push(values);
                return 69 + saves.length;
            }
        };
    });
    record.submitFields.mockReset();
    runtime.getCurrentUser.mockReturnValue({ id: 3 });
    runtime.getCurrentScript.mockReturnValue({
        id: 'customscript_sl',
        deploymentId: 'customdeploy_sl',
        getParameter: () => null
    });
    query.runSuiteQLPaged.mockImplementation(({ query: statement, params }) => {
        if (statement.includes('customlist_sads_pu_status')) {
            return paged(Object.keys(STATUS).map((name) => ({ id: STATUS[name], scriptid: `VAL_SADS_PU_${name}` })));
        }
        if (statement.includes('customlist_sads_pu_origin')) {
            return paged([
                { id: 2, scriptid: 'VAL_SADS_PU_SUITELET' },
                { id: 3, scriptid: 'VAL_SADS_PU_RETRY' }
            ]);
        }
        if (statement.includes('custrecord_sads_pu_original = ?')) {
            return paged(entries.filter(({ original }) => original === params[0]));
        }
        if (statement.includes('WHERE id = ?')) {
            return paged(entries.filter(({ id }) => id === params[0]));
        }
        if (statement.includes('customrecord_sads_price_update')) {
            return paged(entries);
        }
        if (statement.includes('customlist_alm_lista_unidadcotizacion')) {
            return paged(UNITS);
        }
        return paged(statement.includes('FROM item') ? items : families);
    });
});

afterEach(() => jest.useRealTimers());

describe('SADS_SL_price_update: edit', () => {
    it('lists the families that match the text, escaped, with their last change', () => {
        entries = [
            {
                id: 9,
                statusid: STATUS.SUCCEEDED,
                statusname: 'Succeeded',
                updated: 0,
                detail: null,
                family: '{"type":"price","id":25,"old":98,"new":100,"at":"2026-12-10T18:00:00.000Z"}'
            }
        ];
        send('GET', { type: 'price', text: 'TUBO' });

        expect(cells('custpage_families')).toEqual([
            {
                fam_code: '25',
                fam_id: '25',
                fam_shown: '100',
                fam_name: 'Tubo &lt;2&quot;&gt;',
                fam_current: '100',
                fam_last: '2026-12-10'
            }
        ]);
        expect(cells('custpage_entries')).toEqual([
            { id: '9', statusname: 'Succeeded', updated: '0', family: 'Familia de precio 25: 98 a 100' }
        ]);
        expectNoWrites();
    });
});

describe('SADS_SL_price_update: preview', () => {
    it('shows the impact and writes nothing', () => {
        preview([
            { id: '24', shown: '19.5', next: '19.8' },
            { id: '25', shown: '100', next: '' }
        ]);

        expect(cells('custpage_preview')).toEqual([
            {
                family: 'FAM 024 (24)',
                current: '19.5',
                next: '19.8',
                change: '1.54%',
                updated: '1',
                skipped: '1: INACTIVE 1',
                nostored: '0',
                minamount: '0.75',
                maxamount: '0.75',
                minpercent: '1.46%',
                maxpercent: '1.46%'
            }
        ]);
        expect(currency.exchangeRate).not.toHaveBeenCalled();
        expectNoWrites();
    });

    it('shows the exchange rate when there are USD items', () => {
        items = [item(1, { custitem_moneda_cotizacion: 2 })];
        preview([{ id: '24', shown: '19.5', next: '19.8' }]);
        expect(notice().message).toContain('Tipo de cambio usado: 18');
    });

    it('lists every invalid row and keeps what the user wrote', () => {
        preview([
            { id: '24', shown: '19.5', next: '30' },
            { id: '25', shown: '100', next: '<b>' }
        ]);
        expect(notice().type).toBe('ERROR');
        expect(notice().message.split('<br>')).toHaveLength(2);
        expect(notice().message).not.toContain('<2');
        expect(cells('custpage_families').map((row) => row.fam_next)).toEqual(['30', '&lt;b&gt;']);
        expect(stored).toEqual({});
        expectNoWrites();
    });

    it('takes the limits from the script parameters', () => {
        runtime.getCurrentScript.mockReturnValue({
            getParameter: ({ name }) => (name === 'custscript_sads_pu_max_price_pct' ? 1 : null)
        });
        preview([{ id: '24', shown: '19.5', next: '19.8' }]);
        expect(notice().message).toContain('supera 1%');
    });
});

describe('SADS_SL_price_update: confirm', () => {
    const LINES = [
        { id: '24', shown: '19.5', next: '19.8' },
        { id: '25', shown: '100', next: '101' }
    ];

    it('saves each family, creates its record and starts the processor once', () => {
        preview(LINES);
        confirm();

        expect(record.submitFields.mock.calls.map(([call]) => [call.type, call.id, call.values])).toEqual([
            ['customrecord_pfp_famprecios', 24, { custrecord_drt_ci_f_precio: 19.8 }],
            ['customrecord_pfp_famprecios', 25, { custrecord_drt_ci_f_precio: 101 }]
        ]);
        expect(saves[0]).toEqual({
            status: STATUS.QUEUED,
            origin: 2,
            family: JSON.stringify({ type: 'price', id: 24, old: 19.5, new: 19.8, at: NOW }),
            items: '',
            requested_by: 3
        });
        expect(saves).toHaveLength(2);
        expect(submit).toHaveBeenCalledTimes(1);
        expect(redirect.toSuitelet).toHaveBeenCalledWith(
            expect.objectContaining({ parameters: { type: 'price', entry: '70,71', started: 'T' } })
        );
    });

    it('writes the margin on the Margin Family', () => {
        families = [{ id: 85, name: 'M', familyvalue: 25 }];
        preview([{ id: '85', shown: '25', next: '30' }], 'margin');
        confirm();
        expect(record.submitFields).toHaveBeenCalledWith({
            type: 'customrecord_pfp_fammargenes_',
            id: 85,
            values: { custrecord_drt_ci_m_margen: 30 }
        });
    });

    it('rejects a confirmation without preview and a second confirmation', () => {
        send('POST', { custpage_action: 'confirm' });
        expect(notice().type).toBe('ERROR');
        expectNoWrites();

        preview(LINES);
        const token = fields.custpage_token.defaultValue;
        confirm();
        send('POST', { custpage_action: 'confirm', custpage_token: token });
        expect(notice().type).toBe('ERROR');
        expect(saves).toHaveLength(2);
    });

    it('rejects the preview of another user', () => {
        preview(LINES);
        runtime.getCurrentUser.mockReturnValue({ id: 4 });
        confirm();
        expectNoWrites();
    });

    it('writes nothing when one family moved after the preview', () => {
        preview(LINES);
        families[1].familyvalue = 100.5;
        confirm();
        expect(notice().message).toContain('cambió desde que se mostró');
        expectNoWrites();
    });

    it('writes nothing when one family got an open record after the preview', () => {
        preview(LINES);
        entries = [{ id: 9, statusid: STATUS.WAITING, family: '{"type":"price","id":25}' }];
        confirm();
        expect(notice().message).toContain('en proceso');
        expectNoWrites();
    });

    it('restores the family when its record cannot be created, and queues the others', () => {
        preview(LINES);
        record.create.mockImplementationOnce(() => {
            throw new Error('denied');
        });
        confirm();

        expect(record.submitFields.mock.calls.map(([call]) => Object.values(call.values)[0])).toEqual([19.8, 19.5, 101]);
        expect(notice().message).toContain('se restauró el valor 19.5');
        expect(notice().message).toContain('Registros encolados: 70');
        expect(submit).toHaveBeenCalledTimes(1);
    });

    it('reports a family that could not be restored', () => {
        preview([LINES[0]]);
        record.create.mockImplementationOnce(() => {
            throw new Error('denied');
        });
        record.submitFields.mockImplementationOnce(() => 24).mockImplementationOnce(() => {
            throw new Error('locked');
        });
        confirm();
        expect(notice().message).toContain('SIN actualizar sus artículos');
        expect(task.create).not.toHaveBeenCalled();
    });

    it('creates no record when the family cannot be saved', () => {
        preview([LINES[0]]);
        record.submitFields.mockImplementationOnce(() => {
            throw new Error('INSUFFICIENT_PERMISSION');
        });
        confirm();
        expect(notice().message).toContain('INSUFFICIENT_PERMISSION');
        expect(saves).toHaveLength(0);
    });

    it('keeps the records queued when the processor does not start', () => {
        submit.mockImplementation(() => {
            throw new Error('busy');
        });
        preview([LINES[0]]);
        confirm();
        expect(redirect.toSuitelet).toHaveBeenCalledWith(
            expect.objectContaining({ parameters: { type: 'price', entry: '70', started: 'F' } })
        );
    });
});

describe('SADS_SL_price_update: detail', () => {
    const entry = (id, detail) => ({
        id,
        statusname: 'Succeeded',
        family: '{"type":"price","id":25,"old":98,"new":100}',
        processed: 3,
        updated: 0,
        skipped: 3,
        failed: 0,
        detail
    });
    const lines = (count) => Array.from({ length: count }, (unused, index) => `SKIPPED ${index + 1}: INACTIVE`).join('\n');
    const detailQueries = () =>
        query.runSuiteQLPaged.mock.calls.filter(([call]) => call.query.includes('WHERE id = ?'));

    it('links only the long details, without escaping the URL', () => {
        entries = [entry(2, lines(6)), entry(1, lines(5))];
        send('GET', {});

        const [long, short] = cells('custpage_entries');
        expect(long.detail).toBe(lines(5));
        expect(long.full).toBe('/suitelet?script=1&deploy=1&detail=2');
        expect(short.detail).toBe(lines(5));
        expect(short).not.toHaveProperty('full');
        const { addField } = sublists.custpage_entries;
        const index = addField.mock.calls.findIndex(([field]) => field.id === 'custpage_full');
        expect(addField.mock.calls[index][0]).toEqual({ id: 'custpage_full', type: 'URL', label: 'Detalle completo' });
        expect(addField.mock.results[index].value.linkText).toBe('Ver detalle');
    });

    it('lists the newest record first by numeric ID', () => {
        entries = [entry(9, ''), entry(10, ''), entry(2, '')];
        send('GET', {});

        expect(cells('custpage_entries').map((row) => row.id)).toEqual(['10', '9', '2']);
        expect(entries.map((row) => row.id)).toEqual([9, 10, 2]);
    });

    it('shows one record with its full detail escaped', () => {
        entries = [entry(7, `<script>&\n${lines(8)}`)];
        send('GET', { detail: '7' });

        expect(serverWidget.createForm).toHaveBeenCalledWith({ title: 'Detalle del registro 7' });
        const html = fields.custpage_full_detail.defaultValue;
        expect(html).toContain('white-space:pre-wrap');
        expect(html).toContain(`&lt;script&gt;&amp;\n${lines(8)}</pre>`);
        expect(html).toContain('<b>Estado:</b> Succeeded');
        expect(html).toContain('<b>Familia:</b> Familia de precio 25: 98 a 100');
        expect(html).toContain('<b>Actualizados:</b> 0');
        expect(form.addButton).toHaveBeenCalledWith({ id: 'custpage_back', label: 'Regresar', functionName: 'goToList' });
        expect(fields.custpage_url.defaultValue).toBe('/suitelet?script=1&deploy=1');
        expectNoWrites();
    });

    it.each(['', '0', '-1', '1.5', '7 OR 1=1'])('rejects the ID %p without reading a record', (detail) => {
        send('GET', { detail });

        expect(notice().type).toBe('ERROR');
        expect(notice().message).toContain('no es válido');
        expect(sublists.custpage_families).toBeDefined();
        expect(detailQueries()).toHaveLength(0);
    });

    it('shows the edit screen with a notice when the record does not exist', () => {
        send('GET', { detail: '99' });

        expect(notice().message).toContain('El registro 99 no existe');
        expect(sublists.custpage_families).toBeDefined();
    });
});

const retryEntry = (values) => ({
    id: 7,
    statusid: STATUS.PARTIAL,
    statusname: 'Partial',
    originname: 'Suitelet',
    original: null,
    family: '{"type":"price","id":25,"old":98,"new":100,"at":"2026-12-28T10:00:00.000Z"}',
    items: null,
    processed: 3,
    updated: 1,
    skipped: 0,
    failed: 2,
    detail: 'FAILED total 2 | MISMATCH level1 2\nFAILED 11: MISMATCH level1\nFAILED 12: MISMATCH level1',
    ...values
});

describe('SADS_SL_price_update: retry button and link', () => {
    it.each([STATUS.PARTIAL, STATUS.FAILED])('shows the button for status %p', (statusid) => {
        entries = [retryEntry({ statusid })];
        send('GET', { detail: '7' });

        expect(form.addSubmitButton).toHaveBeenCalledWith({ label: 'Reintentar' });
        expect(fields.custpage_action.defaultValue).toBe('retry');
        expect(fields.custpage_entry.defaultValue).toBe('7');
        expect(form.addButton).toHaveBeenCalledWith({ id: 'custpage_back', label: 'Regresar', functionName: 'goToList' });
        expectNoWrites();
    });

    it.each([STATUS.QUEUED, STATUS.RUNNING, STATUS.WAITING, STATUS.SUCCEEDED])(
        'shows no button for status %p',
        (statusid) => {
            entries = [retryEntry({ statusid })];
            send('GET', { detail: '7' });

            expect(form.addSubmitButton).not.toHaveBeenCalled();
            expect(fields.custpage_entry).toBeUndefined();
        }
    );

    it('shows the retry instead of the button when the record was already retried', () => {
        entries = [retryEntry(), retryEntry({ id: 8, original: 7, originname: 'Retry' })];
        send('GET', { detail: '7' });

        expect(form.addSubmitButton).not.toHaveBeenCalled();
        expect(fields.custpage_full_detail.defaultValue).toContain('<b>Reintento:</b> 8');
    });

    it('always links the Partial and Failed records and shows origin and original', () => {
        entries = [
            retryEntry({ id: 9, statusid: STATUS.FAILED, originname: 'Retry', original: 7, detail: null }),
            retryEntry({ id: 8, detail: 'FAILED 11: NOT_FOUND' }),
            retryEntry({ id: 7, statusid: STATUS.SUCCEEDED, detail: null })
        ];
        send('GET', {});

        const [failed, partial, succeeded] = cells('custpage_entries');
        expect(failed).toMatchObject({ originname: 'Retry', original: '7', full: '/suitelet?script=1&deploy=1&detail=9' });
        expect(partial.full).toBe('/suitelet?script=1&deploy=1&detail=8');
        expect(succeeded).not.toHaveProperty('full');
        const labels = sublists.custpage_entries.addField.mock.calls.map(([field]) => field.label);
        expect(labels).toEqual(expect.arrayContaining(['Origen', 'Original']));
    });
});

describe('SADS_SL_price_update: retry', () => {
    const retry = (id = '7') => send('POST', { custpage_action: 'retry', custpage_entry: id });
    const items = () => JSON.parse(saves[0].items);

    const truncated = [
        'FAILED total 3 | NOT_FOUND 3',
        'FAILED 11: NOT_FOUND',
        'Complete list: file 500',
        'SKIPPED total 9 | INACTIVE 9',
        'SKIPPED 90: INACTIVE',
        'Complete list: file 600'
    ].join('\n');
    const csv = (ids) => `internalid,status,reason\n${ids.map((id) => `${id},FAILED,NOT_FOUND`).join('\n')}\n`;

    beforeEach(() => {
        file.load.mockReturnValue({ getContents: () => csv([11, 12, 13]) });
    });

    it('creates a record with the failed items, linked to the original, and starts the processor', () => {
        entries = [retryEntry()];
        retry();

        expect(saves).toEqual([
            {
                status: STATUS.QUEUED,
                origin: 3,
                family: '{"type":"price","id":25}',
                items: '[11,12]',
                requested_by: 3,
                original: 7
            }
        ]);
        expect(file.load).not.toHaveBeenCalled();
        expect(record.submitFields).not.toHaveBeenCalled();
        expect(submit).toHaveBeenCalledTimes(1);
        expect(redirect.toSuitelet).toHaveBeenCalledWith(
            expect.objectContaining({ parameters: { type: 'price', entry: '70', started: 'T' } })
        );
    });

    it('redirects with the margin type and reports a processor that did not start', () => {
        entries = [retryEntry({ family: '{"type":"margin","id":85}' })];
        submit.mockImplementation(() => {
            throw new Error('busy');
        });
        retry();

        expect(redirect.toSuitelet).toHaveBeenCalledWith(
            expect.objectContaining({ parameters: { type: 'margin', entry: '70', started: 'F' } })
        );
    });

    it('reads the complete list of the FAILED section, not the one of the SKIPPED section', () => {
        entries = [retryEntry({ failed: 3, detail: truncated })];
        retry();

        expect(file.load.mock.calls).toEqual([[{ id: '500' }]]);
        expect(items()).toEqual([11, 12, 13]);
    });

    it.each([
        ['the file has fewer items', truncated, [11, 12]],
        ['the file has repeated items', truncated, [11, 12, 12]],
        ['only the SKIPPED section has a file', 'FAILED 11: NOT_FOUND\nSKIPPED 9: INACTIVE\nComplete list: file 600', [11, 12, 13]],
        ['there is no file', 'FAILED total 3 | NOT_FOUND 3\nFAILED 11: NOT_FOUND', [11, 12, 13]]
    ])('rejects a partial list when %s', (unused, detail, ids) => {
        file.load.mockReturnValue({ getContents: () => csv(ids) });
        entries = [retryEntry({ failed: 3, detail })];
        retry();

        expect(notice().title).toBe('No se creó el reintento');
        expect(notice().message).toContain('lista completa');
        expectNoWrites();
    });

    it.each([
        ['[1486,1512]', '[1486,1512]'],
        [null, '']
    ])('takes the items %p of a record that failed before comparing', (original, expected) => {
        entries = [retryEntry({ statusid: STATUS.FAILED, failed: null, items: original, detail: 'Import failed' })];
        retry();

        expect(saves[0].items).toBe(expected);
    });

    it.each([
        ['the record does not exist', [], '7', 'no existe'],
        ['the ID is not valid', [retryEntry()], '7 OR 1=1', 'no es válido'],
        ['the record succeeded', [retryEntry({ statusid: STATUS.SUCCEEDED })], '7', 'Partial o Failed'],
        ['it was already retried', [retryEntry(), retryEntry({ id: 8, original: 7 })], '7', 'ya se reintentó'],
        ['the family is missing', [retryEntry({ family: null })], '7', 'familia válida'],
        ['the family is not valid', [retryEntry({ family: '{"type":"x","id":25}' })], '7', 'familia válida'],
        ['a Partial record has no failures', [retryEntry({ failed: 0 })], '7', 'no tiene artículos fallidos'],
        ['the item list is not valid', [retryEntry({ statusid: STATUS.FAILED, failed: 0, items: '[1,' })], '7', 'no es válida'],
        ...[STATUS.QUEUED, STATUS.RUNNING, STATUS.WAITING].map((statusid) => [
            `the family has a record with status ${statusid}`,
            [retryEntry(), retryEntry({ id: 8, statusid })],
            '7',
            'en proceso'
        ])
    ])('rejects without writing when %s', (unused, list, id, reason) => {
        entries = list;
        retry(id);

        expect(notice().title).toBe('No se creó el reintento');
        expect(notice().message).toContain(reason);
        expect(saves).toHaveLength(0);
        expect(redirect.toSuitelet).not.toHaveBeenCalled();
        expectNoWrites();
    });

    it('shows and logs the error when the record cannot be created', () => {
        entries = [retryEntry()];
        record.create.mockImplementationOnce(() => {
            throw new Error('denied');
        });
        retry();

        expect(notice().message).toContain('denied');
        expect(log.error).toHaveBeenCalledWith('Retry not created', { original: 7, message: 'denied' });
        expect(task.create).not.toHaveBeenCalled();
    });

    it('shows the error when the list file cannot be read', () => {
        file.load.mockImplementation(() => {
            throw new Error('RCRD_DSNT_EXIST');
        });
        entries = [retryEntry({ failed: 3, detail: truncated })];
        retry();

        expect(notice().message).toContain('RCRD_DSNT_EXIST');
        expectNoWrites();
    });
});

describe('SADS_SL_price_update: new family', () => {
    const PRICE = { custpage_new_name: '  Fam   Nueva ', custpage_new_price: '1,250.50', custpage_new_spot: '1300', custpage_new_unit: '2' };
    const MARGIN = { custpage_new_name: 'FAM 024', custpage_new_margin: '30.5' };
    const create = (type, values) =>
        send('POST', { custpage_action: 'create', custpage_new_type: type, ...values });
    const options = () => fields.custpage_new_unit.addSelectOption.mock.calls.map(([option]) => option);

    const expectNothingStarted = () => {
        expect(record.submitFields).not.toHaveBeenCalled();
        expect(task.create).not.toHaveBeenCalled();
    };

    it('has the button on the edit page', () => {
        send('GET', {});

        expect(form.addButton).toHaveBeenCalledWith({ id: 'custpage_new', label: 'Nueva familia', functionName: 'newFamily' });
    });

    it('shows the price form with the active quote units, without writing', () => {
        send('GET', { new: 'price' });

        expect(serverWidget.createForm).toHaveBeenCalledWith({ title: 'Nueva familia de precio' });
        ['name', 'price', 'spot', 'unit'].forEach((key) => expect(fields[`custpage_new_${key}`].isMandatory).toBe(true));
        expect(fields.custpage_new_margin).toBeUndefined();
        expect(options().map(({ value, text }) => [value, text])).toEqual([['', ''], ['1', 'KG'], ['2', 'TON']]);
        const [{ query: statement }] = query.runSuiteQLPaged.mock.calls[0];
        expect(statement).toContain("isinactive = 'F' ORDER BY id");
        expect(fields.custpage_action.defaultValue).toBe('create');
        expect(fields.custpage_new_type.defaultValue).toBe('price');
        expect(fields.custpage_url.defaultValue).toBe('/suitelet?script=1&deploy=1');
        expect(form.addSubmitButton).toHaveBeenCalledWith({ label: 'Crear familia' });
        expect(form.addButton).toHaveBeenCalledWith({ id: 'custpage_back', label: 'Regresar', functionName: 'goToList' });
        expect(form.addPageInitMessage).not.toHaveBeenCalled();
        expectNoWrites();
    });

    it('shows the margin form', () => {
        send('GET', { new: 'margin' });

        expect(serverWidget.createForm).toHaveBeenCalledWith({ title: 'Nueva familia de margen' });
        expect(fields.custpage_new_name.isMandatory).toBe(true);
        expect(fields.custpage_new_margin.isMandatory).toBe(true);
        expect(fields.custpage_new_price).toBeUndefined();
        expect(fields.custpage_new_type.defaultValue).toBe('margin');
    });

    it('gives priority to the detail', () => {
        send('GET', { detail: '99', new: 'price' });

        expect(notice().message).toContain('El registro 99 no existe');
        expect(fields.custpage_new_name).toBeUndefined();
    });

    it.each([
        [
            'price',
            PRICE,
            'customrecord_pfp_famprecios',
            {
                name: 'Fam Nueva',
                custrecord_drt_ci_f_precio: 1250.5,
                custrecord_drt_ci_f_precio_spot: 1300,
                custrecord_alm_unidaddecotizacion_fam: 2
            }
        ],
        // The name exists only as a Price Family here.
        ['margin', MARGIN, 'customrecord_pfp_fammargenes_', { name: 'FAM 024', custrecord_drt_ci_m_margen: 30.5 }]
    ])('creates a %s family and redirects to the list', (type, values, recordType, expected) => {
        if (type === 'margin') {
            query.runSuiteQLPaged.mockImplementation(({ query: statement }) =>
                paged(statement.includes('customrecord_pfp_famprecios') ? families : [])
            );
        }
        create(type, values);

        expect(record.create.mock.calls).toEqual([[{ type: recordType }]]);
        expect(saves).toEqual([expected]);
        expect(log.audit).toHaveBeenCalledWith('Family created', expect.objectContaining({ type, id: 70 }));
        expect(redirect.toSuitelet).toHaveBeenCalledWith(
            expect.objectContaining({ parameters: { type, created: 70 } })
        );
        expectNothingStarted();
    });

    it.each([
        ['price', { ...PRICE, custpage_new_name: ' fam  024 ' }, 'Ya existe'],
        ['price', { ...PRICE, custpage_new_name: '' }, 'nombre es obligatorio'],
        ['price', { ...PRICE, custpage_new_price: '0' }, 'precio base debe ser mayor'],
        ['price', { ...PRICE, custpage_new_spot: '1.005' }, 'precio spot admite'],
        ['price', { ...PRICE, custpage_new_unit: '9' }, 'no es válida'],
        ['margin', { custpage_new_name: 'M', custpage_new_margin: '100' }, 'menor que 100']
    ])('rejects a %s family without writing and keeps the values (%#)', (type, values, reason) => {
        create(type, values);

        expect(notice().type).toBe('ERROR');
        expect(notice().title).toBe('No se creó la familia');
        expect(notice().message).toContain(reason);
        Object.keys(values)
            .filter((id) => id !== 'custpage_new_unit')
            .forEach((id) => expect(fields[id].defaultValue).toBe(values[id]));
        if (values.custpage_new_unit === '2') {
            expect(options().filter(({ isSelected }) => isSelected).map(({ value }) => value)).toEqual(['2']);
        }
        expect(redirect.toSuitelet).not.toHaveBeenCalled();
        expectNoWrites();
    });

    it('escapes the typed name in the error notice', () => {
        families = [{ id: 1, name: '<b>', familyvalue: 1 }];
        create('price', { ...PRICE, custpage_new_name: '<b>' });

        expect(notice().message).toContain('&lt;b&gt;');
        expect(notice().message).not.toContain('<b>');
    });

    it('shows and logs the error when the save fails', () => {
        record.create.mockImplementationOnce(() => ({
            setValue: jest.fn(),
            save: () => {
                throw new Error('denied');
            }
        }));
        create('price', PRICE);

        expect(notice().title).toBe('No se creó la familia');
        expect(notice().message).toContain('denied');
        expect(log.error).toHaveBeenCalledWith('Family not created', { type: 'price', message: 'denied' });
        expect(fields.custpage_new_name.defaultValue).toBe(PRICE.custpage_new_name);
        expect(fields.custpage_new_price.defaultValue).toBe(PRICE.custpage_new_price);
        expect(redirect.toSuitelet).not.toHaveBeenCalled();
        expectNothingStarted();
    });

    it('confirms the creation on the list', () => {
        send('GET', { type: 'margin', created: '70' });

        expect(notice()).toEqual({ type: 'CONFIRMATION', title: 'Familia creada', message: 'ID: 70.' });
    });

    it.each(['', '0', '-1', '7x', '<b>'])('shows no confirmation for the ID %p', (created) => {
        send('GET', { created });

        expect(form.addPageInitMessage).not.toHaveBeenCalled();
    });
});
