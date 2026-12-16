import runtime from 'N/runtime';
import record from 'N/record';
import log from 'N/log';
import entry from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/spike/SADS_MR_spike_price';

jest.mock('N/runtime');
jest.mock('N/record');
jest.mock('N/log');

const setParameters = (parameters) => {
    runtime.getCurrentScript.mockReturnValue({
        getParameter: ({ name }) => parameters[name]
    });
};

beforeEach(() => {
    jest.clearAllMocks();
});

describe('SADS_MR_spike_price.getInputData', () => {
    it('returns the parsed item IDs in probe mode', () => {
        setParameters({ custscript_sads_spike_mode: 'probe', custscript_sads_spike_item_ids: '1486, 1512' });
        expect(entry.getInputData()).toEqual(['1486', '1512']);
    });

    it('uses probe mode when the mode parameter is empty', () => {
        setParameters({ custscript_sads_spike_item_ids: '1486' });
        expect(entry.getInputData()).toEqual(['1486']);
    });

    it('refuses any mode other than probe', () => {
        setParameters({ custscript_sads_spike_mode: 'write', custscript_sads_spike_item_ids: '1486' });
        expect(() => entry.getInputData()).toThrow('Unsupported mode "write"');
    });

    it('fails on an empty ID list instead of doing nothing', () => {
        setParameters({ custscript_sads_spike_item_ids: '' });
        expect(() => entry.getInputData()).toThrow('has no item IDs');
    });

    it('fails on tokens that are not item IDs', () => {
        setParameters({ custscript_sads_spike_item_ids: '1486, abc' });
        expect(() => entry.getInputData()).toThrow('Rejected item ID tokens: abc');
    });
});

describe('SADS_MR_spike_price.map', () => {
    it('loads the item, logs the findings and never saves', () => {
        const rec = {
            save: jest.fn(),
            getLineCount: jest.fn(() => {
                throw { name: 'SSS_INVALID_SUBLIST_OPERATION', message: 'invalid sublist' };
            })
        };
        record.load.mockReturnValue(rec);
        const context = { value: '1486', write: jest.fn() };

        entry.map(context);

        expect(record.load).toHaveBeenCalledTimes(1);
        expect(rec.save).not.toHaveBeenCalled();
        expect(record.submitFields).not.toHaveBeenCalled();
        expect(context.write).toHaveBeenCalledWith({ key: '1486', value: 0 });
        expect(log.audit).toHaveBeenCalled();
    });
});

describe('SADS_MR_spike_price.summarize', () => {
    it('logs map errors and the run totals', () => {
        const errors = [['1512', 'serialized error']];
        const summary = {
            inputSummary: {},
            mapSummary: {
                errors: {
                    iterator: () => ({
                        each: (callback) => errors.forEach(([key, error]) => callback(key, error))
                    })
                }
            },
            seconds: 3,
            usage: 15,
            yields: 0,
            concurrency: 1
        };

        entry.summarize(summary);

        expect(log.error).toHaveBeenCalledWith({ title: 'probe map error, item 1512', details: 'serialized error' });
        expect(log.audit).toHaveBeenCalledWith({
            title: 'probe summary',
            details: JSON.stringify({ seconds: 3, usage: 15, yields: 0, concurrency: 1 })
        });
    });
});
