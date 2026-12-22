/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * Pure pricing engine implementing P001 rules RN-01 to RN-10 with no N/ imports.
 * Rounding rule (RN-10, reconciled 47/47 items against FAM 012 MXN and FAM 063 USD on 2026-12-22):
 * every intermediate currency field is rounded half away from zero to 2 decimals before the next step.
 * Level 6 (RN-07) uses factor 1.08 on the stored rounded priceWithoutMargin (`custitem_alm_preciofinal_cargos`).
 */
define([], () => {
    const CURRENCY_MXN_ID = 1;
    const CURRENCY_USD_ID = 2;
    const LEVEL6_FACTOR = 1.08;
    const QUARTER_STEPS = 4;
    const PRICE_LEVEL_BASE_ID = 1;
    const PRICE_LEVEL_SUBSIDIARIAS_ID = 6;

    const ITEM_FIELD_IDS = Object.freeze({
        priceFamily: 'custitem_pfp_famprecios_',
        marginFamily: 'custitem_pfp_fammargenes_',
        quoteCurrency: 'custitem_moneda_cotizacion',
        quotePrice: 'custitemalm_articulo_preciocotizacion',
        margin: 'custitem_drt_ci_margen_para_venta',
        conversion: 'custitem_alm_articulo_conversionunidad',
        weight: 'custitem_drt_ci_precio_teorico',
        fixedFreight: 'custitem_cargofijo_flete',
        freightPercent: 'custitem_drt_ci_flete',
        fixedHandling: 'custitem_alm_cargofijo_maniobra',
        handlingPercent: 'custitem_drt_ci_maniobras',
        insurancePercent: 'custitem_drt_ci_cargo_seguro',
        compensatoryCharge: 'custitem26',
        finalPriceStored: 'custitem11',
        priceWithoutMarginStored: 'custitem_alm_preciofinal_cargos'
    });

    const isEmpty = (value) => value === null || value === undefined || value === '';

    /**
     * Rounds half away from zero, matching the ROUND of the NetSuite formula fields.
     * Cleans binary float noise to 15 significant digits before rounding.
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

    const round2 = (value) => roundHalfUp(value, 2);

    /**
     * RN-06: CEIL(ROUND(value x 4, 6)) / 4.
     *
     * @param {number} value Price before rounding to quarter.
     * @returns {number} Price rounded up to the next 0.25.
     */
    const roundUpToQuarter = (value) => Math.ceil(roundHalfUp(value * QUARTER_STEPS, 6)) / QUARTER_STEPS;

    /**
     * RN-07: level 6 = ROUND(priceWithoutMargin x 1.08, 2).
     * Applied to the rounded priceWithoutMargin stored in `custitem_alm_preciofinal_cargos`.
     *
     * @param {number} priceWithoutMargin Rounded price without margin.
     * @returns {number} Price for level 6 ("SUBSIDIARIAS").
     */
    const level6FromPriceWithoutMargin = (priceWithoutMargin) =>
        round2(priceWithoutMargin * LEVEL6_FACTOR);

    const toNumber = (value) => {
        if (typeof value === 'number') {
            return Number.isFinite(value) ? value : null;
        }
        if (typeof value === 'string') {
            const trimmed = value.trim().replace(/,/g, '');
            if (trimmed === '') {
                return null;
            }
            const parsed = Number(trimmed);
            return Number.isFinite(parsed) ? parsed : null;
        }
        return null;
    };

    /**
     * Parses a percent field value to its decimal ratio (e.g., 1% -> 0.01).
     * Accepts decimal numbers (0.01 -> 0.01) or percent strings ('1.00%' -> 0.01).
     * Empty/null/undefined values default to 0.
     * PENDING: confirm SuiteQL raw output for non-zero custitem_drt_ci_flete and custitem_drt_ci_maniobras (P001-S04).
     *
     * @param {number|string|null|undefined} value Raw percent input.
     * @returns {number|null} Decimal ratio or null when invalid.
     */
    const parsePercent = (value) => {
        if (isEmpty(value)) {
            return 0;
        }
        if (typeof value === 'string' && value.trim().endsWith('%')) {
            const numericPart = toNumber(value.trim().slice(0, -1));
            return numericPart === null ? null : numericPart / 100;
        }
        return toNumber(value);
    };

    const resolveCurrency = (currency) => {
        if (currency === CURRENCY_MXN_ID || currency === String(CURRENCY_MXN_ID)) {
            return CURRENCY_MXN_ID;
        }
        if (currency === CURRENCY_USD_ID || currency === String(CURRENCY_USD_ID)) {
            return CURRENCY_USD_ID;
        }
        if (typeof currency === 'string') {
            const normalized = currency.trim().toUpperCase();
            if (normalized === 'MXN') {
                return CURRENCY_MXN_ID;
            }
            if (normalized === 'USD' || normalized === 'US DOLLAR') {
                return CURRENCY_USD_ID;
            }
        }
        return null;
    };

    const skip = (reason) => ({ ok: false, skipped: true, reason });

    /**
     * Calculates all intermediate and final pricing values for one inventory item (RN-01 to RN-10).
     *
     * @param {Object} input Normalized item inputs.
     * @param {string|number} input.priceFamilyId Price Family ID (required, DEC-08).
     * @param {string|number} input.marginFamilyId Margin Family ID (required, DEC-08).
     * @param {string|number} input.quoteCurrency Currency ID (1=MXN, 2=USD) or label ('MXN', 'USD', 'US Dollar').
     * @param {number|string} input.quotePrice Quote price (from family or item override).
     * @param {number|string} input.margin Margin percentage in 0..100 scale (e.g., 25 for 25%).
     * @param {number|string} input.conversion Unit conversion factor.
     * @param {number|string} input.weight Theoretical weight.
     * @param {number|string} [input.fixedFreight=0] Fixed freight per kg.
     * @param {number|string} [input.freightPercent=0] Freight percent (decimal ratio or '%'-suffixed string).
     * @param {number|string} [input.fixedHandling=0] Fixed handling per kg.
     * @param {number|string} [input.handlingPercent=0] Handling percent (decimal ratio or '%'-suffixed string).
     * @param {number|string} [input.insurancePercent=0] Insurance percent (decimal ratio or '%'-suffixed string).
     * @param {number|string} [input.compensatoryCharge=0] Compensatory charge (`custitem26`).
     * @param {Object} [context] Run context.
     * @param {number|string} [context.usdExchangeRate] USD to MXN exchange rate (required for USD items, RN-01).
     * @returns {Object} Result with `{ ok: true, values, storedFields, priceLevels }` or `{ ok: false, skipped: true, reason }`.
     */
    const calculateItemPrice = (input, context) => {
        if (!input || typeof input !== 'object') {
            return skip('INVALID_INPUT');
        }
        if (isEmpty(input.priceFamilyId)) {
            return skip('MISSING_PRICE_FAMILY');
        }
        if (isEmpty(input.marginFamilyId)) {
            return skip('MISSING_MARGIN_FAMILY');
        }

        const currencyId = resolveCurrency(input.quoteCurrency);
        if (currencyId === null) {
            return skip('INVALID_CURRENCY');
        }

        let exchangeRate = 1;
        if (currencyId === CURRENCY_USD_ID) {
            const parsedRate = toNumber(context && context.usdExchangeRate);
            if (parsedRate === null || parsedRate <= 0) {
                return skip('INVALID_EXCHANGE_RATE');
            }
            exchangeRate = parsedRate;
        }

        const quotePrice = toNumber(input.quotePrice);
        if (quotePrice === null || quotePrice <= 0) {
            return skip('INVALID_QUOTE_PRICE');
        }

        const margin = toNumber(input.margin);
        if (margin === null || margin < 0) {
            return skip('INVALID_MARGIN');
        }
        if (margin >= 100) {
            return skip('MARGIN_OUT_OF_RANGE');
        }

        const conversion = toNumber(input.conversion);
        if (conversion === null || conversion < 0) {
            return skip('INVALID_CONVERSION');
        }

        const weight = toNumber(input.weight);
        if (weight === null || weight < 0) {
            return skip('INVALID_WEIGHT');
        }

        const fixedFreight = isEmpty(input.fixedFreight) ? 0 : toNumber(input.fixedFreight);
        const fixedHandling = isEmpty(input.fixedHandling) ? 0 : toNumber(input.fixedHandling);
        const compensatoryCharge = isEmpty(input.compensatoryCharge) ? 0 : toNumber(input.compensatoryCharge);
        const freightPercent = parsePercent(input.freightPercent);
        const handlingPercent = parsePercent(input.handlingPercent);
        const insurancePercent = parsePercent(input.insurancePercent);

        if (
            fixedFreight === null ||
            fixedHandling === null ||
            compensatoryCharge === null ||
            freightPercent === null ||
            handlingPercent === null ||
            insurancePercent === null
        ) {
            return skip('INVALID_CHARGE_FIELD');
        }

        // RN-02: unit base price
        const unitBasePrice = round2(quotePrice * exchangeRate * conversion);

        // RN-03: freight, handling and base price with charges
        const freightPercentAmount = round2(quotePrice * exchangeRate * freightPercent);
        const handlingPercentAmount = round2(quotePrice * exchangeRate * handlingPercent);
        const freightTotal = round2(round2(fixedFreight * weight) + freightPercentAmount);
        const handlingTotal = round2(round2(fixedHandling * weight) + handlingPercentAmount);
        const totalCharges = round2(freightTotal + handlingTotal);
        const priceWithCharges = round2(unitBasePrice + totalCharges);

        // RN-04: insurance and price without margin
        const insuranceAmount = round2(priceWithCharges * insurancePercent);
        const priceWithoutMargin = round2(priceWithCharges + insuranceAmount);

        // RN-05: profit amount
        const profitAmount = round2(priceWithoutMargin * (100 / (100 - margin) - 1));

        // RN-06: final price rounded up to the next 0.25
        const finalPrice = roundUpToQuarter(priceWithoutMargin + profitAmount + compensatoryCharge);

        // RN-07: price levels 1 and 6
        const level1 = finalPrice;
        const level6 = level6FromPriceWithoutMargin(priceWithoutMargin);

        const quoteRounded = round2(quotePrice);

        return {
            ok: true,
            values: {
                exchangeRate,
                quotePrice: quoteRounded,
                margin,
                unitBasePrice,
                freightPercentAmount,
                handlingPercentAmount,
                freightTotal,
                handlingTotal,
                totalCharges,
                priceWithCharges,
                insuranceAmount,
                priceWithoutMargin,
                profitAmount,
                compensatoryCharge,
                finalPrice,
                level1,
                level6
            },
            // RN-08: stored fields written (exchange rate field is not stored and not written)
            storedFields: {
                [ITEM_FIELD_IDS.quotePrice]: quoteRounded,
                [ITEM_FIELD_IDS.margin]: margin,
                [ITEM_FIELD_IDS.finalPriceStored]: finalPrice,
                [ITEM_FIELD_IDS.priceWithoutMarginStored]: priceWithoutMargin
            },
            priceLevels: {
                [PRICE_LEVEL_BASE_ID]: level1,
                [PRICE_LEVEL_SUBSIDIARIAS_ID]: level6
            }
        };
    };

    /**
     * Convenience adapter mapping raw NetSuite item field IDs into `calculateItemPrice`.
     *
     * @param {Object} row Object keyed by NetSuite item field IDs.
     * @param {Object} [context] Run context (`{ usdExchangeRate }`).
     * @param {Object} [overrides] Optional family overrides (`{ quotePrice, margin }`).
     * @returns {Object} Same return shape as `calculateItemPrice`.
     */
    const calculateFromNetSuiteRow = (row, context, overrides) => {
        if (!row || typeof row !== 'object') {
            return skip('INVALID_INPUT');
        }
        const overrideQuote = overrides && !isEmpty(overrides.quotePrice)
            ? overrides.quotePrice
            : row[ITEM_FIELD_IDS.quotePrice];
        const overrideMargin = overrides && !isEmpty(overrides.margin)
            ? overrides.margin
            : row[ITEM_FIELD_IDS.margin];

        return calculateItemPrice({
            priceFamilyId: row[ITEM_FIELD_IDS.priceFamily],
            marginFamilyId: row[ITEM_FIELD_IDS.marginFamily],
            quoteCurrency: row[ITEM_FIELD_IDS.quoteCurrency],
            quotePrice: overrideQuote,
            margin: overrideMargin,
            conversion: row[ITEM_FIELD_IDS.conversion],
            weight: row[ITEM_FIELD_IDS.weight],
            fixedFreight: row[ITEM_FIELD_IDS.fixedFreight],
            freightPercent: row[ITEM_FIELD_IDS.freightPercent],
            fixedHandling: row[ITEM_FIELD_IDS.fixedHandling],
            handlingPercent: row[ITEM_FIELD_IDS.handlingPercent],
            insurancePercent: row[ITEM_FIELD_IDS.insurancePercent],
            compensatoryCharge: row[ITEM_FIELD_IDS.compensatoryCharge]
        }, context);
    };

    return {
        CURRENCY_MXN_ID,
        CURRENCY_USD_ID,
        LEVEL6_FACTOR,
        QUARTER_STEPS,
        PRICE_LEVEL_BASE_ID,
        PRICE_LEVEL_SUBSIDIARIAS_ID,
        ITEM_FIELD_IDS,
        roundHalfUp,
        round2,
        roundUpToQuarter,
        level6FromPriceWithoutMargin,
        parsePercent,
        calculateItemPrice,
        calculateFromNetSuiteRow
    };
});
