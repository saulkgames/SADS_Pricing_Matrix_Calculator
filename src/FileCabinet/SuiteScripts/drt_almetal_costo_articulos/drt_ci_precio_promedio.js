/**
 *@NApiVersion 2.x
 *@NScriptType UserEventScript
 */
define(['N/record', 'N/log', 'N/search'],
    function (record, log, search) {
        function afterSubmit(context) {
            try {
                if (context.type !== context.UserEventType.DELETE) {
                    var nuevo_registro = context.newRecord;
                    var line_count = nuevo_registro.getLineCount({ //cuantas lineas 
                        sublistId: 'item'
                    });
                    var array_item = [];
                    var i = 0;
                    for (i = 0; i < line_count; i++) {
                        var id_articulo = nuevo_registro.getSublistValue({
                            sublistId: 'item',
                            fieldId: 'item',
                            line: i
                        });
                        var tipo_articulo = nuevo_registro.getSublistValue({
                            sublistId: 'item',
                            fieldId: 'itemtype',
                            line: i
                        });
                        log.audit({
                            title: 'id_articulo',
                            details: JSON.stringify(id_articulo)
                        });
                        array_item.push({
                            id: id_articulo,
                            type: tipo_articulo
                        });
                    }
                    var articulopromedio = searchItem(array_item);
                    if (articulopromedio.success) {
                        for (var item in articulopromedio.data) {
                            var id = record.submitFields({
                                //type: articulopromedio.data[item].itemtype,
                                type: record.Type.INVENTORY_ITEM,
                                id: item,
                                values: {
                                    custitem_drt_ci_precio_promedio: articulopromedio.data[item].promedio
                                },
                                options: {
                                    enableSourcing: false,
                                    ignoreMandatoryFields: true
                                }
                            });
                            log.audit({
                                title: 'id',
                                details: JSON.stringify(id)
                            });
                        }
                    }

                }
                log.audit({
                    title: 'line_count',
                    details: JSON.stringify(line_count)
                });


            } catch (error) {
                log.audit({
                    title: 'error aftersubmit',
                    details: JSON.stringify(error)
                });
            }



        }

        function searchItem(internalId) {
            try {
                var respuesta = {
                    success: false,
                    data: {}
                }; {
                    log.audit({
                        title: 'internalId',
                        details: JSON.stringify(internalId)
                    });
                    var numeroDetransacciones = 0;
                    var totalPeso = 0;
                    var array_filters = [];
                    for (var i = 0; i < internalId.length; i++) {
                        respuesta.data[internalId[i].id] = {
                            promedio: 0,
                            itemtype: internalId[i].type,
                            sumatoria: 0,
                            transacciones: 0
                        }

                        array_filters.push(internalId[i].id);
                  
                    }
                    log.debug("array_filters",array_filters)
                    var itemreceiptSearchObj = search.create({
                        type: "itemreceipt",
                        filters:
                        [
                           ["type","anyof","ItemRcpt"], 
                           "AND", 
                           ["anylineitem","anyof"].concat(array_filters), 
                           "AND", 
                           ["custcol_drt_ci_peso_real_1","greaterthan","0"]
                        ],
                        columns:
                        [
                           search.createColumn({
                              name: "custcol_drt_ci_peso_real_1",
                              summary: "AVG",
                              label: "Peso real"
                           }),
                           search.createColumn({
                              name: "item",
                              summary: "GROUP",
                              label: "Artículo"
                           })
                        ]
                     });
                    
                    var searchResultCount = itemreceiptSearchObj.runPaged().count;
                    log.debug("itemreceiptSearchObj result count", searchResultCount);
                    itemreceiptSearchObj.run().each(function (result) {
                        log.audit({
                            title: 'result',
                            details: JSON.stringify(result)
                        });
                        numeroDetransacciones++;

                        var item = result.getValue({
                            name: "item",
                            summary: "GROUP",
                            label: "Artículo"
                         }) || '';
                        var peso = result.getValue({
                            name: "custcol_drt_ci_peso_real_1",
                            summary: "AVG",
                            label: "Peso real"
                         }) || 0;

                        if (item && respuesta.data[item] && peso > 0) {
                            respuesta.data[item].sumatoria += parseFloat(peso);
                            respuesta.data[item].transacciones += 1;
                            
                        }
                        log.debug("respuesta",respuesta)
                        totalPeso = totalPeso + parseFloat(peso);
                        return true;
                    });


                }
                for (var elemnt in respuesta.data) {
                    respuesta.data[elemnt].promedio = respuesta.data[elemnt].sumatoria / respuesta.data[elemnt].transacciones;
                }
                respuesta.success = Object.keys(respuesta.data).length > 0;
            } catch (error) {
                log.error({
                    title: 'error searchItem',
                    details: JSON.stringify(error)
                });
            } finally {
                log.emergency({
                    title: 'respuesta searchItem',
                    details: JSON.stringify(respuesta)
                });
                return respuesta;
            }
        }
        return {
            afterSubmit: afterSubmit
        };
    });