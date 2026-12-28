/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 *
 * Enforces the queue write path: Suitelet creates entries; the Scheduled processor updates them.
 */
define(['N/runtime', 'N/error', 'N/log'], (runtime, error, log) => {
    const CREATE = 'create';
    const EDIT = 'edit';
    const DELETE = 'delete';

    const deny = (contextType, executionContext) => {
        log.error('Queue write denied', { contextType, executionContext });
        throw error.create({
            name: 'SADS_PRICE_QUEUE_WRITE_DENIED',
            message: `Queue write is not allowed from ${executionContext} (${contextType})`,
            notifyOff: true
        });
    };

    const beforeSubmit = (context) => {
        const executionContext = String(runtime.executionContext || '');
        const eventType = String(context && context.type || '').toLowerCase();
        if (eventType === DELETE) {
            deny(eventType, executionContext);
        }
        if (eventType === CREATE && executionContext !== 'SUITELET') {
            deny(eventType, executionContext);
        }
        if ((eventType === EDIT || eventType === 'xedit') && executionContext !== 'SCHEDULED') {
            deny(eventType, executionContext);
        }
        if (![CREATE, EDIT, 'xedit'].includes(eventType)) {
            deny(eventType, executionContext);
        }
    };

    return { beforeSubmit };
});
