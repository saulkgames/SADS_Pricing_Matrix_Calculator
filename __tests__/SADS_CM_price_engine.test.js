import engine from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CM_price_engine';

const baseMxnItem = {
    priceFamilyId: 12,
    marginFamilyId: 1,
    quoteCurrency: 'MXN',
    quotePrice: 19.5,
    margin: 25,
    conversion: 1.78,
    weight: 1.78,
    fixedFreight: 1.72,
    freightPercent: 0,
    fixedHandling: 0.15,
    handlingPercent: 0,
    insurancePercent: 0.01,
    compensatoryCharge: 0
};

describe('SADS_CM_price_engine - helpers', () => {
    it('rounds half away from zero without float artifacts', () => {
        expect(engine.roundHalfUp(1.005, 2)).toBe(1.01);
        expect(engine.roundHalfUp(2.675, 2)).toBe(2.68);
        expect(engine.roundHalfUp(2.674, 2)).toBe(2.67);
        expect(engine.round2(32616.33 * 1.08)).toBe(35225.64);
    });

    it('parses percent values as decimal ratios or %-suffixed strings', () => {
        expect(engine.parsePercent(0.01)).toBe(0.01);
        expect(engine.parsePercent('0.01')).toBe(0.01);
        expect(engine.parsePercent('1.00%')).toBe(0.01);
        expect(engine.parsePercent('0.01%')).toBe(0.0001);
        expect(engine.parsePercent('')).toBe(0);
        expect(engine.parsePercent(null)).toBe(0);
        expect(engine.parsePercent(undefined)).toBe(0);
        expect(engine.parsePercent('abc')).toBeNull();
        expect(engine.parsePercent('abc%')).toBeNull();
    });

    it('enforces the 0.25 rounding boundary (RN-06)', () => {
        expect(engine.roundUpToQuarter(100.0)).toBe(100);
        expect(engine.roundUpToQuarter(100.25)).toBe(100.25);
        expect(engine.roundUpToQuarter(100.0000001)).toBe(100);
        expect(engine.roundUpToQuarter(100.000001)).toBe(100.25);
        expect(engine.roundUpToQuarter(100.2501)).toBe(100.5);
    });
});

describe('SADS_CM_price_engine - reference case and audit scenarios', () => {
    it('recomputes the P001 reference case to the cent', () => {
        // quote 25.10; rate 1.00; conversion 1193.40; freight + handling = 2339.06; insurance 1%; margin 25
        // Using weight 1 and fixedFreight 2339.06 gives the exact 2339.06 total charge.
        const result = engine.calculateItemPrice({
            priceFamilyId: 1,
            marginFamilyId: 1,
            quoteCurrency: engine.CURRENCY_MXN_ID,
            quotePrice: 25.1,
            margin: 25,
            conversion: 1193.4,
            weight: 1,
            fixedFreight: 2339.06,
            freightPercent: 0,
            fixedHandling: 0,
            handlingPercent: 0,
            insurancePercent: 0.01,
            compensatoryCharge: 0
        });

        expect(result.ok).toBe(true);
        expect(result.values.unitBasePrice).toBe(29954.34);
        expect(result.values.priceWithCharges).toBe(32293.4);
        expect(result.values.insuranceAmount).toBe(322.93);
        expect(result.values.priceWithoutMargin).toBe(32616.33);
        expect(result.values.profitAmount).toBe(10872.11);
        expect(result.values.finalPrice).toBe(43488.5);
        expect(result.values.level1).toBe(43488.5);
        expect(result.values.level6).toBe(35225.64);
        expect(result.storedFields).toEqual({
            custitemalm_articulo_preciocotizacion: 25.1,
            custitem_drt_ci_margen_para_venta: 25,
            custitem11: 43488.5,
            custitem_alm_preciofinal_cargos: 32616.33
        });
        expect(result.priceLevels).toEqual({
            1: 43488.5,
            6: 35225.64
        });
    });

    it('matches the worked scenarios of Audit-s03 section 4', () => {
        const s1 = engine.calculateItemPrice({ ...baseMxnItem, quotePrice: 19.5, margin: 25 });
        expect(s1.ok).toBe(true);
        expect(s1.values.priceWithoutMargin).toBe(38.42);
        expect(s1.values.finalPrice).toBe(51.25);
        expect(s1.values.level1).toBe(51.25);
        expect(s1.values.level6).toBe(41.49);

        const s2 = engine.calculateItemPrice({ ...baseMxnItem, quotePrice: 19.8, margin: 25 });
        expect(s2.ok).toBe(true);
        expect(s2.values.priceWithoutMargin).toBe(38.96);
        expect(s2.values.finalPrice).toBe(52);
        expect(s2.values.level1).toBe(52);
        expect(s2.values.level6).toBe(42.08);

        const s3 = engine.calculateItemPrice({ ...baseMxnItem, quotePrice: 19.5, margin: 27 });
        expect(s3.ok).toBe(true);
        expect(s3.values.priceWithoutMargin).toBe(38.42);
        expect(s3.values.finalPrice).toBe(52.75);
        expect(s3.values.level1).toBe(52.75);
        expect(s3.values.level6).toBe(41.49);
    });
});

