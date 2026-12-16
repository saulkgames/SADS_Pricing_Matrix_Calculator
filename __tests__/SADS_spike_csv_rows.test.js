import csvRows from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/spike/SADS_CM_spike_csv_rows';

const ITEM = { id: 13794, quote: 17.85, margin: 25, custitem11: 4953.5, cargos: 3526.2 };

describe('HEADERS', () => {
    it('matches the column names of the saved import, with no leading space', () => {
        expect(csvRows.HEADERS).toEqual([
            'internalid',
            'custitemalm_articulo_preciocotizacion',
            'custitem_drt_ci_margen_para_venta',
            'custitem_alm_preciofinal_cargos',
            'custitem11',
            'Item Pricing 1: Quantity',
            'Item Pricing 1: Price Currency',
            'Item Pricing 1: Price Level',
            'Item Pricing 1: Price',
            'Item Pricing 2: Quantity',
            'Item Pricing 2: Price Currency',
            'Item Pricing 2: Price Level',
            'Item Pricing 2: Price'
        ]);
        csvRows.HEADERS.forEach((header) => expect(header).toBe(header.trim()));
    });
});

describe('buildRow', () => {
    it('applies the test rule: +0.25, final rounded up to 0.25, level 6 = cargos x 1.08', () => {
        const row = csvRows.buildRow(ITEM);
        expect(row.internalid).toBe('13794');
        expect(row.custitemalm_articulo_preciocotizacion).toBe('17.85');
        expect(row.custitem_drt_ci_margen_para_venta).toBe('25');
        expect(row.custitem11).toBe('4953.75');
        expect(row.custitem_alm_preciofinal_cargos).toBe('3526.45');
        expect(row['Item Pricing 1: Price']).toBe('4953.75');
        expect(row['Item Pricing 2: Price']).toBe('3808.57');
    });

    it('writes quantity 0, currency MXN and price level internal IDs 1 and 6', () => {
        const row = csvRows.buildRow(ITEM);
        expect(row['Item Pricing 1: Quantity']).toBe('0');
        expect(row['Item Pricing 2: Quantity']).toBe('0');
        expect(row['Item Pricing 1: Price Currency']).toBe('MXN');
        expect(row['Item Pricing 2: Price Currency']).toBe('MXN');
        expect(row['Item Pricing 1: Price Level']).toBe('1');
        expect(row['Item Pricing 2: Price Level']).toBe('6');
    });

    it('throws when an original value is not a positive number', () => {
        expect(() => csvRows.buildRow({ ...ITEM, cargos: 0 })).toThrow();
        expect(() => csvRows.buildRow({ ...ITEM, custitem11: 'abc' })).toThrow();
    });
});

describe('validateRow', () => {
    it('accepts a row built by buildRow', () => {
        expect(csvRows.validateRow(csvRows.buildRow(ITEM))).toEqual({ ok: true, errors: [] });
    });

    it('rejects an unknown column, such as a header with a leading space', () => {
        const row = csvRows.buildRow(ITEM);
        row[' custitem11'] = row.custitem11;
        expect(csvRows.validateRow(row).errors).toContain('UNKNOWN_COLUMN_ custitem11');
    });

    it('rejects a missing or empty required cell', () => {
        const row = csvRows.buildRow(ITEM);
        row.custitem11 = '';
        delete row.internalid;
        const result = csvRows.validateRow(row);
        expect(result.ok).toBe(false);
        expect(result.errors).toEqual(expect.arrayContaining(['EMPTY_custitem11', 'EMPTY_internalid']));
    });

    it('rejects a comma as decimal mark and exponent notation', () => {
        const comma = csvRows.buildRow(ITEM);
        comma.custitem11 = '4953,75';
        expect(csvRows.validateRow(comma).errors).toContain('BAD_PRICE_custitem11');
        const exponent = csvRows.buildRow(ITEM);
        exponent.custitemalm_articulo_preciocotizacion = '1e-7';
        expect(csvRows.validateRow(exponent).errors).toContain('BAD_QUOTE');
    });

    it('rejects a wrong currency, price level or quantity', () => {
        const row = csvRows.buildRow(ITEM);
        row['Item Pricing 1: Price Currency'] = 'USD';
        row['Item Pricing 2: Price Level'] = 'SUBSIDIARIAS';
        row['Item Pricing 1: Quantity'] = '1';
        const result = csvRows.validateRow(row);
        expect(result.errors).toEqual(
            expect.arrayContaining([
                'BAD_CURRENCY_Item Pricing 1: Price Currency',
                'BAD_LEVEL_Item Pricing 2: Price Level',
                'BAD_QUANTITY_Item Pricing 1: Quantity'
            ])
        );
    });

    it('rejects a margin that is not a decimal or is 100 or more (RN-09)', () => {
        const text = csvRows.buildRow(ITEM);
        text.custitem_drt_ci_margen_para_venta = '25%';
        expect(csvRows.validateRow(text).errors).toContain('BAD_MARGIN');
        const high = csvRows.buildRow(ITEM);
        high.custitem_drt_ci_margen_para_venta = '100';
        expect(csvRows.validateRow(high).errors).toContain('MARGIN_NOT_BELOW_100');
        const missing = csvRows.buildRow({ ...ITEM, margin: null });
        expect(csvRows.validateRow(missing).errors).toContain('BAD_MARGIN');
    });

    it('rejects an internal ID that is not a positive integer', () => {
        const row = csvRows.buildRow(ITEM);
        row.internalid = '13794.5';
        expect(csvRows.validateRow(row).errors).toContain('BAD_ID');
    });

    it('runs the price rules: final not on a quarter, level 1 or level 6 off', () => {
        const notQuarter = csvRows.buildRow(ITEM);
        notQuarter.custitem11 = '4953.60';
        notQuarter['Item Pricing 1: Price'] = '4953.60';
        expect(csvRows.validateRow(notQuarter).errors).toContain('FINAL_NOT_QUARTER');
        const level1 = csvRows.buildRow(ITEM);
        level1['Item Pricing 1: Price'] = '4801.75';
        expect(csvRows.validateRow(level1).errors).toContain('LEVEL1_MISMATCH');
        const level6 = csvRows.buildRow(ITEM);
        level6['Item Pricing 2: Price'] = '3972.55';
        expect(csvRows.validateRow(level6).errors).toContain('LEVEL6_MISMATCH');
    });
});

