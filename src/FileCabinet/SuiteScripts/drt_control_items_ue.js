/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/record', 'N/search'],
    /**
 * @param{record} record
 * @param{search} search
 */
    (record, search) => {
        /**
         * Defines the function definition that is executed before record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        const beforeSubmit = (scriptContext) => {

            const context = scriptContext.newRecord;
            const oldContext = scriptContext.oldRecord;
            const oldItem = oldContext ? oldContext.getValue({ fieldId: "itemid" }) : "";
            const nameItem = context.getValue({ fieldId: "itemid" });
            const nameItemFormatted = nameItem.toUpperCase().trim();
            
            if (oldItem != nameItem) {
                var itemSearchObj = search.create({
                    type: "item",
                    filters:
                        [
                            ["formulatext: UPPER({name})", "is", nameItemFormatted]
                        ],
                    columns:
                        [
                            search.createColumn({
                                name: "itemid",
                                sort: search.Sort.ASC,
                                label: "Name"
                            }),
                            search.createColumn({ name: "displayname", label: "Display Name" })
                        ]
                });
                var searchResultCount = itemSearchObj.runPaged().count;
                log.debug("itemSearchObj result count", searchResultCount);

                if (searchResultCount > 0) {
                    throw "Existe este item"
                }
            }
        }

        return {  beforeSubmit }

    });
