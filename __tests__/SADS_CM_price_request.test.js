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

describe('SADS_CM_price_request: detail summary', () => {
    const items = (count) => Array.from({ length: count }, (unused, index) => `SKIPPED ${index + 1}: INACTIVE`);

    it.each([null, undefined, ''])('gives an empty summary for %p', (text) => {
        expect(request.summarizeDetail(text)).toEqual({ summary: '', isLong: false });
    });

    it('keeps up to 5 lines as they are', () => {
        const text = items(5).join('\n');
        expect(request.summarizeDetail(text)).toEqual({ summary: text, isLong: false });
    });

    it('shows the first item lines of an older record', () => {
        expect(request.summarizeDetail(items(6).join('\n'))).toEqual({
            summary: items(5).join('\n'),
            isLong: true
        });
    });

    it('shows the error message, the totals and the file note instead of item lines', () => {
        const totals = 'SKIPPED total 576 | INACTIVE 263 | MISSING_PRICE_FAMILY 313';
        const text = ['Import failed', totals, ...items(20), 'Complete list: file 123'].join('\n');
        expect(request.summarizeDetail(text)).toEqual({
            summary: ['Import failed', totals, 'Complete list: file 123'].join('\n'),
            isLong: true
        });
    });

    it('cuts a very long line and marks it as long', () => {
        const { summary, isLong } = request.summarizeDetail('x'.repeat(500));
        expect(summary).toBe(`${'x'.repeat(197)}...`);
        expect(isLong).toBe(true);
    });
});

describe('SADS_CM_price_request: retry', () => {
    const load = jest.fn();
    beforeEach(() => load.mockReset());

    it('keeps only the type and ID of the family', () => {
        expect(request.readRetryFamily('{"type":"margin","id":85,"old":25,"new":30,"at":"2026-12-28"}')).toEqual({
            type: 'margin',
            id: 85
        });
    });

    it.each([null, '', 'x', '{}', '{"type":"price"}', '{"type":"price","id":0}', '{"type":"other","id":1}'])(
        'rejects the family %p',
        (text) => {
            expect(() => request.readRetryFamily(text)).toThrow('familia válida');
        }
    );

    it('takes the failed items from the detail without reading the totals line as an item', () => {
        const entry = { failed: '2', detail: 'FAILED total 2 | NOT_FOUND 2\nFAILED 5: NOT_FOUND\nFAILED 6: NOT_FOUND' };

        expect(request.readRetryItems(entry, false, load)).toEqual([5, 6]);
        expect(load).not.toHaveBeenCalled();
    });

    it('takes them from the complete list when the detail was cut', () => {
        load.mockReturnValue('internalid,status,reason\r\n5,FAILED,NOT_FOUND\r\n6,FAILED,MISMATCH level1 level6\r\n');
        const entry = { failed: 2, detail: 'FAILED 5: NOT_FOUND\nComplete list: file 123' };

        expect(request.readRetryItems(entry, true, load)).toEqual([5, 6]);
        expect(load).toHaveBeenCalledWith('123');
    });

    it.each([null, '', 0, '0'])('with failed count %p, repeats the original items only for a Failed record', (failed) => {
        expect(request.readRetryItems({ failed, items: '["5",6]' }, true, load)).toEqual([5, 6]);
        expect(request.readRetryItems({ failed, items: null }, true, load)).toEqual([]);
        expect(() => request.readRetryItems({ failed, items: '[5]' }, false, load)).toThrow('no tiene artículos fallidos');
    });

    it.each(['5', '{"id":5}', '[0]', 'x'])('rejects the item list %p instead of taking the whole family', (items) => {
        expect(() => request.readRetryItems({ failed: 0, items }, true, load)).toThrow('no es válida');
    });
});
