/**
 * @NApiVersion 2.1
 * @NScriptType Suitelet
 * @NModuleScope SameAccount
 *
 * P001-S05: changes family values (edit -> preview -> confirm), queues the item update, shows the latest records,
 * retries the failed ones and creates families.
 */
define([
    'N/ui/serverWidget',
    'N/ui/message',
    'N/redirect',
    'N/runtime',
    'N/url',
    'N/log',
    './SADS_CM_price_request',
    './SADS_CM_family_rules',
    './SADS_CM_price_preview',
    './SADS_CM_price_data',
    './SADS_CM_family_data'
], (serverWidget, message, redirect, runtime, url, log, priceRequest, rules, pricePreview, data, familyData) => {
    const TITLE = 'SADS - Actualización de precios';
    const CLIENT_SCRIPT = './SADS_CS_price_update.js';
    const FAMILIES = 'custpage_families';
    const TYPE_LABEL = { price: 'Familia de precio', margin: 'Familia de margen' };
    const OPEN_STATUSES = ['queued', 'running', 'waiting'];
    const LIMIT_PARAMETERS = {
        maxPricePct: 'custscript_sads_pu_max_price_pct',
        minDays: 'custscript_sads_pu_min_days',
        maxMarginPct: 'custscript_sads_pu_max_margin_pct',
        maxFamilies: 'custscript_sads_pu_max_families'
    };
    const ENTRY_COLUMNS = [
        ['id', 'ID'],
        ['statusname', 'Estado'],
        ['originname', 'Origen'],
        ['original', 'Original'],
        ['family', 'Familia'],
        ['processed', 'Procesados'],
        ['updated', 'Actualizados'],
        ['skipped', 'Omitidos'],
        ['failed', 'Fallidos'],
        ['detail', 'Detalle']
    ];
    const PREVIEW_COLUMNS = [
        ['family', 'Familia'],
        ['current', 'Valor actual'],
        ['next', 'Valor nuevo'],
        ['change', '% de cambio'],
        ['updated', 'Artículos a actualizar'],
        ['skipped', 'Omitidos'],
        ['nostored', 'Sin precio previo'],
        ['minamount', 'Cambio mínimo (MXN)'],
        ['maxamount', 'Cambio máximo (MXN)'],
        ['minpercent', 'Cambio mínimo (%)'],
        ['maxpercent', 'Cambio máximo (%)']
    ];
    const MAX_CELL = 1000;
    const NEW_TITLE = { price: 'Nueva familia de precio', margin: 'Nueva familia de margen' };
    const NEW_FIELDS = {
        price: [
            ['name', 'Nombre'],
            ['price', 'Precio base'],
            ['spot', 'Precio spot'],
            ['unit', 'Unidad de cotización']
        ],
        margin: [
            ['name', 'Nombre'],
            ['margin', 'Margen']
        ]
    };

    const messageOf = (error) => error.message || String(error);

    // NetSuite shows sublist text and page messages as HTML.
    const escapeHtml = (text) =>
        String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const percentText = (value) => (value === null ? '' : `${value.toFixed(2)}%`);

    const readLimits = () => {
        const script = runtime.getCurrentScript();
        const raw = Object.keys(LIMIT_PARAMETERS).reduce(
            (values, key) => ({ ...values, [key]: script.getParameter({ name: LIMIT_PARAMETERS[key] }) }),
            {}
        );
        return rules.readLimits(raw);
    };

    const openStatusIds = (statuses) => OPEN_STATUSES.map((status) => statuses[status]);

    const isRetryable = (entry, statuses) =>
        [statuses.partial, statuses.failed].filter(Boolean).map(String).includes(String(entry.statusid));

    const readState = (type) => {
        const openIds = openStatusIds(data.statusIds());
        return {
            families: familyData.listFamilies(type),
            ...priceRequest.readHistory(data.familyEntries(), type, openIds),
            now: new Date().toISOString()
        };
    };

    const addHidden = (form, id, value) => {
        const field = form.addField({ id, type: serverWidget.FieldType.TEXT, label: id });
        field.updateDisplayType({ displayType: serverWidget.FieldDisplayType.HIDDEN });
        field.defaultValue = value;
    };

    const setCell = (sublist, key, line, value) => {
        // setSublistValue rejects empty values.
        if (value !== null && value !== undefined && value !== '') {
            sublist.setSublistValue({ id: `custpage_${key}`, line, value: escapeHtml(value).slice(0, MAX_CELL) });
        }
    };

    const createForm = (notice, title = TITLE) => {
        const form = serverWidget.createForm({ title });
        form.clientScriptModulePath = CLIENT_SCRIPT;
        if (notice) {
            form.addPageInitMessage({
                type: message.Type[notice.type],
                title: notice.title,
                message: [].concat(notice.text).map(escapeHtml).join('<br>')
            });
        }
        return form;
    };

    const describeFamily = (text) => {
        const family = priceRequest.parseFamily(text);
        if (!TYPE_LABEL[family.type]) {
            return text;
        }
        const values = family.old === undefined ? '' : `: ${family.old} a ${family.new}`;
        return `${TYPE_LABEL[family.type]} ${family.id}${values}`;
    };

    const suiteletUrl = (params) => {
        const script = runtime.getCurrentScript();
        return url.resolveScript({ scriptId: script.id, deploymentId: script.deploymentId, params });
    };

    const addEntries = (form) => {
        const sublist = form.addSublist({
            id: 'custpage_entries',
            type: serverWidget.SublistType.LIST,
            label: 'Últimas actualizaciones'
        });
        ENTRY_COLUMNS.forEach(([key, label]) => {
            const type = key === 'detail' ? serverWidget.FieldType.TEXTAREA : serverWidget.FieldType.TEXT;
            sublist.addField({ id: `custpage_${key}`, type, label });
        });
        sublist.addField({
            id: 'custpage_full',
            type: serverWidget.FieldType.URL,
            label: 'Detalle completo'
        }).linkText = 'Ver detalle';
        const statuses = data.statusIds();
        data.latestEntries().forEach((entry, line) => {
            const { summary, isLong } = priceRequest.summarizeDetail(entry.detail);
            const shown = { ...entry, family: describeFamily(entry.family), detail: summary };
            ENTRY_COLUMNS.forEach(([key]) => setCell(sublist, key, line, shown[key]));
            // The detail page has the retry button.
            if (isLong || isRetryable(entry, statuses)) {
                // Not setCell: escaping "&" would break the link. The URL has only a numeric ID of ours.
                sublist.setSublistValue({ id: 'custpage_full', line, value: suiteletUrl({ detail: Number(entry.id) }) });
            }
        });
    };

    const addFilter = (form, type, text) => {
        const typeField = form.addField({
            id: 'custpage_type',
            type: serverWidget.FieldType.SELECT,
            label: 'Tipo de familia'
        });
        Object.keys(TYPE_LABEL).forEach((value) =>
            typeField.addSelectOption({ value, text: TYPE_LABEL[value], isSelected: value === type })
        );
        form.addField({
            id: 'custpage_text',
            type: serverWidget.FieldType.TEXT,
            label: 'El nombre contiene'
        }).defaultValue = text;
        form.addButton({ id: 'custpage_filter', label: 'Filtrar', functionName: 'applyFilter' });
    };

    const addFamilies = (form, type, families, lastChange, typed) => {
        const sublist = form.addSublist({
            id: FAMILIES,
            type: serverWidget.SublistType.LIST,
            label: `${TYPE_LABEL[type]} (${families.length})`
        });
        const add = (key, label, displayType) => {
            const field = sublist.addField({ id: `custpage_${key}`, type: serverWidget.FieldType.TEXT, label });
            if (displayType) {
                field.updateDisplayType({ displayType });
            }
        };
        const display = serverWidget.FieldDisplayType;
        add('fam_code', 'ID');
        add('fam_id', 'ID oculto', display.HIDDEN);
        add('fam_shown', 'Valor mostrado', display.HIDDEN);
        add('fam_name', 'Familia');
        add('fam_current', 'Valor actual');
        add('fam_next', 'Valor nuevo', display.ENTRY);
        add('fam_change', '% de cambio', display.DISABLED);
        add('fam_last', 'Último cambio');
        families.forEach((family, line) => {
            const last = lastChange[family.id];
            setCell(sublist, 'fam_code', line, family.id);
            setCell(sublist, 'fam_id', line, family.id);
            setCell(sublist, 'fam_shown', line, family.value);
            setCell(sublist, 'fam_name', line, family.name);
            setCell(sublist, 'fam_current', line, family.value);
            setCell(sublist, 'fam_next', line, typed[family.id]);
            setCell(sublist, 'fam_last', line, last ? priceRequest.formatDay(last) : 'Sin registro');
        });
    };

    /**
     * @param {Object} context Suitelet context.
     * @param {{type: string, text: string, typed?: Object<string, string>, notice?: Object}} view What to show. `typed` keeps the values the user wrote.
     */
    const showEdit = (context, { type, text, typed = {}, notice }) => {
        const { families, lastChange } = readState(type);
        const wanted = text.toLowerCase();
        const visible = families.filter(
            (family) => family.name.toLowerCase().includes(wanted) || typed[family.id] !== undefined
        );
        const form = createForm(notice);
        addFilter(form, type, text);
        form.addButton({ id: 'custpage_new', label: 'Nueva familia', functionName: 'newFamily' });
        addHidden(form, 'custpage_action', 'preview');
        // The type of the listed families. The filter can change without reloading the list.
        addHidden(form, 'custpage_listed_type', type);
        addHidden(form, 'custpage_listed_text', text);
        addHidden(form, 'custpage_url', suiteletUrl());
        addFamilies(form, type, visible, lastChange, typed);
        addEntries(form);
        form.addSubmitButton({ label: 'Vista previa' });
        context.response.writePage(form);
    };

    const showDetail = (context, id, entry) => {
        const form = createForm(undefined, `Detalle del registro ${id}`);
        const values = { ...entry, family: describeFamily(entry.family) };
        const lines = ENTRY_COLUMNS.filter(([key]) => key !== 'id' && key !== 'detail').map(([key, label]) => {
            const value = values[key] === null || values[key] === undefined ? '' : values[key];
            return `<b>${label}:</b> ${escapeHtml(value)}`;
        });
        const retryable = isRetryable(entry, data.statusIds());
        const retryId = retryable ? data.findRetry(id) : null;
        if (retryId !== null) {
            lines.push(`<b>Reintento:</b> ${escapeHtml(retryId)}`);
        }
        const header = lines.join('<br>');
        form.addField({
            id: 'custpage_full_detail',
            type: serverWidget.FieldType.INLINEHTML,
            label: 'Detalle'
        }).defaultValue = `<p>${header}</p><pre style="white-space:pre-wrap;word-break:break-word">${escapeHtml(entry.detail || '')}</pre>`;
        addHidden(form, 'custpage_url', suiteletUrl());
        if (retryable && retryId === null) {
            addHidden(form, 'custpage_action', 'retry');
            addHidden(form, 'custpage_entry', String(id));
            form.addSubmitButton({ label: 'Reintentar' });
        }
        form.addButton({ id: 'custpage_back', label: 'Regresar', functionName: 'goToList' });
        context.response.writePage(form);
    };

    const handleDetail = (context) => {
        const { parameters } = context.request;
        const id = priceRequest.parseId(parameters.detail);
        const entry = id === null ? null : data.readEntry(id);
        if (entry) {
            showDetail(context, id, entry);
            return;
        }
        const text = id === null ? 'El ID del registro no es válido.' : `El registro ${id} no existe.`;
        showEdit(context, {
            type: priceRequest.parseType(parameters.type),
            text: '',
            notice: { type: 'ERROR', title: 'No se puede mostrar el detalle', text }
        });
    };

    const previewCells = (change, summary) => {
        const reasons = Object.keys(summary.skippedByReason)
            .map((reason) => `${reason} ${summary.skippedByReason[reason]}`)
            .join(', ');
        return {
            family: `${change.name} (${change.id})`,
            current: change.current,
            next: change.next,
            change: percentText(rules.percentChange(change.current, change.next)),
            updated: summary.updated,
            skipped: reasons ? `${summary.skipped}: ${reasons}` : summary.skipped,
            nostored: summary.withoutStoredPrice,
            minamount: summary.amount && summary.amount.min.toFixed(2),
            maxamount: summary.amount && summary.amount.max.toFixed(2),
            minpercent: summary.percent && percentText(summary.percent.min),
            maxpercent: summary.percent && percentText(summary.percent.max)
        };
    };

    const showPreview = (context, type, changes) => {
        const itemRows = changes.map((change) => data.fetchItems({ type, id: Number(change.id) }));
        const rate = itemRows.some(pricePreview.usesUsd) ? data.usdRate() : null;
        const token = familyData.savePreview(runtime.getCurrentUser().id, { type, changes });

        const text = ['Nada se ha guardado. Revisa el impacto y confirma.'];
        if (rate) {
            text.push(`Tipo de cambio usado: ${rate}. El proceso usará el del día en que se ejecute.`);
        }
        const form = createForm({ type: 'INFORMATION', title: 'Vista previa', text });
        addHidden(form, 'custpage_action', 'confirm');
        addHidden(form, 'custpage_token', token);
        const sublist = form.addSublist({
            id: 'custpage_preview',
            type: serverWidget.SublistType.LIST,
            label: TYPE_LABEL[type]
        });
        PREVIEW_COLUMNS.forEach(([key, label]) =>
            sublist.addField({ id: `custpage_${key}`, type: serverWidget.FieldType.TEXT, label })
        );
        changes.forEach((change, line) => {
            const summary = pricePreview.summarize({ type, next: change.next }, itemRows[line], { usdExchangeRate: rate });
            const cells = previewCells(change, summary);
            PREVIEW_COLUMNS.forEach(([key]) => setCell(sublist, key, line, cells[key]));
        });
        form.addSubmitButton({ label: 'Confirmar y encolar' });
        form.addButton({ id: 'custpage_back', label: 'Regresar', functionName: 'goBack' });
        context.response.writePage(form);
    };

    const readLines = (request) => {
        const count = Math.max(request.getLineCount({ group: FAMILIES }), 0);
        const read = (name, line) => request.getSublistValue({ group: FAMILIES, name: `custpage_fam_${name}`, line });
        return Array.from({ length: count }, (unused, line) => ({
            id: read('id', line),
            shown: read('shown', line),
            next: read('next', line)
        }));
    };

    const handlePreview = (context) => {
        const { request } = context;
        const type = priceRequest.parseType(request.parameters.custpage_listed_type);
        const lines = readLines(request);
        let errors;
        try {
            const result = rules.validate(type, priceRequest.readChanges(lines), readState(type), readLimits());
            if (result.errors.length === 0) {
                showPreview(context, type, result.changes);
                return;
            }
            errors = result.errors;
        } catch (error) {
            log.error('Preview failed', messageOf(error));
            errors = [messageOf(error)];
        }
        const typed = lines
            .filter((line) => line.next)
            .reduce((values, line) => ({ ...values, [line.id]: line.next }), {});
        showEdit(context, {
            type,
            text: request.parameters.custpage_listed_text || '',
            typed,
            notice: { type: 'ERROR', title: 'No se generó la vista previa', text: errors }
        });
    };

    /**
     * Saves one family and creates its queue record. The family goes first because the processor reads its value.
     * Without a queue record the items would keep the old price, so the family value is restored.
     *
     * @param {string} type `price` or `margin`.
     * @param {{id: string, name: string, current: number, next: number}} change Valid change.
     * @param {string} at Date of the change (ISO).
     * @returns {{entryId?: number, error?: string}} Queue record ID or the reason of the failure.
     */
    const applyChange = (type, change, at) => {
        const label = `${change.name} (${change.id})`;
        try {
            familyData.saveValue(type, change.id, change.next);
        } catch (error) {
            log.error('Family not saved', { type, id: change.id, message: messageOf(error) });
            return { error: `${label}: no se guardó ni se encoló. ${messageOf(error)}` };
        }
        try {
            const family = { type, id: Number(change.id), old: change.current, new: change.next, at };
            const entryId = data.createEntry({ family, items: [], requestedBy: runtime.getCurrentUser().id });
            log.audit('Entry queued', { entryId, family });
            return { entryId };
        } catch (error) {
            log.error('Entry not created', { type, id: change.id, message: messageOf(error) });
            try {
                familyData.saveValue(type, change.id, change.current);
                return { error: `${label}: no se encoló y se restauró el valor ${change.current}. ${messageOf(error)}` };
            } catch (restoreError) {
                log.error('Family not restored', { type, id: change.id, message: messageOf(restoreError) });
                return {
                    error: `${label}: quedó en ${change.next} SIN actualizar sus artículos. Avisa al administrador. ${messageOf(restoreError)}`
                };
            }
        }
    };

    /**
     * Starts the processor. A failure is not an error of the request: the records stay queued, and a processor
     * that is already running takes them when it finishes the current one.
     *
     * @param {number[]} entryIds Queue record IDs.
     * @returns {boolean} True when the processor was started.
     */
    const startProcessor = (entryIds) => {
        try {
            data.startProcessor();
            return true;
        } catch (error) {
            log.error('Processor not started', { entryIds, message: messageOf(error) });
            return false;
        }
    };

    const redirectQueued = (type, entryIds, started) => {
        const script = runtime.getCurrentScript();
        redirect.toSuitelet({
            scriptId: script.id,
            deploymentId: script.deploymentId,
            parameters: { type, entry: entryIds.join(','), started: started ? 'T' : 'F' }
        });
    };

    const handleConfirm = (context) => {
        const preview = familyData.takePreview(runtime.getCurrentUser().id, context.request.parameters.custpage_token);
        const reject = (type, text) =>
            showEdit(context, { type, text: '', notice: { type: 'ERROR', title: 'No se guardó ningún cambio', text } });
        if (!preview) {
            reject('price', 'La vista previa no existe, venció o ya se confirmó. Genera otra.');
            return;
        }
        const { type } = preview;
        const state = readState(type);
        const submitted = preview.changes.map(({ id, current, next }) => ({ id, shown: current, next }));
        const { changes, errors } = rules.validate(type, submitted, state, readLimits());
        if (errors.length > 0) {
            reject(type, errors);
            return;
        }
        const results = changes.map((change) => applyChange(type, change, state.now));
        const entryIds = results.filter(({ entryId }) => entryId).map(({ entryId }) => entryId);
        const failures = results.filter(({ error }) => error).map(({ error }) => error);
        const started = entryIds.length > 0 && startProcessor(entryIds);
        if (failures.length > 0) {
            const queued = entryIds.length > 0 ? [`Registros encolados: ${entryIds.join(', ')}.${started ? '' : ' El procesador no se inició.'}`] : [];
            showEdit(context, {
                type,
                text: '',
                notice: { type: 'ERROR', title: 'Hay familias sin encolar', text: [...failures, ...queued] }
            });
            return;
        }
        redirectQueued(type, entryIds, started);
    };

    /**
     * Validates on the server that a record can be retried. It writes nothing.
     *
     * @param {number|null} id Queue record ID.
     * @returns {{family: {type: string, id: number}, items: number[]}} Family and items of the retry.
     * @throws {Error} With the reason of the rejection.
     */
    const readRetry = (id) => {
        if (id === null) {
            throw new Error('El ID del registro no es válido.');
        }
        const entry = data.readEntry(id);
        if (!entry) {
            throw new Error(`El registro ${id} no existe.`);
        }
        const statuses = data.statusIds();
        if (!isRetryable(entry, statuses)) {
            throw new Error('Solo se puede reintentar un registro en Partial o Failed.');
        }
        const retryId = data.findRetry(id);
        if (retryId !== null) {
            throw new Error(`El registro ${id} ya se reintentó en el registro ${retryId}.`);
        }
        const family = priceRequest.readRetryFamily(entry.family);
        const { open } = priceRequest.readHistory(data.familyEntries(), family.type, openStatusIds(statuses));
        if (open.has(String(family.id))) {
            throw new Error('La familia tiene un registro en proceso. Espera a que termine.');
        }
        const isFailed = String(entry.statusid) === String(statuses.failed);
        return { family, items: priceRequest.readRetryItems(entry, isFailed, data.loadFile) };
    };

    const handleRetry = (context) => {
        const id = priceRequest.parseId(context.request.parameters.custpage_entry);
        let family;
        let entryId;
        try {
            const retry = readRetry(id);
            family = retry.family;
            entryId = data.createEntry({
                ...retry,
                requestedBy: runtime.getCurrentUser().id,
                origin: 'retry',
                original: id
            });
            log.audit('Retry queued', { entryId, original: id, family });
        } catch (error) {
            log.error('Retry not created', { original: id, message: messageOf(error) });
            showEdit(context, {
                type: 'price',
                text: '',
                notice: { type: 'ERROR', title: 'No se creó el reintento', text: messageOf(error) }
            });
            return;
        }
        redirectQueued(family.type, [entryId], startProcessor([entryId]));
    };

    const addNewField = (form, key, label, value) => {
        const isUnit = key === 'unit';
        const field = form.addField({
            id: `custpage_new_${key}`,
            type: isUnit ? serverWidget.FieldType.SELECT : serverWidget.FieldType.TEXT,
            label
        });
        field.isMandatory = true;
        if (!isUnit) {
            field.defaultValue = value;
            return;
        }
        [{ id: '', name: '' }, ...familyData.listUnits()].forEach((unit) =>
            field.addSelectOption({ value: unit.id, text: unit.name, isSelected: unit.id === value })
        );
    };

    /**
     * @param {Object} context Suitelet context.
     * @param {{type: string, typed?: Object<string, string>, errors?: string|string[]}} view `typed` keeps the values the user wrote.
     */
    const showNewFamily = (context, { type, typed = {}, errors }) => {
        const notice = errors && { type: 'ERROR', title: 'No se creó la familia', text: errors };
        const form = createForm(notice, NEW_TITLE[type]);
        NEW_FIELDS[type].forEach(([key, label]) => addNewField(form, key, label, typed[key] || ''));
        addHidden(form, 'custpage_action', 'create');
        addHidden(form, 'custpage_new_type', type);
        addHidden(form, 'custpage_url', suiteletUrl());
        form.addSubmitButton({ label: 'Crear familia' });
        form.addButton({ id: 'custpage_back', label: 'Regresar', functionName: 'goToList' });
        context.response.writePage(form);
    };

    const handleCreate = (context) => {
        const { parameters } = context.request;
        const type = priceRequest.parseType(parameters.custpage_new_type);
        const typed = NEW_FIELDS[type].reduce(
            (values, [key]) => ({ ...values, [key]: parameters[`custpage_new_${key}`] }),
            {}
        );
        let id;
        let errors;
        try {
            const state = {
                families: familyData.listFamilies(type),
                units: type === 'price' ? familyData.listUnits() : []
            };
            const result = rules.validateNewFamily(type, typed, state);
            errors = result.errors;
            if (errors.length === 0) {
                id = familyData.createFamily(type, result.family);
                log.audit('Family created', { type, id, family: result.family });
            }
        } catch (error) {
            log.error('Family not created', { type, message: messageOf(error) });
            errors = [messageOf(error)];
        }
        if (errors.length > 0) {
            showNewFamily(context, { type, typed, errors });
            return;
        }
        const script = runtime.getCurrentScript();
        redirect.toSuitelet({
            scriptId: script.id,
            deploymentId: script.deploymentId,
            parameters: { type, created: id }
        });
    };

    const createdNotice = ({ created }) => {
        const id = priceRequest.parseId(created);
        return id === null ? undefined : { type: 'CONFIRMATION', title: 'Familia creada', text: `ID: ${id}.` };
    };

    const queuedNotice = ({ entry, started }) => {
        if (!entry) {
            return undefined;
        }
        return started === 'T'
            ? { type: 'CONFIRMATION', title: 'Encolado', text: `Registros: ${entry}. Recarga la página para ver el avance.` }
            : { type: 'WARNING', title: 'Encolado sin iniciar', text: `Registros: ${entry}. El procesador no se inició; si ya estaba en ejecución los tomará al terminar.` };
    };

    const onRequest = (context) => {
        const { method, parameters } = context.request;
        if (method !== 'POST' && parameters.detail !== undefined) {
            handleDetail(context);
            return;
        }
        if (method !== 'POST' && parameters.new !== undefined) {
            showNewFamily(context, { type: priceRequest.parseType(parameters.new) });
            return;
        }
        if (method !== 'POST') {
            showEdit(context, {
                type: priceRequest.parseType(parameters.type),
                text: parameters.text || '',
                notice: createdNotice(parameters) || queuedNotice(parameters)
            });
            return;
        }
        if (parameters.custpage_action === 'create') {
            handleCreate(context);
            return;
        }
        if (parameters.custpage_action === 'retry') {
            handleRetry(context);
            return;
        }
        if (parameters.custpage_action === 'confirm') {
            handleConfirm(context);
            return;
        }
        handlePreview(context);
    };

    return { onRequest };
});
