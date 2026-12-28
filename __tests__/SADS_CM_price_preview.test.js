import preview from 'SuiteScripts/SADS_Pricing_Matrix_Calculator/SADS_CM_price_preview';

// Item of the audit worked scenarios (Audit-s03, section 4).
const item = (values) => ({
    isinactive: 'F',
    custitem_pfp_famprecios_: 24,
    custitem_pfp_fammargenes_: 85,
    custitem_moneda_cotizacion: 1,
    custitem_alm_articulo_conversionunidad: 1.78,
    custitem_drt_ci_precio_teorico: 1.78,
    custitem_cargofijo_flete: 1.72,
    custitem_drt_ci_flete: 0,
    custitem_alm_cargofijo_maniobra: 0.15,
    custitem_drt_ci_maniobras: 0,
    custitem_drt_ci_cargo_seguro: 0.01,
    custitem26: null,
    custitem11: 51.25,
    quote: 19.5,
    margin: 25,
    ...values
});

describe('SADS_CM_price_preview', () => {
    it('uses the new price and compares with the stored final price', () => {
        const summary = preview.summarize(
            { type: 'price', next: 19.8 },
            [
                item({ id: 1 }),
                item({ id: 2, custitem11: 50 }),
                item({ id: 3, custitem11: null }),
                item({ id: 4, isinactive: 'T' }),
                item({ id: 5, custitem_pfp_fammargenes_: null })
            ],
            { usdExchangeRate: null }
        );
        // Final price 52.00.
        expect(summary).toEqual({
            processed: 5,
            updated: 3,
            skipped: 2,
            skippedByReason: { INACTIVE: 1, MISSING_MARGIN_FAMILY: 1 },
            withoutStoredPrice: 1,
            amount: { min: 0.75, max: 2 },
            percent: { min: 1.46, max: 4 }
        });
    });

    it('uses the new margin', () => {
        const summary = preview.summarize({ type: 'margin', next: 27 }, [item({ id: 1 })], {});
        // Final price 52.75.
        expect(summary.amount).toEqual({ min: 1.5, max: 1.5 });
    });

    it('has no range when no item can be compared', () => {
        const summary = preview.summarize({ type: 'price', next: 19.8 }, [item({ id: 1, custitem11: 0 })], {});
        expect(summary).toMatchObject({ updated: 1, withoutStoredPrice: 1, amount: null, percent: null });
    });

    it('applies the exchange rate to USD items', () => {
        const rows = [item({ id: 1, custitem_moneda_cotizacion: 2 })];
        expect(preview.usesUsd(rows)).toBe(true);
        expect(preview.usesUsd([item({ id: 1 })])).toBe(false);
        const amount = (usdExchangeRate) =>
            preview.summarize({ type: 'price', next: 19.5 }, rows, { usdExchangeRate }).amount.max;
        expect(amount(1)).toBe(0);
        expect(amount(18)).toBeGreaterThan(700);
    });
});
