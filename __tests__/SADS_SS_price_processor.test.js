import query from 'N/query';
import record from 'N/record';
import file from 'N/file';
import task from 'N/task';
import currency from 'N/currency';
import runtime from 'N/runtime';
import entry from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_SS_price_processor';

jest.mock('N/query');
jest.mock('N/record');
jest.mock('N/file');
jest.mock('N/task');
jest.mock('N/currency');
jest.mock('N/runtime');
jest.mock('N/log');

const STATUS = ['queued', 'running', 'waiting', 'succeeded', 'failed', 'partial'].map((name, index) => ({
    id: index + 1,
    scriptid: `VAL_SADS_PU_${name.toUpperCase()}`
}));
const ITEM = {
    id: 10,
    isinactive: 'F',
    custitem_pfp_famprecios_: 1,
    custitem_pfp_fammargenes_: 2,
    custitem_moneda_cotizacion: 2,
    custitem_alm_articulo_conversionunidad: 1,
    custitem_drt_ci_precio_teorico: 1,
    quote: 10,
    margin: 20
};

let entries;
let items;
let backRows;

const paged = (rows) => ({
    pageRanges: [{ index: 0 }],
    fetch: () => ({ data: { asMappedResults: () => rows } })
});

const lastValues = () => record.submitFields.mock.calls[record.submitFields.mock.calls.length - 1][0].values;

beforeEach(() => {
    jest.clearAllMocks();
    entries = {};
    items = [ITEM];
    backRows = [];
    query.runSuiteQLPaged.mockImplementation(({ query: statement, params }) => {
        if (statement.includes('customlist_sads_pu_status')) {
            return paged(STATUS);
        }
        if (statement.includes('FROM customrecord_sads_price_update')) {
            const name = STATUS.find((row) => row.id === params[0]).scriptid.replace('VAL_SADS_PU_', '').toLowerCase();
            return paged(entries[name] ? [entries[name]] : []);
        }
        return paged(statement.includes('p1.price') ? backRows : items);
    });
    record.submitFields.mockImplementation(({ values }) => {
        // Once a record leaves a state it is no longer found in it.
        if (values.custrecord_sads_pu_status !== undefined) {
            entries = {};
        }
    });
    file.Type = { CSV: 'CSV' };
    file.load.mockReturnValue({ folder: 5, getContents: () => 'internalid,custitem11\n10,15.00\n' });
    file.create.mockReturnValue({ save: () => 900 });
    task.TaskType = { CSV_IMPORT: 'CSV_IMPORT', SCHEDULED_SCRIPT: 'SCHEDULED_SCRIPT' };
    task.create.mockReturnValue({ submit: jest.fn(() => 'TASK-1') });
    task.checkStatus.mockReturnValue({ status: 'COMPLETE' });
    currency.exchangeRate.mockReturnValue(20);
    runtime.getCurrentScript.mockReturnValue({
        id: 'customscript_x',
        deploymentId: 'customdeploy_x',
        getRemainingUsage: () => 9000
    });
});

describe('SADS_SS_price_processor', () => {
    it('submits the queued record and leaves it waiting', () => {
        entries.queued = { id: 7, originname: 'Suitelet', family: '{"type":"margin","id":2}' };

        entry.execute();

        expect(currency.exchangeRate).toHaveBeenCalledWith({ source: 'USD', target: 'MXN' });
        expect(file.create.mock.calls[0][0]).toEqual(expect.objectContaining({ name: 'sads_prices_7.csv', folder: 5 }));
        expect(lastValues()).toEqual(expect.objectContaining({
            custrecord_sads_pu_status: 3,
            custrecord_sads_pu_task_id: 'TASK-1',
            custrecord_sads_pu_processed: 1,
            custrecord_sads_pu_rate: 20
        }));
    });

    it('finishes without an import when every item is skipped', () => {
        entries.queued = { id: 7, originname: 'Suitelet', family: '{"type":"price","id":1}' };
        items = [{ ...ITEM, isinactive: 'T' }];

        entry.execute();

        expect(task.create).not.toHaveBeenCalled();
        expect(lastValues()).toEqual(expect.objectContaining({
            custrecord_sads_pu_status: 4,
            custrecord_sads_pu_skipped: 1,
            custrecord_sads_pu_detail: 'SKIPPED 10: INACTIVE'
        }));
    });

    it('marks the record failed when the family is not valid', () => {
        entries.queued = { id: 7, originname: 'Suitelet', family: '{"type":"other","id":1}' };

        entry.execute();

        expect(lastValues().custrecord_sads_pu_status).toBe(5);
    });

    it('reschedules and changes nothing while the import runs', () => {
        entries.waiting = { id: 7, originname: 'Suitelet', taskid: 'TASK-1', csvfile: '900' };
        task.checkStatus.mockReturnValue({ status: 'PROCESSING' });

        entry.execute();

        expect(record.submitFields).not.toHaveBeenCalled();
        expect(task.create).toHaveBeenCalledWith(expect.objectContaining({ taskType: 'SCHEDULED_SCRIPT' }));
    });

    it('reports the read-back differences of a finished import', () => {
        entries.waiting = { id: 7, originname: 'Suitelet', taskid: 'TASK-1', csvfile: '900', detail: 'SKIPPED 11: INACTIVE' };
        backRows = [{ id: 10, finalprice: 14 }];

        entry.execute();

        expect(lastValues()).toEqual(expect.objectContaining({
            custrecord_sads_pu_status: 5,
            custrecord_sads_pu_failed: 1
        }));
        expect(lastValues().custrecord_sads_pu_detail).toContain('SKIPPED 11: INACTIVE\nFAILED 10: MISMATCH');
    });

    it('fails a record left running by an interrupted execution', () => {
        entries.running = { id: 6, originname: 'Suitelet' };

        entry.execute();

        expect(record.submitFields).toHaveBeenCalledWith(expect.objectContaining({ id: 6 }));
        expect(lastValues().custrecord_sads_pu_status).toBe(5);
    });

    it('rejects a queued record with an unapproved origin', () => {
        entries.queued = { id: 7, originname: 'Manual UI', family: '{"type":"price","id":1}' };

        entry.execute();

        expect(lastValues()).toEqual(expect.objectContaining({
            custrecord_sads_pu_status: 5,
            custrecord_sads_pu_detail: 'UNSUPPORTED_ORIGIN: Manual UI'
        }));
        expect(task.create).not.toHaveBeenCalledWith(expect.objectContaining({ taskType: 'CSV_IMPORT' }));
    });
});