describe('SADS_CM_price_engine - edge cases and validation', () => {
    it('applies USD exchange rate (RN-01) and skips when rate is missing or invalid', () => {
        const usdItem = { ...baseMxnItem, quoteCurrency: 'US Dollar', quotePrice: 2, conversion: 5.1, weight: 5.1, fixedFreight: 1.1, margin: 40 };
        expect(engine.calculateItemPrice(usdItem, {})).toEqual({
            ok: false,
            skipped: true,
            reason: 'INVALID_EXCHANGE_RATE'
        });

        const okResult = engine.calculateItemPrice(usdItem, { usdExchangeRate: 18.2 });
        expect(okResult.ok).toBe(true);
        expect(okResult.values.exchangeRate).toBe(18.2);
        expect(okResult.values.unitBasePrice).toBe(185.64);
        expect(okResult.values.priceWithoutMargin).toBe(193.94);
        expect(okResult.values.finalPrice).toBe(323.25);
        expect(okResult.values.level6).toBe(209.46);
    });

    it('handles non-zero freight and handling percentages in both ratio and % string formats', () => {
        const byRatio = engine.calculateItemPrice({
            ...baseMxnItem,
            freightPercent: 0.02,
            handlingPercent: 0.015
        });
        const byString = engine.calculateItemPrice({
            ...baseMxnItem,
            freightPercent: '2.00%',
            handlingPercent: '1.50%'
        });

        expect(byRatio.ok).toBe(true);
        expect(byRatio.values.freightPercentAmount).toBe(0.39);
        expect(byRatio.values.handlingPercentAmount).toBe(0.29);
        expect(byString).toEqual(byRatio);
    });

    it('handles weight different from conversion and non-zero compensatory charge', () => {
        const result = engine.calculateItemPrice({
            ...baseMxnItem,
            conversion: 10,
            weight: 0,
            compensatoryCharge: 12.3
        });

        expect(result.ok).toBe(true);
        expect(result.values.unitBasePrice).toBe(195);
        expect(result.values.totalCharges).toBe(0);
        expect(result.values.priceWithoutMargin).toBe(196.95);
        expect(result.values.profitAmount).toBe(65.65);
        // 196.95 + 65.65 + 12.30 = 274.90 -> ceil to 275.00
        expect(result.values.finalPrice).toBe(275);
    });

    it('skips items with missing family (DEC-08) or margin >= 100 (RN-09)', () => {
        expect(engine.calculateItemPrice({ ...baseMxnItem, priceFamilyId: '' })).toEqual({
            ok: false,
            skipped: true,
            reason: 'MISSING_PRICE_FAMILY'
        });
        expect(engine.calculateItemPrice({ ...baseMxnItem, marginFamilyId: null })).toEqual({
            ok: false,
            skipped: true,
            reason: 'MISSING_MARGIN_FAMILY'
        });
        expect(engine.calculateItemPrice({ ...baseMxnItem, margin: 100 })).toEqual({
            ok: false,
            skipped: true,
            reason: 'MARGIN_OUT_OF_RANGE'
        });
        expect(engine.calculateItemPrice({ ...baseMxnItem, margin: 120 })).toEqual({
            ok: false,
            skipped: true,
            reason: 'MARGIN_OUT_OF_RANGE'
        });
    });

    it('maps raw NetSuite item field IDs and applies family overrides', () => {
        const row = {
            custitem_pfp_famprecios_: 12,
            custitem_pfp_fammargenes_: 1,
            custitem_moneda_cotizacion: 'MXN',
            custitemalm_articulo_preciocotizacion: 19.5,
            custitem_drt_ci_margen_para_venta: 25,
            custitem_alm_articulo_conversionunidad: 1.78,
            custitem_drt_ci_precio_teorico: 1.78,
            custitem_cargofijo_flete: 1.72,
            custitem_drt_ci_flete: '0.00%',
            custitem_alm_cargofijo_maniobra: 0.15,
            custitem_drt_ci_maniobras: '0.00%',
            custitem_drt_ci_cargo_seguro: '1.00%',
            custitem26: ''
        };

        const result = engine.calculateFromNetSuiteRow(row, {}, { quotePrice: 19.8, margin: 27 });
        expect(result.ok).toBe(true);
        expect(result.storedFields.custitemalm_articulo_preciocotizacion).toBe(19.8);
        expect(result.storedFields.custitem_drt_ci_margen_para_venta).toBe(27);
        expect(result.values.priceWithoutMargin).toBe(38.96);
        expect(result.storedFields.custitem_drt_ci_exchangerate).toBeUndefined();
    });

    it('skips invalid currency, quote price, or charge fields', () => {
        expect(engine.calculateItemPrice({ ...baseMxnItem, quoteCurrency: 'EUR' }).reason).toBe('INVALID_CURRENCY');
        expect(engine.calculateItemPrice({ ...baseMxnItem, quotePrice: 0 }).reason).toBe('INVALID_QUOTE_PRICE');
        expect(engine.calculateItemPrice({ ...baseMxnItem, insurancePercent: 'bad' }).reason).toBe('INVALID_CHARGE_FIELD');
    });
});

