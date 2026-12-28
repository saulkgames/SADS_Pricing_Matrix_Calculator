/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 * @NModuleScope SameAccount
 *
 * P001-S04 gate (c) probe. Logs when it runs on the two gate items and appends one line to a file.
 * It does not change the item. Errors are swallowed so a failed log cannot block an item save.
 * If this script does not run during the scripted import, the saved import option did not trigger it.
 */
define(['N/runtime', 'N/log', 'N/file', 'N/search', './SADS_CM_gate_probe'], (runtime, log, file, search, gate) => {
    const PARAM = {
        itemIds: 'custscript_sads_gate_ue_items',
        folder: 'custscript_sads_gate_ue_folder'
    };

    const listedIds = () => {
        const script = runtime.getCurrentScript();
        const text = script.getParameter({ name: PARAM.itemIds });
        try {
            return new Set(gate.parseIdList(text).map(String));
        } catch (error) {
            return new Set();
        }
    };

    const appendLine = (folderId, line) => {
        const found = [];
        search
            .create({
                type: 'file',
                filters: [['name', 'is', gate.UE_LOG_NAME], 'AND', ['folder', 'anyof', folderId]],
                columns: ['internalid']
            })
            .run()
            .each((row) => {
                found.push(row.getValue({ name: 'internalid' }));
                return false;
            });
        const previous = found.length ? file.load({ id: found[0] }).getContents() : '';
        const created = file.create({
            name: gate.UE_LOG_NAME,
            fileType: file.Type.PLAINTEXT,
            contents: `${previous}${line}\n`,
            folder: folderId
        });
        return created.save();
    };

    const recordProbe = (context, eventName) => {
        try {
            const recordId = context && context.newRecord && context.newRecord.id;
            const ids = listedIds();
            if (!ids.has(String(recordId))) {
                return;
            }
            const script = runtime.getCurrentScript();
            const line = [
                new Date().toISOString(),
                runtime.executionContext,
                eventName,
                context.type,
                recordId
            ].join('|');
            log.audit('Gate UE ran', line);
            const folderId = script.getParameter({ name: PARAM.folder });
            if (folderId) {
                appendLine(folderId, line);
            }
        } catch (error) {
            log.error('Gate UE log failed', error.message || String(error));
        }
    };

    const beforeLoad = (context) => recordProbe(context, 'beforeLoad');
    const beforeSubmit = (context) => recordProbe(context, 'beforeSubmit');
    const afterSubmit = (context) => recordProbe(context, 'afterSubmit');

    return { beforeLoad, beforeSubmit, afterSubmit };
});
