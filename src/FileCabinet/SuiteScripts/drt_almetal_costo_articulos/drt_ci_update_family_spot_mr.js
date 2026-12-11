/**
 *@NApiVersion 2.x
 *@NScriptType MapReduceScript
 */
define(['N/search', 'N/record', 'N/runtime'],
    function (search, record, runtime) {

        function getInputData() {
            try {
                var respuesta = '';
                var customParamdatosModificados = runtime.getCurrentScript().getParameter({
                    name: 'custscript_drt_ci_datos_modificados'
                }) || '';
                var array_filters = [];
                if (customParamdatosModificados) {
                    customParamdatosModificados = JSON.parse(customParamdatosModificados);
                    for (var i = 0; i < customParamdatosModificados.length; i++) {
                        array_filters.push(['custitem_drt_ci_familia', search.Operator.IS, customParamdatosModificados[i].sublist_familia]);
                        array_filters.push('or');
                    }
                }
                log.audit({
                    title: 'customParamdatosModificados',
                    details: JSON.stringify(customParamdatosModificados)
                });
                if (array_filters.length > 1) {
                    array_filters.pop();
                    log.audit({
                        title: 'array_filters',
                        details: JSON.stringify(array_filters)
                    });
                    respuesta = search.create({
                        type: search.Type.ITEM,
                        columns: [
                            'type',
                            'custitem_drt_ci_familia',
                        ],
                        filters: array_filters
                    })
                };


            } catch (error) {
                log.error({
                    title: 'error getInputData',
                    details: JSON.stringify(error)
                });
            } finally {
                return respuesta;
            }

        }

        function map(context) {
            try {
                var objvalue = JSON.parse(context.value)
                context.write({
                    key: objvalue.id,
                    value: objvalue
                });
            } catch (error) {
                log.error({
                    title: 'error map',
                    details: JSON.stringify(error)
                });
            }

        }

        function reduce(context) {
            try {
                var recordData = context.values;
                var customParamdatosModificados = runtime.getCurrentScript().getParameter({
                    name: 'custscript_drt_ci_datos_modificados'
                }) || '';



                if (customParamdatosModificados) {
                    customParamdatosModificados = JSON.parse(customParamdatosModificados);
                    log.audit({
                        title: 'customParamdatosModificados',
                        details: JSON.stringify(customParamdatosModificados)
                    });

                    for (var ids in recordData) {
                        try {
                            for (var i = 0; i < customParamdatosModificados.length; i++) {
                                customParamdatosModificados[i].sublist_familia,
                                    customParamdatosModificados[i].sublist_precio
                            }
                            var objupdate = {
                                custitem_drt_ci_precio_spot: ''
                            };
                            var data = JSON.parse(recordData[ids]);
                            log.emergency({
                                title: 'data',
                                details: JSON.stringify(data)
                            });


                        } catch (error) {
                            log.error({
                                title: 'error reduce',
                                details: JSON.stringify(error)
                            });

                        } finally {
                            log.audit({
                                title: 'objupdate',
                                details: JSON.stringify(objupdate)
                            });
                            if (data.recordType && data.id && Object.keys(objupdate).length > 0 && false) {
                                var recordUpdate = record.submitFields({
                                    type: data.recordType,
                                    id: data.id,
                                    values: objupdate,
                                    options: {
                                        enableSourcing: true,
                                        ignoreMandatoryFields: true
                                    }
                                });
                                log.audit({
                                    title: 'recordUpdate',
                                    details: JSON.stringify(recordUpdate)
                                });
                            }

                        }
                    }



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
            summarize: summarize
        }
    });