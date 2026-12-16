/******************************************************************
 * * DisrupTT * DisrupTT Developers *
 * ****************************************************************
 * Date: 06/2024
 * Script name:
 * Script id:
 * Deployment id:
 * Applied to:
 * File: drt_item_cm.js
 ******************************************************************/
/**
 * @NApiVersion 2.1
 */
define([
    'N/record',
    'N/redirect',
    'N/runtime',
    'N/search',
],
    /**
 * @param{record} record
 * @param{redirect} redirect
 * @param{runtime} runtime
 * @param{search} search
 */
    (
        record,
        redirect,
        runtime,
        search,
    ) => {

        const setPreciosFinales = (scriptContext, beforeLoad) => {
            /**Funcionalidad para setear los datos de precio final almacenado y precio final cargos almacenado a la lista de precios.*/
            try {
                const newRecord = scriptContext.newRecord;
                const recordId = newRecord.id;
                const recordType = newRecord.type;

                let priceLevelArray = [ //Array para identificar los niveles de precio que se verán afectados.
                    1, //Precio base
                    6, //SUBSIDIARIAS
                ];

                // const precioFinalAlmacenado = Number(newRecord.getValue({fieldId: 'custitem_alm_preciofinal_almacenado'})) || 0; //Precio final almacenado SBX
                // const precioFinalCargosAlmacenado = Number(newRecord.getValue({fieldId: 'custitem11'})) * 1.05 || 0; //Precio Final Cargos Almacenados SBX
                const precioFinalAlmacenado = Number(newRecord.getValue({fieldId: 'custitem11'})) || 0; //Precio final almacenado
                const precioFinalCargosAlmacenado = Number(newRecord.getValue({fieldId: 'custitem_alm_preciofinal_cargos'})) * 1.05 || 0; //Precio Final Cargos Almacenados
                log.debug(`precioFinalAlmacenado: ${precioFinalAlmacenado}`, `precioFinalCargosAlmacenado: ${precioFinalCargosAlmacenado}`);

                const itemRecord = record.load({
                    type: recordType,
                    id: recordId,
                });

                const nivelPrecioMXN = 'price1';

                const lineasNivelPrecioMXN = itemRecord.getLineCount({
                    sublistId: nivelPrecioMXN,
                });

                for(let i = 0; i < lineasNivelPrecioMXN; i++){
                    const priceLevel = Number(itemRecord.getSublistValue({
                        sublistId: nivelPrecioMXN,
                        fieldId: 'pricelevel',
                        line: i
                    }));

                    const priceLevelName = itemRecord.getSublistValue({
                        sublistId: nivelPrecioMXN,
                        fieldId: 'pricelevelname',
                        line: i
                    });

                    if(!!priceLevelArray.includes(priceLevel)){                       
                        const precioFinal = priceLevel == 1 ? precioFinalAlmacenado : precioFinalCargosAlmacenado;
                        log.debug(`priceLevel: ${priceLevel}`, `priceLevelName: ${priceLevelName} | precioFinal ${precioFinal}`);

                        itemRecord.setSublistValue({
                            sublistId: nivelPrecioMXN,
                            fieldId: 'price_1_',
                            line: i,
                            value: precioFinal
                        });
                    }
                }

                const registroActualizado = itemRecord.save({
                    enableSourcing: true,
                    ignoreMandatoryFields: true
                });

                log.debug(`registroActualizado`, `${recordType}: ${registroActualizado}`);

                if (!!beforeLoad && beforeLoad != 'false') { //Validación de redirect, evita actualizar manualmente el pago para setear el dato de creado por.
                    const parms = scriptContext.request.parameters;
                    const reload = parms.rtcb;
                    if(!reload){
                        redirect.toRecord({
                            type: recordType,
                            id: recordId,
                            parameters: {
                                'rtcb': false
                            }
                        });
                    }
                }

            } catch (error) {
                log.error(`setPreciosFinales`, `${JSON.stringify(error)}`);
            }
        }

        return {
            setPreciosFinales,
        }

    });
