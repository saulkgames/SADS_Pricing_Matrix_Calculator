import runtime from 'N/runtime';
import file from 'N/file';
import query from 'N/query';
import task from 'N/task';
import log from 'N/log';
import search from 'N/search';
import entry from 'SuiteScripts/SADS_Pricing_Matrix_Spike/SADS_SS_gate_probe';

jest.mock('N/runtime');
jest.mock('N/file');
jest.mock('N/query');
jest.mock('N/task');
jest.mock('N/log');
jest.mock('N/search');

const ITEM_ROWS = [
    {
        id: 1486,
        quote: 12.5,
        margin: 25,
        finalprice: 336.5,
        cargos: 245.67,
        level1: 336.5,
        level6: 265.32,
        pricefamily: 24,
        marginfamily: 85
    },
    {
        id: 1512,
        quote: 20.25,
        margin: 27,
        finalprice: 801.75,
        cargos: 585.17,
        level1: 801.75,
        level6: 631.98,
        pricefamily: 24,
        marginfamily: 85
    }
];

const BASE = {
    custscript_sads_gate_item_ids: '1486,1512',
    custscript_sads_gate_out_folder: '1124946',
    custscript_sads_gate_import_id: 'custimport_sads_prices_update',
    custscript_sads_gate_delta: '0.01'
};

let savedFiles;
let importTask;

const setParameters = (parameters) => {
    runtime.getCurrentScript.mockReturnValue({
        getParameter: ({ name }) => parameters[name]
    });
};

const mockSearch = (rows) => {
    search.create.mockReturnValue({
        run: () => ({
            each: (callback) => {
                rows.forEach((row) => callback(row));
            }
        })
    });
};

beforeEach(() => {
    jest.clearAllMocks();
    savedFiles = [];
    importTask = { submit: jest.fn(() => 'TASK-GATE') };
    file.Type = { CSV: 'CSV', PLAINTEXT: 'PLAINTEXT' };
    file.create.mockImplementation((options) => {
        savedFiles.push(options);
        return { save: () => 9000 + savedFiles.length };
    });
    file.load.mockImplementation(({ id }) => {
        if (id === 9002) {
            return {
                getContents: () => JSON.stringify({
                    taskId: 'TASK-GATE',
                    itemIds: [1486, 1512],
                    written: [
                        { id: '1486', quote: 12.51, margin: 25.01 },
                        { id: '1512', quote: 20.26, margin: 27.01 }
                    ]
                })
            };
        }
        return { getContents: () => 'ue-log' };
    });
    query.runSuiteQL.mockImplementation(({ query: statement }) => {
        if (statement.includes('FROM item ')) {
            return { asMappedResults: () => ITEM_ROWS };
        }
        if (statement.includes('customrecord_pfp_famprecios')) {
            return { asMappedResults: () => [{ id: 24, sourcequote: 12.5 }] };
        }
        if (statement.includes('customrecord_pfp_fammargenes_')) {
            return { asMappedResults: () => [{ id: 85, sourcemargin: 27 }] };
        }
        if (statement.includes('systemnote')) {
            return { asMappedResults: () => [{ recordid: 1486, field: 'CUSTITEM11', context: 'CSVIMPORT' }] };
        }
        return { asMappedResults: () => [] };
    });
    task.create.mockReturnValue(importTask);
    task.TaskType = { CSV_IMPORT: 'CSV_IMPORT' };
    task.checkStatus.mockReturnValue({ status: 'PENDING', getPercentageCompleted: () => 0 });
    mockSearch([]);
});

describe('SADS_SS_gate_probe.execute', () => {
    it('dry run saves the CSV and does not start the import', () => {
        setParameters(BASE);

        entry.execute();

        expect(savedFiles[0].fileType).toBe('CSV');
        expect(savedFiles[0].contents).toContain('1486,12.51,25.01');
        expect(savedFiles[1].contents).toContain('"phase":"prepared"');
        expect(task.create).not.toHaveBeenCalled();
        expect(log.audit).toHaveBeenCalledWith('Dry run', expect.objectContaining({ csvFileId: 9001 }));
    });

    it('submit starts the saved import and stores the task status dump', () => {
        setParameters({ ...BASE, custscript_sads_gate_submit: true });

        entry.execute();

        expect(task.create).toHaveBeenCalledWith({ taskType: 'CSV_IMPORT' });
        expect(importTask.mappingId).toBe('custimport_sads_prices_update');
        expect(importTask.importFile).toEqual({ getContents: expect.any(Function) });
        const evidence = JSON.parse(savedFiles[1].contents);
        expect(evidence.phase).toBe('submitted');
        expect(evidence.taskId).toBe('TASK-GATE');
        expect(evidence.statusAtSubmit.fields.status).toBe('PENDING');
        expect(evidence.statusAtSubmit.methods.getPercentageCompleted).toBe(0);
        expect(evidence.familySource['1486'].sourceQuote).toBe(12.5);
    });

    it('inspect reads the evidence file back and does not submit', () => {
        setParameters({ ...BASE, custscript_sads_gate_evidence: 9002 });
        query.runSuiteQL.mockImplementation(({ query: statement }) => {
            if (statement.includes('FROM item ')) {
                return {
                    asMappedResults: () => ITEM_ROWS.map((row) => ({
                        ...row,
                        quote: row.id === 1486 ? 12.51 : 20.26,
                        margin: row.id === 1486 ? 25.01 : 27.01
                    }))
                };
            }
            if (statement.includes('systemnote')) {
                return { asMappedResults: () => [{ recordid: 1486, field: 'CUSTITEM11', context: 'CSVIMPORT' }] };
            }
            return { asMappedResults: () => [] };
        });
        mockSearch([
            {
                getValue: ({ name }) => (name === 'name' ? 'sads_gate_ue_log.txt' : name === 'url' ? '/url' : 77)
            }
        ]);

        entry.execute();

        expect(task.create).not.toHaveBeenCalled();
        expect(task.checkStatus).toHaveBeenCalledWith({ taskId: 'TASK-GATE' });
        const report = JSON.parse(savedFiles[0].contents);
        expect(report.readBack[0].sourcingKeptWrite).toBe(true);
        expect(report.notes.withContext).toBe(true);
        expect(log.audit).toHaveBeenCalledWith('Gate inspect', expect.objectContaining({ taskId: 'TASK-GATE' }));
    });
});
