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
const STATUS = { QUEUED: 1, RUNNING: 2, WAITING: 3, SUCCEEDED: 4 };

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
    serverWidget.FieldType = { SELECT: 'SELECT', TEXTAREA: 'TEXTAREA', TEXT: 'TEXT' };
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
    url.resolveScript.mockReturnValue('/suitelet?script=1&deploy=1');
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
    query.runSuiteQLPaged.mockImplementation(({ query: statement }) => {
        if (statement.includes('customlist_sads_pu_status')) {
            return paged(Object.keys(STATUS).map((name) => ({ id: STATUS[name], scriptid: `VAL_SADS_PU_${name}` })));
        }
        if (statement.includes('customlist_sads_pu_origin')) {
            return paged([{ id: 2, scriptid: 'VAL_SADS_PU_SUITELET' }]);
        }
        if (statement.includes('customrecord_sads_price_update')) {
            return paged(entries);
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
