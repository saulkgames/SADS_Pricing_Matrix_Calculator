import rules from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CM_family_rules';

const NOW = '2026-12-28T18:00:00.000Z';
const family = (value, id = '24') => ({ id, name: `FAM ${id}`, value });

const check = (type, current, next, extra = {}) =>
    rules.validate(
        type,
        [{ id: '24', shown: current, next }],
        { families: [family(current)], lastChange: {}, open: new Set(), now: NOW, ...extra },
        rules.DEFAULT_LIMITS
    ).errors;

describe('SADS_CM_family_rules', () => {
    it.each([106, 94, 100.01])('accepts a price change from 100 to %p', (next) => {
        expect(check('price', 100, next)).toEqual([]);
    });

    it.each([106.01, 93.99, 0, -1, 100.005, 100, null])('rejects a price change from 100 to %p', (next) => {
        expect(check('price', 100, next)).toHaveLength(1);
    });

    it.each([[19.5, 20.67], [0.35, 0.371 - 0.001], [1193.4, 1265]])('accepts %p to %p within 6%%', (current, next) => {
        expect(check('price', current, next)).toEqual([]);
    });

    it('needs 7 calendar days between price changes', () => {
        expect(check('price', 100, 101, { lastChange: { 24: '2026-12-21T23:00:00.000Z' } })).toEqual([]);
        expect(check('price', 100, 101, { lastChange: { 24: '2026-12-22T18:00:00.000Z' } })[0]).toContain('2026-12-22');
    });

    it('has no minimum interval for margins', () => {
        expect(check('margin', 25, 26, { lastChange: { 24: NOW } })).toEqual([]);
    });

    it.each([37.5, 12.5])('accepts a margin change from 25 to %p', (next) => {
        expect(check('margin', 25, next)).toEqual([]);
    });

    it.each([37.51, 12.49, 0, 100])('rejects a margin change from 25 to %p', (next) => {
        expect(check('margin', 25, next)).toHaveLength(1);
    });

    it('rejects a margin of 100 even when the percent limit allows it', () => {
        expect(check('margin', 80, 100)[0]).toContain('menor que 100');
    });

    it('rejects a current value of 0, a moved value, an open record and an unknown family', () => {
        expect(check('margin', 0, 10)[0]).toContain('valor actual es 0');
        expect(check('price', 100, 101, { families: [family(102)] })[0]).toContain('cambió desde que se mostró');
        expect(check('price', 100, 101, { open: new Set(['24']) })[0]).toContain('en proceso');
        expect(check('price', 100, 101, { families: [] })[0]).toContain('no existe');
    });

    it('rejects the 11th family and lists every invalid row', () => {
        const families = Array.from({ length: 11 }, (unused, index) => family(100, String(index + 1)));
        const state = { families, lastChange: {}, open: new Set(), now: NOW };
        const changes = (next) => families.map(({ id }) => ({ id, shown: 100, next }));
        expect(rules.validate('price', changes(101), state, rules.DEFAULT_LIMITS).errors).toEqual([
            'Son 11 familias; el máximo por envío es 10.'
        ]);
        expect(rules.validate('price', changes(101).slice(0, 10), state, rules.DEFAULT_LIMITS).errors).toEqual([]);
        expect(rules.validate('price', changes(200), state, rules.DEFAULT_LIMITS).errors).toHaveLength(12);
    });

    it('reads the limits from the parameters, with 0 as a valid value', () => {
        expect(rules.readLimits({ maxPricePct: '3.5', minDays: 0, maxMarginPct: '', maxFamilies: 'x' })).toEqual({
            maxPricePct: 3.5,
            minDays: 0,
            maxMarginPct: 50,
            maxFamilies: 10
        });
    });
});
