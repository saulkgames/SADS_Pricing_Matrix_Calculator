import gate from 'SuiteScripts/SADS_Pricing_Matrix_Spike/SADS_CM_gate_probe';
import csvRows from 'SuiteScripts/SADS_Pricing_Matrix_Spike/SADS_CM_spike_csv_rows';

const ITEMS = [
    {
        id: 1486,
        quote: 12.5,
        margin: 25,
        finalPrice: 336.5,
        cargos: 245.67,
        level1: 336.5,
        level6: 265.32
    },
    {
        id: 1512,
        quote: 20.25,
        margin: 27,
        finalPrice: 801.75,
        cargos: 585.17,
        level1: 801.75,
        level6: 631.98
    }
];

describe('SADS_CM_gate_probe', () => {
    it('uses the saved-import header names', () => {
        expect(gate.HEADERS).toEqual(csvRows.HEADERS);
    });

    it('adds 0.01 without binary noise', () => {
        expect(gate.addDelta(12.5, 0.01)).toBe(12.51);
        expect(gate.addDelta(25, '0.01')).toBe(25.01);
        expect(gate.formatAmount(12.51)).toBe('12.51');
    });

    it('rejects an item list that is not the two approved IDs', () => {
        expect(() => gate.parseIdList('1486')).toThrow('Expected 2 item IDs');
        expect(() => gate.parseIdList('1486,1486')).toThrow('Invalid item ID');
        expect(gate.parseIdList('1486,1512')).toEqual([1486, 1512]);
    });

    it('shifts quote and margin and repeats prices at 2 decimals', () => {
        const built = gate.buildGateCsv(ITEMS, 0.01);
        const lines = built.csv.split('\n');

        expect(lines[0]).toBe(gate.HEADERS.join(','));
        expect(lines[1]).toBe('1486,12.51,25.01,245.67,336.50,0,MXN,1,336.50,0,MXN,6,265.32');
        expect(lines[2]).toBe('1512,20.26,27.01,585.17,801.75,0,MXN,1,801.75,0,MXN,6,631.98');
        expect(built.written).toEqual([
            { id: '1486', quote: 12.51, margin: 25.01 },
            { id: '1512', quote: 20.26, margin: 27.01 }
        ]);
        expect(built.priceRewrite[0].level6).toBe('265.32');
    });

    it('rounds a longer price to 2 decimals and records that rewrite', () => {
        const built = gate.buildGateCsv(
            [
                { ...ITEMS[0], level6: 257.691 },
                ITEMS[1]
            ],
            0.01
        );

        expect(built.priceRewrite[0].level6).toBe('257.69');
        expect(built.csv.split('\n')[1]).toContain(',257.69');
    });

    it('reports whether the read-back kept the written quote and margin', () => {
        const written = [
            { id: '1486', quote: 12.51, margin: 25.01 },
            { id: '1512', quote: 20.26, margin: 27.01 }
        ];

        expect(gate.assessReadBack(written, [
            { id: 1486, quote: 12.51, margin: 25.01 },
            { id: 1512, quote: 20.25, margin: 27.01 }
        ])).toEqual([
            { id: '1486', found: true, quoteKept: true, marginKept: true, sourcingKeptWrite: true },
            { id: '1512', found: true, quoteKept: false, marginKept: true, sourcingKeptWrite: false }
        ]);
    });

    it('dumps status fields and probes percent methods without calling unknown ones', () => {
        const unexpected = jest.fn();
        const dump = gate.describeTaskStatus({
            status: 'COMPLETE',
            getPercentageCompleted: () => 100,
            getStage: () => { throw new Error('no stage'); },
            unexpected
        });

        expect(dump.fields.status).toBe('COMPLETE');
        expect(dump.fields.unexpected).toBe('function');
        expect(dump.methods.getPercentageCompleted).toBe(100);
        expect(dump.methods.getStage).toEqual({ error: 'no stage' });
        expect(dump.methods.getCurrentStage).toBeNull();
        expect(unexpected).not.toHaveBeenCalled();
    });

    it('reports null for a method missing from the status object', () => {
        const dump = gate.describeTaskStatus({ status: 'PENDING' });

        expect(dump.fields.status).toBe('PENDING');
        expect(dump.methods.getPercentageCompleted).toBeNull();
        expect(dump.methods.getStage).toBeNull();
    });
});
