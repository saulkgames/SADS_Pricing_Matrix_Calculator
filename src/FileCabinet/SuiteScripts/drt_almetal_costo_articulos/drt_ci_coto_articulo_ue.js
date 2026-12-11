/**
 *@NApiVersion 2.x
 *@NScriptType UserEventScript
 */
 define(['N/record', 'N/currency'], function (record, currency) {
    function afterSubmit(context) 
    {
        try
        {
            log.audit({
                title: 'context.type',
                details: JSON.stringify(context.type)
        });
            if (context.type == context.UserEventType.CREATE || context.type == context.UserEventType.EDIT || context.type == context.UserEventType.XEDIT) {
                var new_record = context.newRecord;
                var objsubmit = {};
                var precio_final_almacenado = new_record.getValue('custitem11') || 0;
                var precio_cargos_almacenado = new_record.getValue('custitem_alm_preciofinal_cargos')||0;
                

                var record_id = new_record.id || "";
                var record_type = new_record.type || "";
               
              	log.audit({
                    title: 'record_id: ' + record_id + ' record_type: ' + record_type,
                    details: JSON.stringify(objsubmit)
                });
                
                if (record_id && record_type, Object.keys(objsubmit).length > 0) {
                    // // var id = record.submitFields({
                    // //     type: record_type,
                    // //     id: record_id,
                    // //     values: objsubmit,
                    // //     options: {
                    // //         enableSourcing: false,
                    // //         ignoreMandatoryFields : true
                    // //     }
                    // // });
                    // log.audit({title:'id',details:JSON.stringify(id)});
                    var objRecord = record.load({
                        type: record_type,
                        id: record_id,
                        isDynamic: true,
                    });
                    for (var submitFields in objsubmit) {
                        objRecord.setValue({
                            fieldId: submitFields,
                            value: objsubmit[submitFields],
                            ignoreFieldChange: true
                        });
                    }
                    if (objsubmit.custitem11 && objsubmit.custitem_alm_preciofinal_cargos) {
                        // objRecord.selectLine({
                        //     sublistId: 'price1',
                        //     line: 0
                        // });

                        // objRecord.setCurrentSublistValue({
                        //     sublistId: 'price1',
                        //     fieldId: 'price_1_',
                        //     value: objsubmit.custitem_drt_ci_precio_integrado
                        // }) || '';
                        setPriceLevel(objRecord, 'price1', 0, 'price_1_', objsubmit.custitem11);
                        setPriceLevel(objRecord, 'price1', 0, 'price_5_', objsubmit.custitem_alm_preciofinal_cargos);
                        // setPriceLevel(objRecord, 'price1', 1, 'price_1_', objsubmit.custitem_drt_ci_precio_integrado * 1.20);
                        // setPriceLevel(objRecord, 'price1', 2, 'price_1_', objsubmit.custitem_drt_ci_precio_integrado * 1.15);
                        // setPriceLevel(objRecord, 'price1', 3, 'price_1_', objsubmit.custitem_drt_ci_precio_integrado * 1.10);
                        // setPriceLevel(objRecord, 'price1', 4, 'price_1_', objsubmit.custitem_drt_ci_precio_integrado * 1.05);

                    }
                    log.audit({
                        title: 'objsubmit',
                        details: JSON.stringify(objsubmit)
                    });
                    var recordId = objRecord.save({
                        enableSourcing: false,
                        ignoreMandatoryFields: true
                    });
                    log.audit({
                        title: 'recordId',
                        details: JSON.stringify(recordId)
                    });
                }
            }
        } catch (errorafterSubmit) {
            log.error({
                title: 'errorafterSubmit',
                details: JSON.stringify(errorafterSubmit)
            });
        }

    }

    function setPriceLevel(
        param_objRecord,
        param_sublistId,
        param_line,
        param_fieldId,
        param_value
    ) {
        try {
            if (
                param_objRecord &&
                param_sublistId &&
                param_line >= 0 &&
                param_fieldId &&
                param_value
            ) {
                param_objRecord.selectLine({
                    sublistId: param_sublistId,
                    line: param_line
                });

                param_objRecord.setCurrentSublistValue({
                    sublistId: param_sublistId,
                    fieldId: param_fieldId,
                    value: param_value
                }) || '';
            }

        } catch (error) {
            log.error({
                title: 'error',
                details: JSON.stringify(error)
            });
        }
    }

    return {
        afterSubmit: afterSubmit
    }
});