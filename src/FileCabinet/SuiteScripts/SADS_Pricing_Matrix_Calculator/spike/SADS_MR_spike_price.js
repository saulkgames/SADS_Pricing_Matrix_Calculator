/**
 * @NApiVersion 2.1
 * @NScriptType MapReduceScript
 * @NModuleScope SameAccount
 *
 * P001-S02 spike entry point (variant A). Thin: reads parameters, calls the adapter, logs.
 * Only mode "probe" exists. It loads the listed items and logs how their pricing sublists look.
 * It never saves a record. Mode "write" is added when the write run is approved.
 */
define([
    'N/runtime',
    'N/record',
    'N/log',
    './SADS_CM_spike_rules',
    './SADS_CM_spike_item_writer'
], (runtime, record, log, rules, writer) => {
    const MODE_PARAM = 'custscript_sads_spike_mode';
    const ITEM_IDS_PARAM = 'custscript_sads_spike_item_ids';
    const MODE_PROBE = 'probe';

    const getMode = () => runtime.getCurrentScript().getParameter({ name: MODE_PARAM }) || MODE_PROBE;

    /**
     * @returns {string[]} Item IDs to probe.
     * @throws {Error} When the mode is not "probe" or the ID list is empty or invalid.
     */
    const getInputData = () => {
        const mode = getMode();
        if (mode !== MODE_PROBE) {
            throw new Error(`Unsupported mode "${mode}". Only "${MODE_PROBE}" (read-only) is implemented.`);
        }
        const { ids, rejected } = rules.parseItemIds(runtime.getCurrentScript().getParameter({ name: ITEM_IDS_PARAM }));
        if (rejected.length > 0) {
            throw new Error(`Rejected item ID tokens: ${rejected.join(', ')}`);
        }
        if (ids.length === 0) {
            throw new Error(`Parameter ${ITEM_IDS_PARAM} has no item IDs.`);
        }
        return ids;
    };

    /**
     * @param {Object} context Map context; context.value is one item ID.
     */
    const map = (context) => {
        const itemId = String(context.value);
        const findings = writer.createPricingProbe(record).probeItem({ itemId });
        findings.sublists.forEach((sublist) => {
            rules.chunkText(JSON.stringify(sublist)).forEach((part, index, parts) => {
                log.audit({
                    title: `probe item ${itemId} sublist ${sublist.sublistId} part ${index + 1}/${parts.length}`,
                    details: part
                });
            });
        });
        log.audit({
            title: `probe item ${itemId} sublists`,
            details: JSON.stringify({
                present: findings.sublists.map((sublist) => sublist.sublistId),
                absent: findings.absentSublists
            })
        });
        context.write({ key: itemId, value: findings.sublists.length });
    };

    /**
     * @param {Object} summary Summarize context.
     */
    const summarize = (summary) => {
        if (summary.inputSummary.error) {
            log.error({ title: 'probe input error', details: summary.inputSummary.error });
        }
        summary.mapSummary.errors.iterator().each((key, error) => {
            log.error({ title: `probe map error, item ${key}`, details: error });
            return true;
        });
        log.audit({
            title: 'probe summary',
            details: JSON.stringify({
                seconds: summary.seconds,
                usage: summary.usage,
                yields: summary.yields,
                concurrency: summary.concurrency
            })
        });
    };

    return { getInputData, map, summarize };
});
