import rules from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/spike/SADS_CM_spike_price_rules';

describe('roundHalfUp', () => {
    it('rounds half away from zero without binary noise', () => {
        expect(rules.roundHalfUp(1.005, 2)).toBe(1.01);
        expect(rules.roundHalfUp(2.675, 2)).toBe(2.68);
        expect(rules.roundHalfUp(2.674, 2)).toBe(2.67);
        expect(rules.roundHalfUp(-2.675, 2)).toBe(-2.68);
    });

    it('does not fail on very small values', () => {
        expect(rules.roundHalfUp(1e-9, 2)).toBe(0);
    });
});

describe('roundUpToQuarter (RN-06)', () => {
    it('keeps values that are already a multiple of 0.25', () => {
        expect(rules.roundUpToQuarter(43488.5)).toBe(43488.5);
        expect(rules.roundUpToQuarter(100)).toBe(100);
    });

    it('rounds up to the next 0.25', () => {
        expect(rules.roundUpToQuarter(43488.51)).toBe(43488.75);
        expect(rules.roundUpToQuarter(43488.74)).toBe(43488.75);
    });

    it('ignores noise below the sixth decimal of value x 4, like ROUND(x, 6)', () => {
        expect(rules.roundUpToQuarter(100.0000001)).toBe(100);
        expect(rules.roundUpToQuarter(100.000001)).toBe(100.25);
    });

    it('matches the reference case of P001-S01: 43,488.44 rounds up to 43,488.50', () => {
        expect(rules.roundUpToQuarter(32616.33 + 10872.11)).toBe(43488.5);
    });
});

describe('level6FromPriceWithoutMargin (RN-07)', () => {
    it('uses the factor 1.08 and 2 decimals', () => {
        expect(rules.LEVEL6_FACTOR).toBe(1.08);
        expect(rules.level6FromPriceWithoutMargin(32616.33)).toBe(35225.64);
    });
});

describe('buildTestValues', () => {
    it('adds 0.25 to both stored values and applies the production formulas', () => {
        expect(rules.buildTestValues({ custitem11: 4953.5, cargos: 3526.2 })).toEqual({
            custitem11: 4953.75,
            cargos: 3526.45,
            level1: 4953.75,
            level6: 3808.57
        });
    });

    it('rounds the final price up when the original is not a multiple of 0.25', () => {
        const values = rules.buildTestValues({ custitem11: 4801.7, cargos: 3500 });
        expect(values.custitem11).toBe(4802);
        expect(values.level1).toBe(4802);
    });

    it('produces a set that passes its own validation', () => {
        const values = rules.buildTestValues({ custitem11: 1234.56, cargos: 987.65 });
        expect(rules.validatePriceSet(values)).toEqual({ ok: true, errors: [] });
    });

    it('rejects originals that are not positive numbers', () => {
        expect(() => rules.buildTestValues({ custitem11: 0, cargos: 10 })).toThrow('positive numbers');
        expect(() => rules.buildTestValues({ custitem11: '10', cargos: 10 })).toThrow('positive numbers');
        expect(() => rules.buildTestValues(null)).toThrow('positive numbers');
    });
});

describe('validatePriceSet', () => {
    const good = { custitem11: 43488.5, cargos: 32616.33, level1: 43488.5, level6: 35225.64 };

    it('accepts the reference case', () => {
        expect(rules.validatePriceSet(good)).toEqual({ ok: true, errors: [] });
    });

    it('reports a final price that is not a multiple of 0.25', () => {
        const result = rules.validatePriceSet({ ...good, custitem11: 43488.44, level1: 43488.44 });
        expect(result.errors).toEqual(['FINAL_NOT_QUARTER']);
    });

    it('reports level 1 different from the final price', () => {
        expect(rules.validatePriceSet({ ...good, level1: 43488.25 }).errors).toEqual(['LEVEL1_MISMATCH']);
    });

    it('reports level 6 calculated with another factor', () => {
        const sandboxLevel6 = Number((32616.33 * 1.05).toFixed(4));
        expect(rules.validatePriceSet({ ...good, level6: sandboxLevel6 }).errors).toEqual(['LEVEL6_MISMATCH']);
    });

    it('reports every broken rule together', () => {
        const result = rules.validatePriceSet({ custitem11: 43488.44, cargos: 32616.33, level1: 1, level6: 1 });
        expect(result.errors).toEqual(['FINAL_NOT_QUARTER', 'LEVEL1_MISMATCH', 'LEVEL6_MISMATCH']);
    });

    it('reports empty, text and non-positive values', () => {
        const result = rules.validatePriceSet({ custitem11: '', cargos: NaN, level1: 0, level6: -1 });
        expect(result).toEqual({
            ok: false,
            errors: ['NOT_POSITIVE_custitem11', 'NOT_POSITIVE_cargos', 'NOT_POSITIVE_level1', 'NOT_POSITIVE_level6']
        });
        expect(rules.validatePriceSet(undefined).ok).toBe(false);
    });
});
