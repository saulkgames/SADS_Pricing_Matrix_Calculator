import request from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CM_price_request';

describe('SADS_CM_price_request', () => {
    it.each([
        ['106', 106],
        ['1,234.50', 1234.5],
        [' 0.85 ', 0.85],
        ['1,5', null],
        ['1.234,50', null],
        ['abc', null],
        ['', null]
    ])('parses %p as %p', (text, expected) => {
        expect(request.parseNumber(text)).toBe(expected);
    });

    it('keeps only the lines with a new value', () => {
        expect(
            request.readChanges([
                { id: '24', shown: '19.5', next: '20' },
                { id: '25', shown: '10', next: '' },
                { id: '26', shown: '10', next: 'x' }
            ])
        ).toEqual([
            { id: '24', shown: 19.5, next: 20 },
            { id: '26', shown: 10, next: null }
        ]);
    });

    it('rejects a submission without changes, with an invalid ID or with a repeated family', () => {
        expect(() => request.readChanges([{ id: '24', shown: '1', next: '' }])).toThrow('al menos un valor');
        expect(() => request.readChanges([{ id: '1;2', shown: '1', next: '2' }])).toThrow('no es válida');
        const line = { id: '24', shown: '1', next: '2' };
        expect(() => request.readChanges([line, line])).toThrow('no es válida');
    });

    it('reads open records and the newest change of one family type', () => {
        const entry = (statusid, family) => ({ statusid, family: JSON.stringify(family) });
        const { lastChange, open } = request.readHistory(
            [
                entry(1, { type: 'price', id: 24 }),
                entry(4, { type: 'price', id: 25, at: '2026-12-20T10:00:00.000Z' }),
                entry(4, { type: 'price', id: 25, at: '2026-12-01T10:00:00.000Z' }),
                entry(1, { type: 'margin', id: 85, at: '2026-12-20T10:00:00.000Z' }),
                { statusid: 1, family: null },
                { statusid: 1, family: 'not json' }
            ],
            'price',
            [1, 2, 3]
        );
        expect([...open]).toEqual(['24']);
        expect(lastChange).toEqual({ 25: '2026-12-20T10:00:00.000Z' });
    });

    it('counts calendar days in Sinaloa time', () => {
        // 23:30 of Dec 20 and 00:30 of Dec 21 in Sinaloa: one calendar day apart, same UTC day.
        expect(request.daysBetween('2026-12-21T06:30:00.000Z', '2026-12-21T07:30:00.000Z')).toBe(1);
        expect(request.formatDay('2026-12-21T06:30:00.000Z')).toBe('2026-12-20');
    });
});
