/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 * @NModuleScope SameAccount
 *
 * P001-S04 processor. One execution does one step of one queue record (DEC-21):
 * submit the saved import (Queued -> Waiting) or reconcile it (Waiting -> final status).
 * It reschedules itself while there is work. It has one deployment, so a record found in
 * Running belongs to an execution that was interrupted.
 */
define(['N/log', './SADS_CM_price_batch', './SADS_CM_price_data'], (log, batch, data) => {
    const DONE = ['COMPLETE', 'FAILED'];

    const parseJson = (text, fallback) => (text ? JSON.parse(text) : fallback);

    // The stored detail holds the skipped items, so the error message goes before it instead of replacing it.
    const fail = (ids, entry, message) => {
        log.error('Entry failed', { entryId: entry.id, message });
        data.updateEntry(entry.id, {
            status: ids.failed,
            detail: batch.joinDetail([message, entry.detail]),
            finished: new Date()
        });
    };

    // A section that does not fit in Detail keeps its complete list in a CSV file.
    const detailSection = (entryId, label, items) => {
        const section = batch.buildSection(label, items);
        if (!section.truncated) {
            return section.text;
        }
        const fileId = data.saveCsv(
            `sads_detail_${entryId}_${label.toLowerCase()}.csv`,
            batch.buildDetailCsv(label, items)
        );
        return batch.buildSection(label, items, fileId).text;
    };

    const submit = (ids, entry) => {
        if (!['Suitelet', 'Exchange rate', 'Retry'].includes(String(entry.originname))) {
            throw new Error(`UNSUPPORTED_ORIGIN: ${entry.originname || 'missing'}`);
        }
        data.updateEntry(entry.id, { status: ids.running, started: new Date() });
        const rows = data.fetchItems(parseJson(entry.family, null), parseJson(entry.items, null));
        const usesUsd = rows.some((row) => String(row.custitem_moneda_cotizacion) === '2');
        const rate = usesUsd ? data.usdRate() : 1;
        const built = batch.buildBatch(rows, { usdExchangeRate: rate });
        const values = {
            rate,
            processed: rows.length,
            skipped: built.skipped.length,
            detail: detailSection(entry.id, 'SKIPPED', built.skipped)
        };
        if (built.written.length === 0) {
            data.updateEntry(entry.id, { ...values, status: ids.succeeded, updated: 0, failed: 0, finished: new Date() });
            return;
        }
        const csvFileId = data.saveCsv(`sads_prices_${entry.id}.csv`, built.csv);
        // Saved before the submit: if this save fails, no price changes.
        data.updateEntry(entry.id, { ...values, csv_file: String(csvFileId) });
        const taskId = data.submitImport(csvFileId, `SADS price update ${entry.id}`);
        data.updateEntry(entry.id, { status: ids.waiting, task_id: taskId });
        log.audit('Import submitted', { entryId: entry.id, taskId, written: built.written.length });
    };

    const reconcile = (ids, entry) => {
        const status = data.importStatus(entry.taskid);
        if (!DONE.includes(status)) {
            return;
        }
        const written = batch.parseCsv(data.loadFile(entry.csvfile));
        const result = batch.reconcile(written, data.readBack(written.map((row) => row.internalid)));
        const detail = batch.joinDetail([detailSection(entry.id, 'FAILED', result.failed), entry.detail]);
        data.updateEntry(entry.id, {
            status: ids[batch.finalStatus(result.updated.length, result.failed.length)],
            updated: result.updated.length,
            failed: result.failed.length,
            detail,
            finished: new Date()
        });
        log.audit('Entry reconciled', { entryId: entry.id, status, updated: result.updated.length, failed: result.failed.length });
    };

    const step = (ids, entry, action) => {
        try {
            action(ids, entry);
        } catch (error) {
            // submit() may have saved the detail after `entry` was read.
            fail(ids, data.findEntry(ids, 'running') || entry, error.message || String(error));
        }
    };

    const execute = () => {
        const ids = data.statusIds();
        const interrupted = data.findEntry(ids, 'running');
        if (interrupted) {
            fail(ids, interrupted, 'INTERRUPTED: the previous execution did not finish this entry');
        }
        // One import at a time: the waiting record goes before any queued one.
        const waiting = data.findEntry(ids, 'waiting');
        if (waiting) {
            step(ids, waiting, reconcile);
        } else {
            const queued = data.findEntry(ids, 'queued');
            if (queued) {
                step(ids, queued, submit);
            }
        }
        if (data.findEntry(ids, 'waiting') || data.findEntry(ids, 'queued')) {
            data.reschedule();
        }
        log.audit('Remaining usage', data.remainingUsage());
    };

    return { execute };
});
