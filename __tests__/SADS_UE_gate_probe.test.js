import runtime from 'N/runtime';
import log from 'N/log';
import file from 'N/file';
import search from 'N/search';
import entry from 'SuiteScripts/SADS_Pricing_Matrix_Spike/SADS_UE_gate_probe';

jest.mock('N/runtime');
jest.mock('N/log');
jest.mock('N/file');
jest.mock('N/search');

const parameters = {
    custscript_sads_gate_ue_items: '1486,1512',
    custscript_sads_gate_ue_folder: '1124946'
};

beforeEach(() => {
    jest.clearAllMocks();
    runtime.executionContext = 'CSVIMPORT';
    runtime.getCurrentScript.mockReturnValue({
        getParameter: ({ name }) => parameters[name]
    });
    file.Type = { PLAINTEXT: 'PLAINTEXT' };
    file.load.mockReturnValue({ getContents: () => 'old\n' });
    file.create.mockReturnValue({ save: () => 55 });
    search.create.mockReturnValue({
        run: () => ({
            each: (callback) => {
                callback({ getValue: () => 44 });
                return false;
            }
        })
    });
});

describe('SADS_UE_gate_probe', () => {
    it('ignores an item that is not in the gate list', () => {
        entry.beforeSubmit({ newRecord: { id: 999 }, type: 'edit' });

        expect(log.audit).not.toHaveBeenCalled();
        expect(file.create).not.toHaveBeenCalled();
    });

    it('appends a line for a listed item and does not change the record', () => {
        entry.beforeSubmit({ newRecord: { id: 1486 }, type: 'edit' });

        expect(log.audit).toHaveBeenCalledWith('Gate UE ran', expect.stringContaining('CSVIMPORT|beforeSubmit|edit|1486'));
        expect(file.create).toHaveBeenCalledWith(expect.objectContaining({
            name: 'sads_gate_ue_log.txt',
            contents: expect.stringContaining('1486')
        }));
    });

    it('swallows a file error so the item save is not blocked', () => {
        file.create.mockImplementation(() => {
            throw new Error('no permission');
        });

        expect(() => entry.afterSubmit({ newRecord: { id: 1512 }, type: 'edit' })).not.toThrow();
        expect(log.error).toHaveBeenCalledWith('Gate UE log failed', 'no permission');
    });
});
