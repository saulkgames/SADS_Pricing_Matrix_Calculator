import runtime from 'N/runtime';
import error from 'N/error';
import log from 'N/log';
import guard from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_UE_price_queue_guard';

jest.mock('N/runtime');
jest.mock('N/error');
jest.mock('N/log');

beforeEach(() => {
    jest.clearAllMocks();
    error.create.mockImplementation(({ name, message }) => Object.assign(new Error(message), { name }));
});

describe('SADS_UE_price_queue_guard', () => {
    it('allows creation only in Suitelet context', () => {
        runtime.executionContext = 'SUITELET';
        expect(() => guard.beforeSubmit({ type: 'create' })).not.toThrow();

        runtime.executionContext = 'USERINTERFACE';
        expect(() => guard.beforeSubmit({ type: 'create' })).toThrow('Queue write is not allowed');
    });

    it('allows updates only in Scheduled context', () => {
        runtime.executionContext = 'SCHEDULED';
        expect(() => guard.beforeSubmit({ type: 'edit' })).not.toThrow();
        expect(() => guard.beforeSubmit({ type: 'xedit' })).not.toThrow();

        runtime.executionContext = 'SUITELET';
        expect(() => guard.beforeSubmit({ type: 'edit' })).toThrow('Queue write is not allowed');
    });

    it('blocks deletion in every context', () => {
        runtime.executionContext = 'SCHEDULED';
        expect(() => guard.beforeSubmit({ type: 'delete' })).toThrow('Queue write is not allowed');
        expect(log.error).toHaveBeenCalledWith('Queue write denied', {
            contextType: 'delete',
            executionContext: 'SCHEDULED'
        });
    });
});
