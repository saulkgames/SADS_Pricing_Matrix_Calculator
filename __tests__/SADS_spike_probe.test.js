import rules from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/spike/SADS_CM_spike_rules';
import writer from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/spike/SADS_CM_spike_item_writer';

/**
 * Builds a fake N/record module whose loaded record exposes the given sublists.
 * Sublists that are not listed throw, like a missing sublist in NetSuite.
 */
const buildFakeRecordModule = (sublists) => {
    const save = jest.fn();
    const submitFields = jest.fn();
    const rec = {
        save,
        getLineCount: ({ sublistId }) => {
            if (!sublists[sublistId]) {
                throw { name: 'SSS_INVALID_SUBLIST_OPERATION', message: 'invalid sublist' };
            }
            return sublists[sublistId].levels.length;
        },
        getSublistFields: ({ sublistId }) => sublists[sublistId].fields,
        getMatrixHeaderCount: ({ sublistId }) => sublists[sublistId].quantities.length,
        getMatrixHeaderValue: ({ sublistId, column }) => sublists[sublistId].quantities[column],
        getSublistValue: ({ sublistId, line }) => sublists[sublistId].levels[line],
        getMatrixSublistValue: ({ sublistId, column, line }) => sublists[sublistId].prices[line][column]
    };
    const recordModule = {
        Type: { INVENTORY_ITEM: 'inventoryitem' },
        load: jest.fn(() => rec),
        submitFields
    };
    return { recordModule, rec, save, submitFields };
};

describe('SADS_CM_spike_rules.parseItemIds', () => {
    it('accepts commas, semicolons and whitespace, drops duplicates and keeps order', () => {
        expect(rules.parseItemIds('1486, 1512;1541\n1486')).toEqual({ ids: ['1486', '1512', '1541'], rejected: [] });
    });

    it('reports tokens that are not digits only', () => {
        expect(rules.parseItemIds('12, abc, 3x').rejected).toEqual(['abc', '3x']);
    });

    it('returns no ids for an empty or missing value', () => {
        expect(rules.parseItemIds('').ids).toEqual([]);
        expect(rules.parseItemIds(null).ids).toEqual([]);
    });

    it('throws when there are more ids than the maximum', () => {
        expect(() => rules.parseItemIds('1,2,3', 2)).toThrow('Too many item IDs');
    });
});

describe('SADS_CM_spike_rules.chunkText', () => {
    it('returns one part when the text fits', () => {
        expect(rules.chunkText('abc', 5)).toEqual(['abc']);
    });

    it('splits a long text into ordered parts that rebuild the text', () => {
        const parts = rules.chunkText('abcdefghij', 4);
        expect(parts).toEqual(['abcd', 'efgh', 'ij']);
        expect(parts.join('')).toBe('abcdefghij');
    });
});

describe('SADS_CM_spike_item_writer.probeItem', () => {
    const sublists = {
        price1: {
            fields: ['pricelevel', 'price'],
            quantities: [1, 10],
            levels: [1, 6],
            prices: [[100.5, 90], [80.25, 70]]
        }
    };

    it('reports only the sublists that exist and lists the absent ones', () => {
        const { recordModule } = buildFakeRecordModule(sublists);
        const result = writer.createPricingProbe(recordModule).probeItem({ itemId: '1486' });
        expect(result.sublists.map((sublist) => sublist.sublistId)).toEqual(['price1']);
        expect(result.absentSublists).toContain('price');
        expect(result.absentSublists).not.toContain('price1');
    });

    it('captures price levels and the matrix price of each column', () => {
        const { recordModule } = buildFakeRecordModule(sublists);
        const [price1] = writer.createPricingProbe(recordModule).probeItem({ itemId: '1486' }).sublists;
        expect(price1.matrixHeaders).toEqual([1, 10]);
        expect(price1.lines).toEqual([
            { line: 0, pricelevel: 1, prices: [100.5, 90] },
            { line: 1, pricelevel: 6, prices: [80.25, 70] }
        ]);
    });

    it('limits the lines and columns it reads', () => {
        const { recordModule } = buildFakeRecordModule(sublists);
        const [price1] = writer.createPricingProbe(recordModule).probeItem({ itemId: '1486', maxLines: 1, maxColumns: 1 }).sublists;
        expect(price1.lines).toEqual([{ line: 0, pricelevel: 1, prices: [100.5] }]);
    });

    it('keeps going and records the error when one read is not supported', () => {
        const { recordModule, rec } = buildFakeRecordModule(sublists);
        rec.getMatrixHeaderValue = () => {
            throw { name: 'SSS_INVALID_API_USAGE', message: 'not supported' };
        };
        const [price1] = writer.createPricingProbe(recordModule).probeItem({ itemId: '1486' }).sublists;
        expect(price1.matrixHeaders[0]).toEqual({ error: 'SSS_INVALID_API_USAGE: not supported' });
        expect(price1.lines).toHaveLength(2);
    });

    it('loads in standard mode and never saves', () => {
        const { recordModule, save, submitFields } = buildFakeRecordModule(sublists);
        writer.createPricingProbe(recordModule).probeItem({ itemId: '1486' });
        expect(recordModule.load).toHaveBeenCalledWith({ type: 'inventoryitem', id: '1486', isDynamic: false });
        expect(save).not.toHaveBeenCalled();
        expect(submitFields).not.toHaveBeenCalled();
    });
});
