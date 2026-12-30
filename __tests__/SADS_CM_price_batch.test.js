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

    const entriesOf = (count, reason, from = 0) =>
        Array.from({ length: count }, (_, index) => ({ id: String(100000 + from + index), reason }));

    it('bounds a large section to whole lines with totals per reason', () => {
        const entries = [...entriesOf(234, 'INACTIVE'), ...entriesOf(4246, 'MISSING_PRICE_FAMILY', 234)];

        const section = batch.buildSection('SKIPPED', entries, 900);
        const lines = section.text.split('\n');

        expect(section.truncated).toBe(true);
        expect(section.text.length).toBeLessThanOrEqual(batch.SKIPPED_SECTION_LIMIT);
        expect(lines[0]).toBe('SKIPPED total 4480 | INACTIVE 234 | MISSING_PRICE_FAMILY 4246');
        expect(lines[lines.length - 1]).toBe('Complete list: file 900');
        lines.slice(1, -1).forEach((line, index) => {
            expect(line).toBe(`SKIPPED ${entries[index].id}: ${entries[index].reason}`);
        });
        const csv = batch.buildDetailCsv('SKIPPED', entries).trim().split('\n');
        expect(csv[0]).toBe('internalid,status,reason');
        expect(csv).toHaveLength(4481);
        expect(csv[4480]).toBe('104479,SKIPPED,MISSING_PRICE_FAMILY');
    });

    it('keeps a small section complete and returns nothing without entries', () => {
        expect(batch.buildSection('FAILED', [{ id: '10', reason: 'NOT_FOUND' }])).toEqual({
            text: 'FAILED total 1 | NOT_FOUND 1\nFAILED 10: NOT_FOUND',
            truncated: false
        });
        expect(batch.buildSection('SKIPPED', [])).toEqual({ text: '', truncated: false });
    });

    it('keeps two full sections within the detail limit', () => {
        const failed = batch.buildSection('FAILED', entriesOf(5000, 'NOT_FOUND'), 901);
        const skipped = batch.buildSection('SKIPPED', entriesOf(5000, 'INACTIVE'), 900);

        const detail = batch.joinDetail([failed.text, skipped.text]);

        expect(failed.text.length).toBeLessThanOrEqual(batch.FAILED_SECTION_LIMIT);
        expect(detail).toBe(`${failed.text}\n${skipped.text}`);
        expect(detail.length).toBeLessThanOrEqual(batch.DETAIL_LIMIT);
        expect(batch.DETAIL_LIMIT).toBe(50000);
    });

    it('cuts an oversized detail at a line end', () => {
        const detail = batch.joinDetail(['ERROR', `${'x'.repeat(100)}\n`.repeat(600)]);

        expect(detail.length).toBeLessThanOrEqual(batch.DETAIL_LIMIT);
        expect(detail.endsWith('x'.repeat(100))).toBe(true);
    });
});
