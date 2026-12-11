/**
 *@NApiVersion 2.x
 *@NScriptType MapReduceScript
 */
define([
    'N/search',
    'N/record'
], function (
    search,
    record
) {

    function getInputData() {
        try {
            var mySearch = search.load({
                id: 'customsearch_drt_margen'

            });
            var param_array_data = [{
                    name: "itemid",
                },
                {
                    name: "displayname",
                },
                {
                    name: "salesdescription",
                },
                {
                    name: "type",
                },
                {
                    name: "custitem_drt_ci_margen_para_venta",
                },
                {
                    name: "custrecord_drt_ci_m_margen",
                    join: "CUSTITEM_PFP_FAMMARGENES_",
                }
            ];
            for (var fild in param_array_data) {
                mySearch.columns.push(
                    search.createColumn(
                        param_array_data[fild]
                    ));
            }

        } catch (error) {
            log.error({
                title: 'error getInputData',
                details: JSON.stringify(error)
            });
        } finally {
            return mySearch;
        }

    }

    function map(context) {
        try {
            var objvalue = JSON.parse(context.value)
        } catch (error) {
            log.error({
                title: 'error map',
                details: JSON.stringify(error)
            });

        } finally {
            context.write({
                key: objvalue.id,
                value: objvalue
            });
        }

    }

    function reduce(context) {
        try {
            var recordData = context.values;
            for (var ids in recordData) {
                try {
                    var data = JSON.parse(recordData[ids]);
                    log.emergency({
                        title: 'data',
                        details: JSON.stringify(data)
                    });
                    var value = data.values['custrecord_drt_ci_m_margen.CUSTITEM_PFP_FAMMARGENES_'] || '';
                    if (data.recordType && data.id && value) {
                        // var id_ubpdate = record.submitFields({
                        //     type: data.recordType,
                        //     id: data.id,
                        //     values: {
                        //         "custitem_drt_ci_margen_para_venta": value,
                        //     },
                        //     options: {
                        //         enableSourcing: false,
                        //         ignoreMandatoryFields: true
                        //     }
                        // });



                        var objRecord = record.load({
                            type: data.recordType,
                            id: data.id,
                            isDynamic: true,
                        });

                        objRecord.setValue({
                            fieldId: 'custitem_drt_ci_margen_para_venta',
                            value: value,
                            ignoreFieldChwange: true
                        });

                        var id_ubpdate = objRecord.save({
                            enableSourcing: true,
                            ignoreMandatoryFields: true
                        });

                        log.audit({
                            title: 'id_ubpdate',
                            details: JSON.stringify(id_ubpdate)
                        });

                        log.audit({
                            title: 'id_ubpdate',
                            details: JSON.stringify(id_ubpdate)
                        });
                    }

                } catch (error) {
                    log.error({
                        title: 'error reduce',
                        details: JSON.stringify(error)
                    });

                } finally {}
            }
        } catch (error) {
            log.error({
                title: 'error reduce',
                details: JSON.stringify(error)
            });
        }
    }

    function summarize(context) {
        try {
            log.audit({
                title: ' context summary ',
                details: JSON.stringify(context)
            });

            log.audit({
                title: 'Usage units consumed',
                details: context.usage
            });
            log.audit({
                title: 'Concurrency',
                details: context.concurrency
            });
            log.audit({
                title: 'Number of yields',
                details: context.yields
            });


            var text = '';
            var totalKeysSaved = 0;
            context.output.iterator().each(function (key, value) {
                text += (key + ' ' + value + '\n');
                totalKeysSaved++;
                return true;
            });


            log.audit({
                title: 'Unique number of letters used in string',
                details: totalKeysSaved
            });


        } catch (error) {
            log.error({
                title: 'error summarize',
                details: JSON.stringify(error)
            });
        }

    }

    return {
        getInputData: getInputData,
        map: map,
        reduce: reduce,
        summarize: summarize,
    }
});