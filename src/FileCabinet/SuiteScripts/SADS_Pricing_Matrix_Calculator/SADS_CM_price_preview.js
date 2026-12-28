/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S05: impact of one family change (DEC-14). No N/ imports.
 */
define(['./SADS_CM_price_batch', './SADS_CM_price_engine'], (batch, engine) => {
    const usesUsd = (rows) =>
        rows.some((row) => String(row.custitem_moneda_cotizacion) === String(engine.CURRENCY_USD_ID));

    const range = (values) =>
        values.length === 0
            ? null
            : values.reduce(
                  ({ min, max }, value) => ({ min: Math.min(min, value), max: Math.max(max, value) }),
                  { min: Infinity, max: -Infinity }
              );

    /**
     * Prices the items with the new family value and compares the final price with the stored `custitem11`.
     *
     * @param {{type: string, next: number}} change Family change.
     * @param {Object[]} rows Item rows of the family.
     * @param {{usdExchangeRate?: number}} context Run context.
     * @returns {Object} Counts and minimum and maximum change, in MXN and in percent. A range is null without items to compare.
     */
    const summarize = (change, rows, context) => {
        const column = change.type === 'price' ? 'quote' : 'margin';
        const { priced, skipped } = batch.priceRows(
            rows.map((row) => ({ ...row, [column]: change.next })),
            context
        );
        const skippedByReason = skipped.reduce(
            (counts, { reason }) => ({ ...counts, [reason]: (counts[reason] || 0) + 1 }),
            {}
        );
        const compared = priced
            .map(({ row, values }) => ({ stored: Number(row.custitem11), final: values.finalPrice }))
            .filter(({ stored }) => stored > 0);
        return {
            processed: priced.length + skipped.length,
            updated: priced.length,
            skipped: skipped.length,
            skippedByReason,
            withoutStoredPrice: priced.length - compared.length,
            amount: range(compared.map(({ stored, final }) => engine.round2(final - stored))),
            percent: range(compared.map(({ stored, final }) => engine.round2(((final - stored) / stored) * 100)))
        };
    };

    return { usesUsd, summarize };
});
