/**
 *@NApiVersion 2.x
 *@NScriptType Suitelet
 */
define(
    [
        'N/ui/serverWidget',
        'N/record',
        'N/file',
        'N/search',
        'N/task'
    ],
    function (
        serverWidget,
        record,
        file,
        search,
        task
    ) {
        function onRequest(context) {
            try {
                if (context.request.method === 'GET') {
                    // printForm(context);
                    var form = serverWidget.createForm({
                        title: 'DRT CI - Actualizar Precio de Familia'
                    });
                    form.addSubmitButton({
                        label: 'Actualizar' //NOMBRE DEL BOTON
                    });
                    var field_add = form.addField({ //agregar un campo al formulario
                        id: 'custpage_familia_metal', //nombre del id unico  
                        type: serverWidget.FieldType.TEXTAREA, //tipo de campo 
                        label: 'Familia de Metales'
                    });

                    var datos = execute();

                    if (datos.success) {

                        var sublist = form.addSublist({
                            id: 'sublist_familia',
                            type: serverWidget.SublistType.INLINEEDITOR,
                            label: 'Precio de Familia'
                        });
                        sublist.addField({
                            id: 'sublist_familia',
                            type: serverWidget.FieldType.SELECT,
                            label: 'Familia',
                            source: 'customrecord_drt_ci_familia'
                        }).updateDisplayType({
                            displayType: "DISABLED"
                        });

                        sublist.addField({
                            id: 'sublist_precio',
                            type: serverWidget.FieldType.FLOAT,
                            label: 'Precio'
                        });
                        var linea = 0;
                        for (var i in datos.data) {
                            sublist.setSublistValue({
                                id: 'sublist_familia',
                                line: linea,
                                value: datos.data[i].sublist_familia
                            });
                            sublist.setSublistValue({
                                id: 'sublist_precio',
                                line: linea,
                                value: datos.data[i].sublist_precio
                            });
                            linea++;
                        }

                    }


                    var data = updatefamily();
                    field_add.defaultValue = JSON.stringify(execute());
                    context.response.writePage(form);
                } else {
                    var array_change_price = [];
                    var datos_orginales = execute();
                    var datos_nuevos = leerSublista(context, 'sublist_familia',
                        ["sublist_precio", 'sublist_familia']);
                    var datos_modificados = [];
                    for (var j in datos_nuevos.data) {
                        if (datos_nuevos.data[j].sublist_familia && datos_nuevos.data[j].sublist_precio && datos_orginales.data[datos_nuevos.data[j].sublist_familia].sublist_precio && datos_nuevos.data[j].sublist_precio != datos_orginales.data[datos_nuevos.data[j].sublist_familia].sublist_precio) {
                            datos_modificados.push({
                                sublist_familia: datos_nuevos.data[j].sublist_familia,
                                sublist_precio: datos_nuevos.data[j].sublist_precio
                            })


                        }

                    }
                    var id_proceso_de_actaulizacion = ejecutar_map_reduce(datos_modificados);

                    context.response.write(JSON.stringify({
                        datos_orginales: datos_orginales,
                        datos_nuevos: datos_nuevos,
                        datos_modificados: datos_modificados,
                        id_proceso_de_actaulizacion: id_proceso_de_actaulizacion
                    }));

                }

            } catch (error) {
                log.audit({
                    title: 'error',
                    details: JSON.stringify(error)
                });
                var form = serverWidget.createForm({
                    title: 'DRT CI - error Precio de Familia'
                });

                var field_add = form.addField({ //agregar un campo al formulario
                    id: 'custpage_error', //nombre del id unico  
                    type: serverWidget.FieldType.TEXTAREA, //tipo de campo 
                    label: 'error'
                });
                field_add.defaultValue = JSON.stringify(error);
                context.response.writePage(form);
            }
        }

        function ejecutar_map_reduce(datos_modificados) {
            try {
                var mrTask = task.create({
                    taskType: task.TaskType.MAP_REDUCE,
                    scriptId: 'customscript_drt_ci_update_family_spot',
                    deploymentId: 'customdeploydrt_ci_update_family_spot_mr',
                    params: {
                        custscript_drt_ci_datos_modificados: datos_modificados
                    }

                });
                var mrTaskId = mrTask.submit();
                //var taskStatus = task.checkStatus(mrTaskId);
                return mrTaskId;
            } catch (error) {
                log.audit({
                    title: 'error',
                    details: JSON.stringify(error)
                });
            }

        }

        function leerSublista(context, param_sublistid, param_array_columnas) {
            try {
                var respuesta = {
                    success: false,
                    data: {}
                };
                // nlapiGetLineItemValue('price1','price_1_',1)
                var numero_linea = context.request.getLineCount({
                    group: param_sublistid
                });
                for (var renglon = 0; renglon < numero_linea; renglon++) {
                    respuesta.data[renglon] = {};
                    for (var columna in param_array_columnas) {
                        respuesta.data[renglon][param_array_columnas[columna]] = context.request.getSublistValue({
                            group: param_sublistid,
                            name: param_array_columnas[columna],
                            line: renglon
                        }) || 0;
                    }
                }
                respuesta.success = Object.keys(respuesta.data).length > 0;
            } catch (error) {
                log.error({
                    title: 'error',
                    details: JSON.stringify(error)
                });
            } finally {
                log.emergency({
                    title: 'respuesta leerSublista',
                    details: JSON.stringify(respuesta)
                });
                return respuesta;
            }
        }

        function execute() {
            try {
                var respuesta = {
                    success: false,
                    data: {}
                };
                var mySearch = search.create({
                    type: 'customrecord_drt_ci_familia',
                    columns: [
                        search.createColumn({
                            name: 'name'
                        }),
                        search.createColumn({
                            name: 'custrecord_drt_fam_precio'
                        }),
                    ],
                    filters: [

                        search.createFilter({
                            name: 'isinactive',
                            operator: search.Operator.IS,
                            values: 'F'
                        }),
                    ]
                });
                var result = mySearch.run().getRange(0, 1000);
                for (var i = 0; i < result.length; i++) {
                    respuesta.data[result[i].id] = {
                        sublist_name: result[i].getValue({
                            name: "name",
                        }) || '',
                        sublist_precio: result[i].getValue({
                            name: 'custrecord_drt_fam_precio',
                        }) || '',
                        sublist_familia: result[i].id
                    }
                }
                respuesta.success = Object.keys(respuesta.data).length > 0;
                log.audit({
                    title: 'respuesta',
                    details: JSON.stringify(respuesta)
                });
            } catch (error) {
                log.audit({
                    title: 'error',
                    details: JSON.stringify(error)
                });
            } finally {
                return respuesta;
            }
        }

        function printForm(context) {
            try {
                var respuesta = {
                    success: false,
                    data: {}
                };

                // // var form = serverWidget.createForm({
                // //     title: 'DRT CS - Metadata'
                // // });
                // // var objField = [{
                // //     id: 'custpage_currencyfield',
                // //     type: serverWidget.FieldType.CURRENCY,
                // //     label: 'Currency',
                // //     seleccion: [],
                // //     defaultValue: '1',
                // //     add: 'addField',
                // //     field: [],
                // // }, {
                // //     id: 'custpage_selectfield',
                // //     type: serverWidget.FieldType.SELECT,
                // //     label: 'SELECT',
                // //     seleccion: [{
                // //         value: 'a',
                // //         text: 'Albert'
                // //     }, {
                // //         value: 'b',
                // //         text: 'bert'
                // //     }],
                // //     defaultValue: '',
                // //     add: 'addField',
                // //     field: [],
                // // }, {
                // //     id: 'sublist_conciliados',
                // //     type: serverWidget.SublistType.LIST,
                // //     label: 'Documentos Conciliados',
                // //     seleccion: [],
                // //     defaultValue: '',
                // //     add: 'addSublist',
                // //     field: [{
                // //         id: 'sublist_uuid',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'UUID',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_rfc_emisor',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Rfc Emisor',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_nombre_emisor',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Nombre Emisor',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_rfc_receptor',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Rfc Receptor',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_nombre_receptor',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Nombre Receptor',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_rfc_pac',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Rfc Pac',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_fecha_emision',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Fecha Emision',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_fecha_certificacion_sat',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Fecha Certificacion Sat',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_monto',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Monto',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_efecto_comprobante',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Efecto Comprobante',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_estatus',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Estatus',
                // //         sublist: []
                // //     }, {
                // //         id: 'sublist_fecha_cancelacion',
                // //         type: serverWidget.FieldType.TEXT,
                // //         label: 'Fecha Cancelacion',
                // //         sublist: []
                // //     }]

                // // }];




                // for (var field in objField) {
                //     var field_add = form[objField[field].add]({
                //         id: objField[field].id,
                //         type: objField[field].type,
                //         label: objField[field].label
                //     });
                //     for (var value = 0; value < objField[field].seleccion.length; value++) {
                //         field_add.addSelectOption(objField[field].seleccion[value]);
                //     }
                //     if (objField[field].defaultValue) {
                //         field_add.defaultValue = objField[field].defaultValue;
                //     }
                //     for (var campo in objField[field].field) {
                //         field_add.addField({
                //             id: objField[field].field[campo].id,
                //             type: objField[field].field[campo].type, //agregar campos
                //             label: objField[field].field[campo].label,
                //         });
                //     }
                // }

                // var datos = [];
                // var datos_metadata = metadataFile(12053);
                // if (datos_metadata.success) {
                //     datos = datos_metadata.data;
                // }

                // log.audit({
                //     title: 'datos',
                //     details: JSON.stringify(datos)
                // });
                // var sublist = form.getSublist({
                //     id: 'sublist_conciliados'
                // });

                // for (var i = 0; i < datos.length; i++) {
                //     for (var field in datos[i]) {
                //         if (field && datos[i][field]) {
                //             sublist.setSublistValue({ //insertar inf 
                //                 id: field,
                //                 line: i,
                //                 value: datos[i][field]
                //             });
                //         }
                //     }
                // }

                form.addSubmitButton({
                    label: 'Procesar'
                });
                respuesta.success = Object.keys(respuesta.data).length > 0;
            } catch (error) {
                log.error({
                    title: 'error',
                    details: JSON.stringify(error)
                });
                var form = serverWidget.createForm({
                    title: 'DRT CS - Metadata ERROR'
                });
                var field_add = form.addField({
                    id: 'custpage_error',
                    type: serverWidget.FieldType.TEXTAREA,
                    label: 'ERROR'
                });

                field_add.defaultValue = JSON.stringify(error);
            } finally {
                log.emergency({
                    title: 'respuesta printForm',
                    details: JSON.stringify(respuesta)
                });
                context.response.writePage(form);
                return respuesta;
            }
        }

        function metadataFile(param_file_id) {
            try {
                var respuesta = {
                    success: false,
                    data: []
                };
                log.audit({
                    title: 'param_file_id',
                    details: JSON.stringify(param_file_id)
                });
                var objFile = file.load({
                    id: param_file_id
                });
                var contenFile = objFile.getContents();
                log.audit({
                    title: 'contenFile',
                    details: JSON.stringify(contenFile)
                });

                var iterator = objFile.lines.iterator();
                log.audit({
                    title: 'iterator',
                    details: JSON.stringify(iterator)
                });

                iterator.each(function (line) {
                    var lineValues = line.value.split('~');
                    log.audit({
                        title: 'lineValues linea 0',
                        details: JSON.stringify(lineValues)
                    });
                    return false;
                });

                iterator.each(function (line) {
                    var lineValues = line.value.split('~');
                    log.audit({
                        title: 'lineValues',
                        details: JSON.stringify(lineValues)
                    });
                    respuesta.data.push({
                        sublist_uuid: lineValues[0] || 0,
                        sublist_rfc_emisor: lineValues[1] || 0,
                        sublist_nombre_emisor: lineValues[2] || 0,
                        sublist_rfc_receptor: lineValues[3] || 0,
                        sublist_nombre_receptor: lineValues[4] || 0,
                        sublist_rfc_pac: lineValues[5] || 0,
                        sublist_fecha_emision: lineValues[6] || 0,
                        sublist_fecha_certificacion_sat: lineValues[7] || 0,
                        sublist_monto: lineValues[8] || 0,
                        sublist_efecto_comprobante: lineValues[9] || 0,
                        sublist_estatus: lineValues[10] || 0,
                        sublist_fecha_cancelacion: lineValues[11] || 0,
                    });
                    return true;
                });

                respuesta.success = respuesta.data.length > 0;
            } catch (error) {
                log.error({
                    title: 'error',
                    details: JSON.stringify(error)
                });
            } finally {
                log.emergency({
                    title: 'respuesta metadataFile',
                    details: JSON.stringify(respuesta)
                });
                return respuesta;
            }
        }

        function updatefamily() {
            try {
                var respuesta = '';
                var customrecord_drt_ci_familiaSearchObj = search.create({
                    type: "customrecord_drt_ci_familia",
                    filters: [],
                    columns: [
                        search.createColumn({
                            name: "name",
                            sort: search.Sort.ASC,
                            label: "Name"
                        }),
                        search.createColumn({
                            name: "scriptid",
                            label: "Script ID"
                        }),
                        search.createColumn({
                            name: "custrecord_drt_fam_precio",
                            label: "DRT FAM - Precio"
                        })
                    ]
                });
                var searchResultCount = customrecord_drt_ci_familiaSearchObj.runPaged().count;
                log.debug("customrecord_drt_ci_familiaSearchObj result count", searchResultCount);
                customrecord_drt_ci_familiaSearchObj.run().each(function (result) {
                    // .run().each has a limit of 4,000 results
                    log.audit({
                        title: 'result',
                        details: JSON.stringify(result)
                    });
                    respuesta += JSON.stringify(result);
                    return true;
                });
            } catch (error) {
                log.audit({
                    title: 'error',
                    details: JSON.stringify(error)
                });
            }
            return respuesta;

        }

        return {
            onRequest: onRequest
        }

    })