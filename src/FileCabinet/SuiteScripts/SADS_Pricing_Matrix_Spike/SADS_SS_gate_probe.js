/**
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 * @NModuleScope SameAccount
 *
 * P001-S04 gate probe. Two executions:
 * - Evidence file parameter empty: build a 2-item CSV, shift quote and margin by the delta, and submit
 *   the saved import only when the submit parameter is checked.
 * - Evidence file parameter set: dump the import task, read the items back, search for a response file
 *   and read the user-event log. Does not write items.
 * The saved import already has Run Server SuiteScript and Trigger Workflows off.
 */
define([
    'N/runtime',
    'N/file',
    'N/query',
    'N/task',
    'N/log',
    'N/search',
    './SADS_CM_gate_probe'
], (runtime, file, query, task, log, search, gate) => {
    const PARAM = {
        itemIds: 'custscript_sads_gate_item_ids',
        outFolder: 'custscript_sads_gate_out_folder',
        importId: 'custscript_sads_gate_import_id',
        submit: 'custscript_sads_gate_submit',
        evidenceFile: 'custscript_sads_gate_evidence',
        delta: 'custscript_sads_gate_delta'
    };
    const DEFAULT_IMPORT_ID = 'custimport_sads_prices_update';
    const DEFAULT_DELTA = '0.01';

    const readParameters = () => {
        const script = runtime.getCurrentScript();
        const get = (name) => script.getParameter({ name });
        const outFolder = get(PARAM.outFolder);
        if (!outFolder) {
            throw new Error(`Parameter ${PARAM.outFolder} is empty`);
        }
        return {
            itemIds: gate.parseIdList(get(PARAM.itemIds)),
            outFolder,
            importId: get(PARAM.importId) || DEFAULT_IMPORT_ID,
            submit: get(PARAM.submit) === true || get(PARAM.submit) === 'T',
            evidenceFile: get(PARAM.evidenceFile),
            delta: get(PARAM.delta) || DEFAULT_DELTA
        };
    };

    const runQuery = (statement) => query.runSuiteQL({ query: statement }).asMappedResults();

    const fetchItems = (ids) => {
        const rows = runQuery(
            `SELECT i.id, i.custitemalm_articulo_preciocotizacion AS quote, i.custitem_drt_ci_margen_para_venta AS margin, i.custitem11 AS finalprice, i.custitem_alm_preciofinal_cargos AS cargos, i.custitem_pfp_famprecios_ AS pricefamily, i.custitem_pfp_fammargenes_ AS marginfamily, p1.price AS level1, p6.price AS level6 FROM item i LEFT JOIN itemprice p1 ON p1.item = i.id AND p1.pricelevel = 1 AND p1.currencypage = 1 AND p1.priceqty = 1 LEFT JOIN itemprice p6 ON p6.item = i.id AND p6.pricelevel = 6 AND p6.currencypage = 1 AND p6.priceqty = 1 WHERE i.id IN (${ids.join(',')})`
        );
        return rows.map((row) => ({
            id: row.id,
            quote: row.quote,
            margin: row.margin,
            finalPrice: row.finalprice,
            cargos: row.cargos,
            level1: row.level1,
            level6: row.level6,
            priceFamily: row.pricefamily,
            marginFamily: row.marginfamily
        }));
    };

    const fetchFamilySource = (items) => {
        const sources = {};
        items.forEach((item) => {
            sources[String(item.id)] = { priceFamily: item.priceFamily, marginFamily: item.marginFamily };
        });
        const priceIds = [...new Set(items.map((item) => item.priceFamily).filter((id) => /^[1-9]\d*$/.test(String(id))))];
        const marginIds = [...new Set(items.map((item) => item.marginFamily).filter((id) => /^[1-9]\d*$/.test(String(id))))];
        if (priceIds.length > 0) {
            runQuery(
                `SELECT id, custrecord_drt_ci_f_precio AS sourcequote FROM customrecord_pfp_famprecios WHERE id IN (${priceIds.join(',')})`
            ).forEach((row) => {
                items.forEach((item) => {
                    if (String(item.priceFamily) === String(row.id)) {
                        sources[String(item.id)].sourceQuote = row.sourcequote;
                    }
                });
            });
        }
        if (marginIds.length > 0) {
            runQuery(
                `SELECT id, custrecord_drt_ci_m_margen AS sourcemargin FROM customrecord_pfp_fammargenes_ WHERE id IN (${marginIds.join(',')})`
            ).forEach((row) => {
                items.forEach((item) => {
                    if (String(item.marginFamily) === String(row.id)) {
                        sources[String(item.id)].sourceMargin = row.sourcemargin;
                    }
                });
            });
        }
        return sources;
    };

    const saveTextFile = (name, contents, folder, fileType) => {
        const created = file.create({ name, fileType, contents, folder });
        return created.save();
    };

    const timestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

    const submitOrDryRun = (params) => {
        const items = fetchItems(params.itemIds);
        if (items.length !== params.itemIds.length) {
            throw new Error(`Expected ${params.itemIds.length} items, found ${items.length}`);
        }
        let familySource = {};
        try {
            familySource = fetchFamilySource(items);
        } catch (error) {
            log.error('Family source query failed', error.message || String(error));
        }
        const built = gate.buildGateCsv(items, params.delta);
        const csvFileId = saveTextFile(
            `sads_gate_prices_${timestamp()}.csv`,
            built.csv,
            params.outFolder,
            file.Type.CSV
        );
        const evidence = {
            phase: 'prepared',
            itemIds: params.itemIds,
            delta: params.delta,
            before: items,
            written: built.written,
            priceRewrite: built.priceRewrite,
            familySource,
            csvFileId
        };
        if (!params.submit) {
            const evidenceFileId = saveTextFile(
                `sads_gate_evidence_${timestamp()}.json`,
                JSON.stringify(evidence),
                params.outFolder,
                file.Type.PLAINTEXT
            );
            log.audit('Dry run', { csvFileId, evidenceFileId, note: `Parameter ${PARAM.submit} is unchecked; the import was not started` });
            return;
        }
        const importTask = task.create({ taskType: task.TaskType.CSV_IMPORT });
        importTask.mappingId = params.importId;
        importTask.importFile = file.load({ id: csvFileId });
        importTask.name = `SADS gate prices ${timestamp()}`;
        const taskId = importTask.submit();
        const status = task.checkStatus({ taskId });
        evidence.phase = 'submitted';
        evidence.taskId = taskId;
        evidence.statusAtSubmit = gate.describeTaskStatus(status);
        const evidenceFileId = saveTextFile(
            `sads_gate_evidence_${timestamp()}.json`,
            JSON.stringify(evidence),
            params.outFolder,
            file.Type.PLAINTEXT
        );
        log.audit('Import submitted', { csvFileId, evidenceFileId, taskId, status: evidence.statusAtSubmit });
    };

    const loadEvidence = (fileId) => JSON.parse(file.load({ id: fileId }).getContents());

    const searchResponseFiles = (folderId) => {
        const rows = [];
        search
            .create({
                type: 'file',
                filters: [['folder', 'anyof', folderId]],
                columns: ['name', 'internalid', 'url']
            })
            .run()
            .each((row) => {
                const name = String(row.getValue({ name: 'name' }) || '');
                if (/gate|result|response|import/i.test(name)) {
                    rows.push({
                        id: row.getValue({ name: 'internalid' }),
                        name,
                        url: row.getValue({ name: 'url' })
                    });
                }
                return rows.length < 30;
            });
        return rows;
    };

    const readSystemNotes = (ids) => {
        const today = new Date();
        const stamp = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
        const base = `FROM systemnote WHERE recordtypeid = -10 AND recordid IN (${ids.join(',')}) AND date >= TO_DATE('${stamp}', 'DD/MM/YYYY')`;
        try {
            return {
                withContext: true,
                rows: runQuery(`SELECT recordid, field, context, oldvalue, newvalue ${base}`)
            };
        } catch (error) {
            return {
                withContext: false,
                contextError: error.message || String(error),
                rows: runQuery(`SELECT recordid, field, oldvalue, newvalue ${base}`)
            };
        }
    };

    const readUeLog = (folderId) => {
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
        if (found.length === 0) {
            return { found: false };
        }
        return { found: true, fileId: found[0], contents: file.load({ id: found[0] }).getContents() };
    };

    const inspect = (params) => {
        const evidence = loadEvidence(params.evidenceFile);
        if (!evidence.taskId) {
            throw new Error('Evidence file has no taskId; run the submit execution first');
        }
        const status = gate.describeTaskStatus(task.checkStatus({ taskId: evidence.taskId }));
        const actual = fetchItems(evidence.itemIds || params.itemIds);
        const readBack = gate.assessReadBack(evidence.written, actual);
        let files = [];
        let fileError = null;
        try {
            files = searchResponseFiles(params.outFolder);
        } catch (error) {
            fileError = error.message || String(error);
        }
        let notes = null;
        let noteError = null;
        try {
            notes = readSystemNotes(evidence.itemIds || params.itemIds);
        } catch (error) {
            noteError = error.message || String(error);
        }
        let ueLog = null;
        let ueLogError = null;
        try {
            ueLog = readUeLog(params.outFolder);
        } catch (error) {
            ueLogError = error.message || String(error);
        }
        const report = {
            phase: 'inspected',
            evidenceFile: params.evidenceFile,
            taskId: evidence.taskId,
            status,
            readBack,
            files,
            fileError,
            notes,
            noteError,
            ueLog,
            ueLogError
        };
        const reportFileId = saveTextFile(
            `sads_gate_inspect_${timestamp()}.json`,
            JSON.stringify(report),
            params.outFolder,
            file.Type.PLAINTEXT
        );
        log.audit('Gate inspect', { reportFileId, taskId: evidence.taskId, readBack, status, ueLogFound: Boolean(ueLog && ueLog.found) });
    };

    const execute = () => {
        const params = readParameters();
        if (params.evidenceFile) {
            inspect(params);
            return;
        }
        submitOrDryRun(params);
    };

    return { execute };
});
