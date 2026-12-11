/**
 *@NApiVersion 2.x
 *@NScriptType MapReduceScript
 */
define(['N/search',
        'N/record'
    ],
    function (search, record) {
        function getInputData() {
            try {
                var mySearch = search.load({
                    id: 'customsearch_drt_ci_articulos_dolar'

                });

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
                log.audit({
                    title: ' context map ',
                    details: JSON.stringify(context)
                });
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
                        if (data.recordType && data.id) {
                            var objRecord = record.load({
                                type: data.recordType,
                                id: data.id,
                                isDynamic: true,
                            });
                            var recordId = objRecord.save({
                                enableSourcing: false,
                                ignoreMandatoryFields: true
                            }) || "";
                            log.audit({
                                title: 'recordId',
                                details: JSON.stringify(recordId)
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