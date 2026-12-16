/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S02 spike: price rules with no N/ imports.
 * The CSV generator runs these checks before it submits the file. The item guards of P001-S08 reuse them
 * so a manual edit in the UI is held to the same rules (DEC-19).
 * Rules come from P001: RN-06 (final price rounded up to 0.25) and RN-07 (level 1 = final price,
 * level 6 = price without margin x 1.08 rounded to 2 decimals).
 */
define([], () => {
    const LEVEL6_FACTOR = 1.08;
    const QUARTER_STEPS = 4;
    const TEST_INCREMENT = 0.25;
    const CENT_TOLERANCE = 0.005;
    const QUARTER_TOLERANCE = 1e-9;

    const isPositiveNumber = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;

    /**
     * Rounds half away from zero, like the ROUND of the production formulas.
     * The value is cleaned to 15 significant digits first so that binary noise such as 1.005 does not move the result.
     *
     * @param {number} value Number to round.
     * @param {number} decimals Decimal places kept.
     * @returns {number} Rounded number.
     */
    const roundHalfUp = (value, decimals) => {
        const sign = value < 0 ? -1 : 1;
        const clean = Number(Math.abs(value).toPrecision(15));
        const text = String(clean);
        if (text.includes('e')) {
            const factor = Math.pow(10, decimals);
            return sign * (Math.round(clean * factor) / factor);
        }
        return sign * Number(`${Math.round(Number(`${text}e${decimals}`))}e-${decimals}`);
    };

    /**
     * RN-06: CEIL(ROUND(value x 4, 6)) / 4.
     *
     * @param {number} value Price before rounding.
     * @returns {number} Price rounded up to the next 0.25.
     */
    const roundUpToQuarter = (value) => Math.ceil(roundHalfUp(value * QUARTER_STEPS, 6)) / QUARTER_STEPS;

    /**
     * RN-07: level 6 = ROUND(price without margin x 1.08, 2).
     *
     * @param {number} priceWithoutMargin Value stored in `custitem_alm_preciofinal_cargos`.
     * @returns {number} Price for level 6.
     */
    const level6FromPriceWithoutMargin = (priceWithoutMargin) =>
        roundHalfUp(priceWithoutMargin * LEVEL6_FACTOR, 2);

    /**
     * Compares two prices to the cent.
     *
     * @param {number} a First price.
     * @param {number} b Second price.
     * @returns {boolean} True when they differ by less than half a cent.
     */
    const isSamePrice = (a, b) => Math.abs(a - b) < CENT_TOLERANCE;

    /**
     * Test values of the P001-S02 write run: the original value plus 0.25 goes through the production formulas.
     *
     * @param {{custitem11: number, cargos: number}} original Original stored values of one item.
     * @returns {{custitem11: number, cargos: number, level1: number, level6: number}} Values to write.
     * @throws {Error} When an original value is not a positive number.
     */
    const buildTestValues = (original) => {
        if (!original || !isPositiveNumber(original.custitem11) || !isPositiveNumber(original.cargos)) {
            throw new Error('Original custitem11 and cargos must be positive numbers');
        }
        const custitem11 = roundUpToQuarter(original.custitem11 + TEST_INCREMENT);
        const cargos = roundHalfUp(original.cargos + TEST_INCREMENT, 2);
        return { custitem11, cargos, level1: custitem11, level6: level6FromPriceWithoutMargin(cargos) };
    };

    /**
     * Checks one price set against RN-06 and RN-07. Every broken rule is reported, none stops the others.
     *
     * @param {{custitem11: number, cargos: number, level1: number, level6: number}} values Values about to be written.
     * @returns {{ok: boolean, errors: string[]}} Error codes: NOT_POSITIVE_<field>, FINAL_NOT_QUARTER,
     *     LEVEL1_MISMATCH, LEVEL6_MISMATCH.
     */
    const validatePriceSet = (values) => {
        const errors = [];
        const source = values || {};
        ['custitem11', 'cargos', 'level1', 'level6'].forEach((field) => {
            if (!isPositiveNumber(source[field])) {
                errors.push(`NOT_POSITIVE_${field}`);
            }
        });
        if (errors.length > 0) {
            return { ok: false, errors };
        }
        if (Math.abs(source.custitem11 - roundUpToQuarter(source.custitem11)) > QUARTER_TOLERANCE) {
            errors.push('FINAL_NOT_QUARTER');
        }
        if (!isSamePrice(source.level1, source.custitem11)) {
            errors.push('LEVEL1_MISMATCH');
        }
        if (!isSamePrice(source.level6, level6FromPriceWithoutMargin(source.cargos))) {
            errors.push('LEVEL6_MISMATCH');
        }
        return { ok: errors.length === 0, errors };
    };

    return {
        roundHalfUp,
        roundUpToQuarter,
        level6FromPriceWithoutMargin,
        isSamePrice,
        buildTestValues,
        validatePriceSet,
        LEVEL6_FACTOR,
        TEST_INCREMENT
    };
});
