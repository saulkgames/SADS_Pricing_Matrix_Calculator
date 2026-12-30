import currentRecord from 'N/currentRecord';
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

    describe('back buttons', () => {
        const originalWindow = global.window;

        beforeEach(() => {
            global.window = {
                onbeforeunload: () => 'leave?',
                location: { assign: jest.fn() },
                history: { back: jest.fn() }
            };
        });

        afterEach(() => {
            global.window = originalWindow;
        });

        it('opens the list by its URL from the detail page, without the history', () => {
            const getValue = jest.fn(() => '/suitelet?script=1&deploy=1');
            currentRecord.get.mockReturnValue({ getValue });
            client.goToList();

            expect(getValue).toHaveBeenCalledWith({ fieldId: 'custpage_url' });
            expect(window.location.assign).toHaveBeenCalledWith('/suitelet?script=1&deploy=1');
            expect(window.history.back).not.toHaveBeenCalled();
            expect(window.onbeforeunload).toBeNull();
        });

        it.each(['price', 'margin'])('opens the creation form of the selected type %p', (type) => {
            const values = { custpage_url: '/suitelet?script=1&deploy=1', custpage_type: type };
            currentRecord.get.mockReturnValue({ getValue: ({ fieldId }) => values[fieldId] });
            client.newFamily();

            expect(window.location.assign).toHaveBeenCalledWith(`/suitelet?script=1&deploy=1&new=${type}`);
            expect(window.onbeforeunload).toBeNull();
        });

        it('keeps the filter URL', () => {
            const values = { custpage_url: '/s?a=1', custpage_type: 'margin', custpage_text: 'a&b' };
            currentRecord.get.mockReturnValue({ getValue: ({ fieldId }) => values[fieldId] });
            client.applyFilter();

            expect(window.location.assign).toHaveBeenCalledWith('/s?a=1&type=margin&text=a%26b');
        });

        it('keeps the history for the preview', () => {
            client.goBack();

            expect(window.history.back).toHaveBeenCalledTimes(1);
            expect(window.location.assign).not.toHaveBeenCalled();
        });
    });
});
