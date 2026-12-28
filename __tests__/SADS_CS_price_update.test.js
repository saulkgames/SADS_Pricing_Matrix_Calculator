import client from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CS_price_update';

jest.mock('N/currentRecord');

const change = (fieldId, shown, next) => {
    const values = { custpage_fam_shown: shown, custpage_fam_next: next };
    const form = {
        getSublistValue: jest.fn((options) => values[options.fieldId]),
        selectLine: jest.fn(),
        setCurrentSublistValue: jest.fn(),
        commitLine: jest.fn()
    };
    client.fieldChanged({ currentRecord: form, sublistId: 'custpage_families', fieldId, line: 2 });
    return form.setCurrentSublistValue.mock.calls.map(([call]) => call.value);
};

describe('SADS_CS_price_update', () => {
    it('shows the percent of change of the edited line', () => {
        expect(change('custpage_fam_next', '100', '106')).toEqual(['6.00%']);
        expect(change('custpage_fam_next', '100', 'x')).toEqual(['']);
    });

    it('ignores other fields', () => {
        expect(change('custpage_fam_change', '100', '106')).toEqual([]);
    });
});
