/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 * @NModuleScope SameAccount
 *
 * P001-S05: on-screen help of the price update Suitelet. The server validates again.
 */
define(['N/currentRecord', './SADS_CM_price_request', './SADS_CM_family_rules'], (currentRecord, priceRequest, rules) => {
    const SUBLIST = 'custpage_families';

    const changeText = (currentText, nextText) => {
        const current = priceRequest.parseNumber(currentText);
        const next = priceRequest.parseNumber(nextText);
        const percent = current === null || next === null ? null : rules.percentChange(current, next);
        return percent === null ? '' : `${percent.toFixed(2)}%`;
    };

    const fieldChanged = (context) => {
        if (context.sublistId !== SUBLIST || context.fieldId !== 'custpage_fam_next') {
            return;
        }
        const form = context.currentRecord;
        const read = (fieldId) => form.getSublistValue({ sublistId: SUBLIST, fieldId, line: context.line });
        const value = changeText(read('custpage_fam_shown'), read('custpage_fam_next'));
        form.selectLine({ sublistId: SUBLIST, line: context.line });
        form.setCurrentSublistValue({ sublistId: SUBLIST, fieldId: 'custpage_fam_change', value, ignoreFieldChange: true });
        form.commitLine({ sublistId: SUBLIST });
    };

    const openSuitelet = (buildQuery) => {
        const form = currentRecord.get();
        const read = (fieldId) => encodeURIComponent(form.getValue({ fieldId }) || '');
        // Without this, NetSuite asks to confirm leaving the page.
        window.onbeforeunload = null;
        window.location.assign(`${form.getValue({ fieldId: 'custpage_url' })}&${buildQuery(read)}`);
    };

    const applyFilter = () => openSuitelet((read) => `type=${read('custpage_type')}&text=${read('custpage_text')}`);

    const newFamily = () => openSuitelet((read) => `new=${read('custpage_type')}`);

    const goBack = () => {
        window.onbeforeunload = null;
        window.history.back();
    };

    // The detail page can open in a new tab, which has no history to go back to.
    const goToList = () => {
        window.onbeforeunload = null;
        window.location.assign(currentRecord.get().getValue({ fieldId: 'custpage_url' }));
    };

    return { fieldChanged, applyFilter, newFamily, goBack, goToList };
});
