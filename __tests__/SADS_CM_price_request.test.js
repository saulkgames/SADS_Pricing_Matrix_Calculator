import priceRequest from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CM_price_request';

describe('parseRequest', () => {
    it('reads a family with a list of items and drops repeated IDs', () => {
        expect(priceRequest.parseRequest({ priceFamily: '24', items: '1486, 1512\n1486' })).toEqual({
            family: { type: 'price', id: 24 },
            items: [1486, 1512]
        });
    });

    it('reads a whole margin family only when it is marked', () => {
        expect(priceRequest.parseRequest({ marginFamily: '85', wholeFamily: true })).toEqual({
            family: { type: 'margin', id: 85 },
            items: []
        });
        expect(() => priceRequest.parseRequest({ marginFamily: '85' })).toThrow('Procesar toda la familia');
    });

    it.each([
        [{ items: '1' }, 'solo una'],
        [{ priceFamily: '1', marginFamily: '2', items: '1' }, 'solo una'],
        [{ priceFamily: '1 OR 1=1', items: '1' }, 'no es válida'],
        [{ priceFamily: '1', items: '1,abc' }, 'IDs internos'],
        [{ priceFamily: '1', items: '1', wholeFamily: true }, 'no ambas']
    ])('rejects %j', (input, text) => {
        expect(() => priceRequest.parseRequest(input)).toThrow(text);
    });
});

describe('checkItems', () => {
    const rows = [{ id: 1486, custitem_drt_ci_flete: 0 }, { id: 1512, custitem_drt_ci_maniobras: null }];

    it('counts the requested items or the whole family', () => {
        expect(priceRequest.checkItems([1486], rows)).toBe(1);
        expect(priceRequest.checkItems([], rows)).toBe(2);
    });

    it('rejects items outside the family and an empty family', () => {
        expect(() => priceRequest.checkItems([1486, 9], rows)).toThrow('no pertenecen a la familia: 9');
        expect(() => priceRequest.checkItems([], [])).toThrow('no tiene artículos');
    });

    it('accepts items with freight and handling percents', () => {
        expect(priceRequest.checkItems([], [{ id: 5, custitem_drt_ci_flete: 0.03, custitem_drt_ci_maniobras: 0.02 }])).toBe(1);
    });
});
