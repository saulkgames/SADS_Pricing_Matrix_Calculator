/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 *
 * P001-S05 increment 1: queues one family and shows the latest queue records.
 */
define([
    'N/ui/serverWidget',
    'N/ui/message',
    'N/redirect',
    'N/runtime',
    'N/log',
    './SADS_CM_price_request',
    './SADS_CM_price_data'
], (serverWidget, message, redirect, runtime, log, priceRequest, data) => {
    const FIELD = {
        price: 'custpage_price_family',
        margin: 'custpage_margin_family',
        items: 'custpage_items',
        whole: 'custpage_whole_family'
    };
    const COLUMNS = [
        ['id', 'ID'],
        ['statusname', 'Estado'],
        ['family', 'Familia'],
        ['processed', 'Procesados'],
        ['updated', 'Actualizados'],
        ['skipped', 'Omitidos'],
        ['failed', 'Fallidos'],
        ['detail', 'Detalle']
    ];
    const MAX_CELL = 1000;

    const escapeHtml = (text) =>
        String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const addRequestFields = (form) => {
        const type = serverWidget.FieldType;
        form.addField({
            id: FIELD.price,
            type: type.SELECT,
            label: 'Familia de precio',
            source: 'customrecord_pfp_famprecios'
        });
        form.addField({
            id: FIELD.margin,
            type: type.SELECT,
            label: 'Familia de margen',
            source: 'customrecord_pfp_fammargenes_'
        });
        form.addField({ id: FIELD.items, type: type.TEXTAREA, label: 'IDs internos de artículos (separados por comas)' });
        form.addField({ id: FIELD.whole, type: type.CHECKBOX, label: 'Procesar toda la familia' });
        form.addSubmitButton({ label: 'Encolar actualización' });
    };

    const addEntries = (form) => {
        const sublist = form.addSublist({
            id: 'custpage_entries',
            type: serverWidget.SublistType.LIST,
            label: 'Últimas actualizaciones'
        });
        COLUMNS.forEach(([key, label]) => {
            const type = key === 'detail' ? serverWidget.FieldType.TEXTAREA : serverWidget.FieldType.TEXT;
            sublist.addField({ id: `custpage_${key}`, type, label });
        });
        data.latestEntries().forEach((entry, line) => {
            COLUMNS.forEach(([key]) => {
                const value = entry[key];
                // setSublistValue rejects empty values.
                if (value !== null && value !== undefined && value !== '') {
                    sublist.setSublistValue({
                        id: `custpage_${key}`,
                        line,
                        value: String(value).slice(0, MAX_CELL)
                    });
                }
            });
        });
    };

    const showPage = (context, notice) => {
        const form = serverWidget.createForm({ title: 'SADS - Actualización de precios (prueba)' });
        if (notice) {
            form.addPageInitMessage({
                type: message.Type[notice.type],
                title: notice.title,
                message: escapeHtml(notice.text)
            });
        }
        addRequestFields(form);
        addEntries(form);
        context.response.writePage(form);
    };

    /**
     * Starts the processor. A failure is not an error of the request: the record stays queued, and a processor
     * that is already running takes it when it finishes the current one.
     *
     * @param {number} entryId Queue record ID.
     * @returns {boolean} True when the processor was started.
     */
    const startProcessor = (entryId) => {
        try {
            data.startProcessor();
            return true;
        } catch (error) {
            log.error('Processor not started', { entryId, message: error.message || String(error) });
            return false;
        }
    };

    const handlePost = (context) => {
        const parameters = context.request.parameters;
        let entryId;
        try {
            const request = priceRequest.parseRequest({
                priceFamily: parameters[FIELD.price],
                marginFamily: parameters[FIELD.margin],
                items: parameters[FIELD.items],
                wholeFamily: parameters[FIELD.whole] === 'T'
            });
            const count = priceRequest.checkItems(request.items, data.fetchItems(request.family));
            entryId = data.createEntry({ ...request, requestedBy: runtime.getCurrentUser().id });
            log.audit('Entry queued', { entryId, family: request.family, items: count });
        } catch (error) {
            log.error('Request rejected', error.message || String(error));
            showPage(context, { type: 'ERROR', title: 'No se encoló', text: error.message || String(error) });
            return;
        }
        const script = runtime.getCurrentScript();
        redirect.toSuitelet({
            scriptId: script.id,
            deploymentId: script.deploymentId,
            parameters: { entry: entryId, started: startProcessor(entryId) ? 'T' : 'F' }
        });
    };

    const handleGet = (context) => {
        const { entry, started } = context.request.parameters;
        if (!entry) {
            showPage(context);
            return;
        }
        showPage(context, started === 'T'
            ? { type: 'CONFIRMATION', title: 'Encolado', text: `Registro ${entry}. Recarga la página para ver el avance.` }
            : { type: 'WARNING', title: 'Encolado sin iniciar', text: `Registro ${entry}. El procesador no se inició; revisa el log.` });
    };

    const onRequest = (context) => {
        if (context.request.method === 'POST') {
            handlePost(context);
            return;
        }
        handleGet(context);
    };

    return { onRequest };
});
