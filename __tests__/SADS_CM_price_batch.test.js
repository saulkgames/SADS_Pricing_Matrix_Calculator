import batch from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CM_price_batch';

// Plan reference case: quote 25.10, margin 25.
const ROW = {
    id: 10,
    isinactive: 'F',
    custitem_pfp_famprecios_: 1,
    custitem_pfp_fammargenes_: 2,
    custitem_moneda_cotizacion: 1,
    custitem_alm_articulo_conversionunidad: 1193.4,
    custitem_drt_ci_precio_teorico: 1,
    custitem_cargofijo_flete: 2339.06,
    custitem_drt_ci_cargo_seguro: 0.01,
    quote: 25.1,
    margin: 25
};
const LINE = '10,25.10,25,32616.33,43488.50,0,MXN,1,43488.50,0,MXN,6,35225.64,43488.50';
// NetSuite stores Cost Estimate in the base unit: 43488.50 / 2 = 21744.25.
const SALE_CONVERSION = 2;
const BACK = {
    id: 10,
    quote: 25.1,
    margin: 25,
    cargos: 32616.33,
    finalPrice: 43488.5,
    level1: 43488.5,
    level6: 35225.64,
    costEstimate: 43488.5 / SALE_CONVERSION,
    saleConversion: SALE_CONVERSION
};

describe('SADS_CM_price_batch', () => {
    it('builds the reference case row with cost equal to the price without margin', () => {
        const built = batch.buildBatch([ROW], {});

        expect(built.csv).toBe(`${batch.HEADERS.join(',')}\n${LINE}\n`);
        expect(built.written).toEqual(['10']);
        expect(built.skipped).toEqual([]);
    });

    it('skips inactive items and items the engine rejects, and ignores a repeated ID', () => {
        const built = batch.buildBatch(
            [{ ...ROW, id: 11, isinactive: 'T' }, { ...ROW, id: 12, margin: null }, ROW, ROW],
            {}
        );

        expect(built.written).toEqual(['10']);
        expect(built.skipped).toEqual([
            { id: '11', reason: 'INACTIVE' },
            { id: '12', reason: 'INVALID_MARGIN' }
        ]);
    });

    it('confirms a read-back equal to the CSV', () => {
        const written = batch.parseCsv(batch.buildBatch([ROW], {}).csv);

        expect(batch.reconcile(written, [BACK])).toEqual({ updated: ['10'], failed: [] });
    });

    it('reports the values that differ, an empty value and a missing item', () => {
        const written = batch.parseCsv(batch.buildBatch([ROW, { ...ROW, id: 13 }], {}).csv);

        expect(batch.reconcile(written, [{ ...BACK, level6: 35225.65, costEstimate: null }]).failed).toEqual([
            { id: '10', reason: 'MISMATCH level6 costEstimate' },
            { id: '13', reason: 'NOT_FOUND' }
        ]);
    });

    it('reports Cost Estimate when the sale unit conversion is missing', () => {
        const written = batch.parseCsv(batch.buildBatch([ROW], {}).csv);

        expect(batch.reconcile(written, [{ ...BACK, saleConversion: null }]).failed).toEqual([
            { id: '10', reason: 'MISMATCH costEstimate' }
        ]);
    });

    it('derives the final status from the counts', () => {
        expect(batch.finalStatus(3, 0)).toBe('succeeded');
        expect(batch.finalStatus(2, 1)).toBe('partial');
        expect(batch.finalStatus(0, 3)).toBe('failed');
    });
});