describe('SADS_CM_price_engine - reconciliation of FAM 012 (MXN) and FAM 063 (USD)', () => {
    const familyItems = [
        // FAM 012 - MXN (9 unique items; rows exported 2026-12-22)
        { id: 11013, cur: 'MXN', fx: 1, q: 23, m: 25, conv: 140.75, w: 140.75, ff: 0, mf: 0.2, ins: '1.00%', expBase: 3237.25, expMan: 28.15, expNM: 3298.05, expF: 4397.5 },
        { id: 5643, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 140.75, w: 140.75, ff: 0, mf: 0.2, ins: '1.00%', expBase: 3237.25, expMan: 28.15, expNM: 3298.05, expF: 4122.75 },
        { id: 11014, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 181.54, w: 181.54, ff: 0, mf: 0.2, ins: '1.00%', expBase: 4175.42, expMan: 36.31, expNM: 4253.85, expF: 5317.5 },
        { id: 5644, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 181.54, w: 181.54, ff: 0, mf: 0.2, ins: '1.00%', expBase: 4175.42, expMan: 36.31, expNM: 4253.85, expF: 5317.5 },
        { id: 5645, cur: 'MXN', fx: 1, q: 21.4, m: 20, conv: 90.76, w: 90.76, ff: 1.52, mf: 0.2, ins: '1.00%', expBase: 1942.26, expMan: 18.15, expNM: 2119.35, expF: 2649.25 },
        { id: 11015, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 227.2, w: 227.2, ff: 0, mf: 0.2, ins: '1.00%', expBase: 5225.6, expMan: 45.44, expNM: 5323.75, expF: 6654.75 },
        { id: 5646, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 227.2, w: 227.2, ff: 0, mf: 0.2, ins: '1.00%', expBase: 5225.6, expMan: 45.44, expNM: 5323.75, expF: 6654.75 },
        { id: 11016, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 334.04, w: 334.04, ff: 0, mf: 0.2, ins: '1.00%', expBase: 7682.92, expMan: 66.81, expNM: 7827.23, expF: 9784.25 },
        { id: 5647, cur: 'MXN', fx: 1, q: 23, m: 20, conv: 334.04, w: 334.04, ff: 0, mf: 0.2, ins: '1.00%', expBase: 7682.92, expMan: 66.81, expNM: 7827.23, expF: 9784.25 },
        // FAM 063 - USD (38 unique items; includes 0.01% insurance and weight=0 cases)
        { id: 241, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 5.1, w: 5.1, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 185.64, expMan: 0.77, expNM: 193.94, expF: 323.25 },
        { id: 37627, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 5.06, w: 5.06, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 184.18, expMan: 0.76, expNM: 192.42, expF: 320.75 },
        { id: 242, cur: 'US Dollar', fx: 18.2, q: 2, m: 35, conv: 11.8, w: 11.8, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 429.52, expMan: 1.77, expNM: 448.71, expF: 690.5 },
        { id: 37628, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 11.39, w: 11.39, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 414.6, expMan: 1.71, expNM: 433.13, expF: 722 },
        { id: 6525, cur: 'US Dollar', fx: 18.2, q: 2.48, m: 35, conv: 8.2, w: 0, ff: 1.52, mf: 0.15, ins: '1.00%', expBase: 370.12, expMan: 0, expNM: 373.82, expF: 575.25 },
        { id: 6531, cur: 'US Dollar', fx: 18.2, q: 2.48, m: 35, conv: 8.2, w: 0, ff: 1.52, mf: 0.15, ins: '1.00%', expBase: 370.12, expMan: 0, expNM: 373.82, expF: 575.25 },
        { id: 39417, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.33, w: 29.33, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1067.61, expMan: 4.4, expNM: 1104.38, expF: 1840.75 },
        { id: 39418, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.56, w: 29.56, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1075.98, expMan: 4.43, expNM: 1113.04, expF: 1855.25 },
        { id: 39420, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.64, w: 29.64, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1078.9, expMan: 4.45, expNM: 1116.06, expF: 1860.25 },
        { id: 39419, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.72, w: 29.72, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1081.81, expMan: 4.46, expNM: 1119.07, expF: 1865.25 },
        { id: 39421, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.8, w: 29.8, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1084.72, expMan: 4.47, expNM: 1122.08, expF: 1870.25 },
        { id: 39414, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.88, w: 29.88, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1087.63, expMan: 4.48, expNM: 1125.09, expF: 1875.25 },
        { id: 39422, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.96, w: 29.96, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1090.54, expMan: 4.49, expNM: 1128.1, expF: 1880.25 },
        { id: 39514, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.04, w: 30.04, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1093.46, expMan: 4.51, expNM: 1131.12, expF: 1885.25 },
        { id: 39515, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.12, w: 30.12, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1096.37, expMan: 4.52, expNM: 1134.13, expF: 1890.25 },
        { id: 39416, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.2, w: 30.2, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1099.28, expMan: 4.53, expNM: 1137.14, expF: 1895.25 },
        { id: 39415, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.27, w: 30.27, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1101.83, expMan: 4.54, expNM: 1139.78, expF: 1899.75 },
        { id: 39516, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.36, w: 30.36, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1105.1, expMan: 4.55, expNM: 1143.16, expF: 1905.5 },
        { id: 39413, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.44, w: 30.44, ff: 1.1, mf: 0.15, ins: '0.01%', expBase: 1108.02, expMan: 4.57, expNM: 1146.18, expF: 1910.5 },
        { id: 6529, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 29.26, w: 29.26, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 1065.06, expMan: 4.39, expNM: 1112.66, expF: 1854.5 },
        { id: 6530, cur: 'US Dollar', fx: 18.2, q: 2.48, m: 35, conv: 8.2, w: 0, ff: 1.52, mf: 0.15, ins: '1.00%', expBase: 370.12, expMan: 0, expNM: 373.82, expF: 575.25 },
        { id: 7627, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 39.1, w: 39.1, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 1423.24, expMan: 5.87, expNM: 1486.84, expF: 2478.25 },
        { id: 37629, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 6.41, w: 6.41, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 233.32, expMan: 0.96, expNM: 243.74, expF: 406.25 },
        { id: 6526, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 30.38, w: 30.38, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 1105.83, expMan: 4.56, expNM: 1155.25, expF: 1925.5 },
        { id: 7628, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 1.27, w: 1.27, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 46.23, expMan: 0.19, expNM: 48.3, expF: 80.5 },
        { id: 37630, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 1.27, w: 1.27, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 46.23, expMan: 0.19, expNM: 48.3, expF: 80.5 },
        { id: 7629, cur: 'US Dollar', fx: 18.2, q: 2.48, m: 35, conv: 1.95, w: 1.95, ff: 1.52, mf: 0.15, ins: '1.00%', expBase: 88.02, expMan: 0.29, expNM: 92.18, expF: 142 },
        { id: 244, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 0.2, w: 0.2, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 7.28, expMan: 0.03, expNM: 7.61, expF: 12.75 },
        { id: 37631, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 0.18, w: 0.18, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 6.55, expMan: 0.03, expNM: 6.85, expF: 11.5 },
        { id: 245, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 2.85, w: 2.85, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 103.74, expMan: 0.43, expNM: 108.38, expF: 180.75 },
        { id: 37632, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 2.85, w: 2.85, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 103.74, expMan: 0.43, expNM: 108.38, expF: 180.75 },
        { id: 246, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 0.75, w: 0.75, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 27.3, expMan: 0.11, expNM: 28.52, expF: 47.75 },
        { id: 37633, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 0.72, w: 0.72, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 26.21, expMan: 0.11, expNM: 27.38, expF: 45.75 },
        { id: 247, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 0.49, w: 0.49, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 17.84, expMan: 0.07, expNM: 18.63, expF: 31.25 },
        { id: 37634, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 0.5, w: 0.5, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 18.2, expMan: 0.08, expNM: 19.02, expF: 31.75 },
        { id: 248, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 1.98, w: 1.98, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 72.07, expMan: 0.3, expNM: 75.3, expF: 125.5 },
        { id: 37635, cur: 'US Dollar', fx: 18.2, q: 2, m: 40, conv: 1.98, w: 1.98, ff: 1.1, mf: 0.15, ins: '1.00%', expBase: 72.07, expMan: 0.3, expNM: 75.3, expF: 125.5 },
        { id: 249, cur: 'US Dollar', fx: 18.2, q: 2.48, m: 35, conv: 3.87, w: 3.87, ff: 1.52, mf: 0.15, ins: '1.00%', expBase: 174.68, expMan: 0.58, expNM: 182.95, expF: 281.5 }
    ];

    it('matches every exported item from FAM 012 and FAM 063 to the cent', () => {
        for (const item of familyItems) {
            const result = engine.calculateItemPrice(
                {
                    priceFamilyId: item.cur === 'MXN' ? 12 : 61,
                    marginFamilyId: 1,
                    quoteCurrency: item.cur,
                    quotePrice: item.q,
                    margin: item.m,
                    conversion: item.conv,
                    weight: item.w,
                    fixedFreight: item.ff,
                    freightPercent: '0.00%',
                    fixedHandling: item.mf,
                    handlingPercent: '0.00%',
                    insurancePercent: item.ins,
                    compensatoryCharge: 0
                },
                { usdExchangeRate: item.fx }
            );

            expect(result.ok).toBe(true);
            expect({ id: item.id, unitBase: result.values.unitBasePrice }).toEqual({ id: item.id, unitBase: item.expBase });
            expect({ id: item.id, handling: result.values.handlingTotal }).toEqual({ id: item.id, handling: item.expMan });
            expect({ id: item.id, withoutMargin: result.values.priceWithoutMargin }).toEqual({ id: item.id, withoutMargin: item.expNM });
            expect({ id: item.id, finalPrice: result.values.finalPrice }).toEqual({ id: item.id, finalPrice: item.expF });
            expect(result.values.level1).toBe(item.expF);
            expect(result.values.level6).toBe(engine.round2(item.expNM * 1.08));
        }
    });
});
