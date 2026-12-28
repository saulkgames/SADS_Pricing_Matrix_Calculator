/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 * @NModuleScope SameAccount
 *
 * P001-S02 spike, variant B entry point. Thin: reads parameters, calls the pure CSV module, saves the CSV
 * and, only when the submit parameter is checked, starts the saved CSV import through N/task.
 * Only a Scheduled script can call CsvImportTask.submit() (Map/Reduce and Suitelet cannot).
 * Unchecked submit parameter = dry run: the CSV file is saved and nothing is written to items.
 */
define([
    'N/runtime',
    'N/file',
    'N/query',
    'N/task',
    'N/log',
    './SADS_CM_spike_csv_rows'
], (runtime, file, query, task, log, csvRows) => {
    const PARAM = {
        sampleFile: 'custscript_sads_spike_sample_file',
        outFolder: 'custscript_sads_spike_out_folder',
        invalidIds: 'custscript_sads_spike_invalid_ids',
        submit: 'custscript_sads_spike_submit',
        importId: 'custscript_sads_spike_import_id'
    };
    const DEFAULT_IMPORT_ID = 'custimport_sads_prices_update';
    const QUERY_CHUNK = 100;

    const toNumberOrNull = (value) => (value === null || value === undefined ? null : Number(value));

    const readParameters = () => {
        const script = runtime.getCurrentScript();
        const get = (name) => script.getParameter({ name });
        const sampleFile = get(PARAM.sampleFile);
        const outFolder = get(PARAM.outFolder);
        if (!sampleFile) {
            throw new Error(`Parameter ${PARAM.sampleFile} is empty`);
        }
        const invalidIds = String(get(PARAM.invalidIds) || '')
            .split(',')
            .map((token) => token.trim())
            .filter(Boolean);
        return {
            sampleFile,
            outFolder,
            invalidIds,
            submit: get(PARAM.submit) === true || get(PARAM.submit) === 'T',
            importId: get(PARAM.importId) || DEFAULT_IMPORT_ID
        };
    };

    /**
     * Reads the current quote price and margin of each item with SuiteQL. Item IDs come from parseSample, which
     * accepts integers only, so they are safe to put in the statement.
     *
     * @param {number[]} ids Item internal IDs.
     * @returns {Object<string, {quote: number|null, margin: number|null}>} Values by item ID.
     */
    const fetchCurrentValues = (ids) => {
        const values = {};
        for (let start = 0; start < ids.length; start += QUERY_CHUNK) {
            const chunk = ids.slice(start, start + QUERY_CHUNK);
            const rows = query
                .runSuiteQL({
                    query: `SELECT id, custitemalm_articulo_preciocotizacion AS quote, custitem_drt_ci_margen_para_venta AS margin FROM item WHERE id IN (${chunk.join(',')})`
                })
                .asMappedResults();
            rows.forEach((row) => {
                values[String(row.id)] = { quote: toNumberOrNull(row.quote), margin: toNumberOrNull(row.margin) };
            });
        }
        return values;
    };

    const timestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

    const execute = () => {
        const params = readParameters();
        const sampleFile = file.load({ id: params.sampleFile });
        const sample = csvRows.parseSample(sampleFile.getContents());
        const current = fetchCurrentValues(sample.map((item) => item.id));
        const items = sample.map((item) => {
            const values = current[String(item.id)] || {};
            return { ...item, quote: values.quote, margin: values.margin };
        });

        const result = csvRows.buildCsv(items, { invalidIds: params.invalidIds });
        log.audit('CSV built', {
            items: items.length,
            accepted: result.accepted.length,
            rejected: result.rejected,
            injectedInvalid: result.injected
        });
        if (result.accepted.length === 0) {
            throw new Error('No row passed validation; nothing to write');
        }

        const csvFile = file.create({
            name: `sads_spike_prices_${timestamp()}.csv`,
            fileType: file.Type.CSV,
            contents: result.csv,
            // Without an output folder parameter the CSV goes next to the sample file, so no folder ID is needed.
            folder: params.outFolder || sampleFile.folder
        });
        const csvFileId = csvFile.save();

        if (!params.submit) {
            log.audit('Dry run', { csvFileId, note: `Parameter ${PARAM.submit} is unchecked; the import was not started` });
            return;
        }

        const importTask = task.create({ taskType: task.TaskType.CSV_IMPORT });
        importTask.mappingId = params.importId;
        importTask.importFile = file.load({ id: csvFileId });
        importTask.name = `SADS spike prices ${timestamp()}`;
        const usageBefore = runtime.getCurrentScript().getRemainingUsage();
        const taskId = importTask.submit();
        const usageAfter = runtime.getCurrentScript().getRemainingUsage();
        const status = task.checkStatus({ taskId }).status;
        log.audit('Import submitted', { csvFileId, taskId, status, submitUsage: usageBefore - usageAfter });
    };

    return { execute };
});
