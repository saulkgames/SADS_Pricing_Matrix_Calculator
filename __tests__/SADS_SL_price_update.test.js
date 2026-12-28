import serverWidget from 'N/ui/serverWidget';
import message from 'N/ui/message';
import redirect from 'N/redirect';
import runtime from 'N/runtime';
import query from 'N/query';
import record from 'N/record';
import task from 'N/task';
import suitelet from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_SL_price_update';

jest.mock('N/ui/serverWidget');
jest.mock('N/ui/message');
jest.mock('N/redirect');
jest.mock('N/runtime');
jest.mock('N/log');
jest.mock('N/query');
jest.mock('N/record');
jest.mock('N/file');
jest.mock('N/task');
jest.mock('N/currency');

const paged = (rows) => ({
    pageRanges: [{ index: 0 }],
    fetch: () => ({ data: { asMappedResults: () => rows } })
});

let form;
let sublist;
let entry;
let submit;

const post = (parameters) => {
    const response = { writePage: jest.fn() };
    suitelet.onRequest({ request: { method: 'POST', parameters }, response });
    return response;
};

beforeEach(() => {
    jest.clearAllMocks();
    sublist = { addField: jest.fn(), setSublistValue: jest.fn() };
    form = {
        addField: jest.fn(),
        addSubmitButton: jest.fn(),
        addSublist: jest.fn(() => sublist),
        addPageInitMessage: jest.fn()
    };
    entry = { setValue: jest.fn(), save: jest.fn(() => 70) };
    submit = jest.fn(() => 'TASK');
    serverWidget.FieldType = { SELECT: 'SELECT', TEXTAREA: 'TEXTAREA', TEXT: 'TEXT', CHECKBOX: 'CHECKBOX' };
    serverWidget.SublistType = { LIST: 'LIST' };
    serverWidget.createForm.mockReturnValue(form);
    message.Type = { ERROR: 'ERROR', CONFIRMATION: 'CONFIRMATION', WARNING: 'WARNING' };
    task.TaskType = { SCHEDULED_SCRIPT: 'SCHEDULED_SCRIPT' };
    task.create.mockReturnValue({ submit });
    record.create.mockReturnValue(entry);
    runtime.getCurrentUser.mockReturnValue({ id: 3 });
    runtime.getCurrentScript.mockReturnValue({ id: 'customscript_sl', deploymentId: 'customdeploy_sl' });
    query.runSuiteQLPaged.mockImplementation(({ query: statement }) => {
        if (statement.includes('customlist_sads_pu_status')) {
            return paged([{ id: 1, scriptid: 'VAL_SADS_PU_QUEUED' }]);
        }
        if (statement.includes('customlist_sads_pu_origin')) {
            return paged([{ id: 2, scriptid: 'VAL_SADS_PU_SUITELET' }]);
        }
        if (statement.includes('customrecord_sads_price_update')) {
            return paged([{ id: 69, statusname: 'Succeeded', updated: 0, detail: null }]);
        }
        return paged([{ id: 1486 }, { id: 1512 }]);
    });
});

describe('SADS_SL_price_update', () => {
    it('shows the latest records and skips empty cells', () => {
        const response = { writePage: jest.fn() };
        suitelet.onRequest({ request: { method: 'GET', parameters: {} }, response });

        expect(response.writePage).toHaveBeenCalledWith(form);
        expect(sublist.setSublistValue.mock.calls.map(([call]) => [call.id, call.value])).toEqual([
            ['custpage_id', '69'],
            ['custpage_statusname', 'Succeeded'],
            ['custpage_updated', '0']
        ]);
    });

    it('creates the queue record and starts the processor', () => {
        post({ custpage_price_family: '24', custpage_items: '1486,1512' });

        const values = Object.fromEntries(entry.setValue.mock.calls.map(([call]) => [call.fieldId, call.value]));
        expect(values).toEqual({
            custrecord_sads_pu_status: 1,
            custrecord_sads_pu_origin: 2,
            custrecord_sads_pu_family: '{"type":"price","id":24}',
            custrecord_sads_pu_items: '[1486,1512]',
            custrecord_sads_pu_requested_by: 3
        });
        expect(task.create).toHaveBeenCalledWith(expect.objectContaining({
            deploymentId: 'customdeploy_sads_ss_price_processor'
        }));
        expect(redirect.toSuitelet).toHaveBeenCalledWith(expect.objectContaining({
            parameters: { entry: 70, started: 'T' }
        }));
    });

    it('keeps the record queued when the processor does not start', () => {
        submit.mockImplementation(() => {
            throw new Error('busy');
        });

        post({ custpage_price_family: '24', custpage_whole_family: 'T' });

        expect(redirect.toSuitelet).toHaveBeenCalledWith(expect.objectContaining({
            parameters: { entry: 70, started: 'F' }
        }));
    });

    it('shows the reason and creates nothing when the request is not valid', () => {
        const response = post({ custpage_price_family: '24' });

        expect(form.addPageInitMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'ERROR' }));
        expect(response.writePage).toHaveBeenCalled();
        expect(record.create).not.toHaveBeenCalled();
        expect(task.create).not.toHaveBeenCalled();
    });
});