describe('buildCsv', () => {
    it('writes the header line and one line per accepted item, with a period as decimal mark', () => {
        const result = csvRows.buildCsv([ITEM]);
        const lines = result.csv.split('\n');
        expect(lines[0]).toBe(csvRows.HEADERS.join(','));
        expect(lines[1]).toBe('13794,17.85,25,3526.45,4953.75,0,MXN,1,4953.75,0,MXN,6,3808.57');
        expect(lines[2]).toBe('');
        expect(result.accepted).toEqual(['13794']);
        expect(result.rejected).toEqual([]);
    });

    it('keeps rejected items out of the file and reports their codes', () => {
        const result = csvRows.buildCsv([
            ITEM,
            { id: 12965, quote: 20, margin: 25, custitem11: 0, cargos: 100 },
            { id: 12967, quote: 'abc', margin: 25, custitem11: 100, cargos: 100 },
            { id: 13833, quote: 20, margin: 25, custitem11: 100, cargos: 100 }
        ]);
        expect(result.accepted).toEqual(['13794', '13833']);
        expect(result.rejected).toEqual([
            { id: '12965', errors: ['INVALID_ORIGINAL'] },
            { id: '12967', errors: ['BAD_QUOTE'] }
        ]);
        expect(result.csv.split('\n').filter(Boolean)).toHaveLength(3);
    });

    it('injects a nonexistent level 6 price level after validation, only for accepted items', () => {
        const result = csvRows.buildCsv(
            [
                ITEM,
                { id: 13833, quote: 20, margin: 25, custitem11: 100, cargos: 100 },
                { id: 12965, quote: 20, margin: 25, custitem11: 0, cargos: 1 }
            ],
            { invalidIds: ['13833', 12965] }
        );
        expect(result.injected).toEqual(['13833']);
        expect(result.accepted).toEqual(['13794', '13833']);
        expect(result.rejected).toEqual([{ id: '12965', errors: ['INVALID_ORIGINAL'] }]);
        const lines = result.csv.split('\n');
        expect(lines[1]).toBe('13794,17.85,25,3526.45,4953.75,0,MXN,1,4953.75,0,MXN,6,3808.57');
        expect(lines[2]).toBe('13833,20,25,100.25,100.25,0,MXN,1,100.25,0,MXN,99,108.27');
    });

    it('returns only the header for an empty list', () => {
        const result = csvRows.buildCsv([]);
        expect(result.csv).toBe(`${csvRows.HEADERS.join(',')}\n`);
        expect(result.accepted).toEqual([]);
    });
});

describe('parseSample', () => {
    const entry = (id) => ({ id, precio_final_almacenado: 336.25, precio_sin_margen_almacenado: 245.42 });

    it('maps the snapshot fields to custitem11 and cargos, in file order', () => {
        expect(csvRows.parseSample(JSON.stringify([entry(1486), entry(1512)]))).toEqual([
            { id: 1486, custitem11: 336.25, cargos: 245.42 },
            { id: 1512, custitem11: 336.25, cargos: 245.42 }
        ]);
    });

    it('fails on text that is not JSON, not an array or empty', () => {
        expect(() => csvRows.parseSample('{')).toThrow('not valid JSON');
        expect(() => csvRows.parseSample('{"id":1}')).toThrow('non-empty JSON array');
        expect(() => csvRows.parseSample('[]')).toThrow('non-empty JSON array');
    });

    it('fails on an invalid or repeated item ID', () => {
        expect(() => csvRows.parseSample(JSON.stringify([entry('1486')]))).toThrow('Sample row 1 has no valid item ID');
        expect(() => csvRows.parseSample(JSON.stringify([entry(1486), entry(1486)]))).toThrow('repeats item ID 1486');
    });
});
