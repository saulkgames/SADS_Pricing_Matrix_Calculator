import runtime from 'N/runtime';
import file from 'N/file';
import query from 'N/query';
import task from 'N/task';
import log from 'N/log';
import entry from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/spike/SADS_SS_spike_csv_import';

jest.mock('N/runtime');
jest.mock('N/file');
jest.mock('N/query');
jest.mock('N/task');
jest.mock('N/log');

const SAMPLE = JSON.stringify([
    { id: 1486, precio_final_almacenado: 336.25, precio_sin_margen_almacenado: 245.42 },
    { id: 1512, precio_final_almacenado: 801.5, precio_sin_margen_almacenado: 584.92 },
    { id: 1541, precio_final_almacenado: 100, precio_sin_margen_almacenado: 80 }
]);

let usage;
let savedCsv;
let importTask;

const setParameters = (parameters) => {
    runtime.getCurrentScript.mockReturnValue({
        getParameter: ({ name }) => parameters[name],
        getRemainingUsage: () => usage.shift()
    });
};

const BASE_PARAMETERS = {
    custscript_sads_spike_sample_file: '777',
    custscript_sads_spike_out_folder: '55'
};

beforeEach(() => {
    jest.clearAllMocks();
    usage = [10000, 9900];
    savedCsv = null;
    importTask = { submit: jest.fn(() => 'TASK1') };
    file.load.mockReturnValue({ getContents: () => SAMPLE, folder: 4242 });
    file.create.mockImplementation((options) => {
        savedCsv = options;
        return { save: () => 888 };
    });
    query.runSuiteQL.mockReturnValue({
        asMappedResults: () => [
            { id: 1486, quote: 12.5, margin: 25 },
            { id: 1512, quote: '20.25', margin: '27' },
            { id: 1541, quote: null, margin: 25 }
        ]
    });
    task.create.mockReturnValue(importTask);
    task.checkStatus.mockReturnValue({ status: 'PENDING' });
});

describe('SADS_SS_spike_csv_import.execute', () => {
    it('dry run: saves the CSV in the folder and never starts the import', () => {
        setParameters(BASE_PARAMETERS);

        entry.execute();

        expect(savedCsv.folder).toBe('55');
        const lines = savedCsv.contents.split('\n');
        expect(lines[1]).toBe('1486,12.5,25,245.67,336.50,0,MXN,1,336.50,0,MXN,6,265.32');
        expect(lines[2]).toBe('1512,20.25,27,585.17,801.75,0,MXN,1,801.75,0,MXN,6,631.98');
        expect(lines).toHaveLength(4);
        expect(task.create).not.toHaveBeenCalled();
    });

    it('rejects an item whose quote is empty and reports it in the log', () => {
        setParameters(BASE_PARAMETERS);

        entry.execute();

        const built = log.audit.mock.calls.find(([title]) => title === 'CSV built')[1];
        expect(built.accepted).toBe(2);
        expect(built.rejected).toEqual([{ id: '1541', errors: ['BAD_QUOTE'] }]);
    });

    it('queries the quote of every sample item with SuiteQL', () => {
        setParameters(BASE_PARAMETERS);

        entry.execute();

        expect(query.runSuiteQL).toHaveBeenCalledTimes(1);
        const statement = query.runSuiteQL.mock.calls[0][0].query;
        expect(statement).toContain('WHERE id IN (1486,1512,1541)');
        expect(statement).toContain('custitem_drt_ci_margen_para_venta AS margin');
    });

    it('submit checked: starts the saved import with the generated file and logs task, status and usage', () => {
        setParameters({ ...BASE_PARAMETERS, custscript_sads_spike_submit: true });

        entry.execute();

        expect(task.create).toHaveBeenCalledWith({ taskType: task.TaskType.CSV_IMPORT });
        expect(importTask.mappingId).toBe('custimport_sads_prices_update');
        expect(file.load).toHaveBeenLastCalledWith({ id: 888 });
        expect(importTask.submit).toHaveBeenCalledTimes(1);
        const submitted = log.audit.mock.calls.find(([title]) => title === 'Import submitted')[1];
        expect(submitted).toEqual({ csvFileId: 888, taskId: 'TASK1', status: 'PENDING', submitUsage: 100 });
    });

    it('uses the saved import ID of the parameter and injects the failure cases', () => {
        setParameters({
            ...BASE_PARAMETERS,
            custscript_sads_spike_submit: 'T',
            custscript_sads_spike_import_id: 'custimport_other',
            custscript_sads_spike_invalid_ids: '1512, 9999'
        });

        entry.execute();

        expect(importTask.mappingId).toBe('custimport_other');
        expect(savedCsv.contents.split('\n')[2]).toBe('1512,20.25,27,585.17,801.75,0,MXN,1,801.75,0,MXN,99,631.98');
        const built = log.audit.mock.calls.find(([title]) => title === 'CSV built')[1];
        expect(built.injectedInvalid).toEqual(['1512']);
    });

    it('fails before any read when the sample file parameter is empty', () => {
        setParameters({ custscript_sads_spike_out_folder: '55' });
        expect(() => entry.execute()).toThrow('custscript_sads_spike_sample_file is empty');
        expect(file.load).not.toHaveBeenCalled();
    });

    it('saves the CSV next to the sample file when no output folder is given', () => {
        setParameters({ custscript_sads_spike_sample_file: '777' });

        entry.execute();

        expect(savedCsv.folder).toBe(4242);
    });

    it('fails and saves nothing when no row passes validation', () => {
        query.runSuiteQL.mockReturnValue({ asMappedResults: () => [] });
        setParameters({ ...BASE_PARAMETERS, custscript_sads_spike_submit: true });

        expect(() => entry.execute()).toThrow('No row passed validation');
        expect(file.create).not.toHaveBeenCalled();
        expect(task.create).not.toHaveBeenCalled();
    });
});
