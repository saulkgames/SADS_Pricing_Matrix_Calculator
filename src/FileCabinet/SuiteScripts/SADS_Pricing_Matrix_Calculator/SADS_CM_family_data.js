/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S05: NetSuite access of the Suitelet to the family records and to the previews waiting for confirmation.
 */
define(['N/record', 'N/cache', './SADS_CM_price_data'], (record, cache, priceData) => {
    const FAMILY = {
        price: { type: 'customrecord_pfp_famprecios', field: 'custrecord_drt_ci_f_precio' },
        margin: { type: 'customrecord_pfp_fammargenes_', field: 'custrecord_drt_ci_m_margen' }
    };
    const CACHE_NAME = 'sads_price_preview';
    const PREVIEW_SECONDS = 1800;

    // Some names come back with HTML entities (P001-S04, items per Margin Family).
    const decodeName = (name) =>
        String(name || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

    /**
     * @param {string} type `price` or `margin`.
     * @returns {Array<{id: string, name: string, value: number}>} Active families by name.
     */
    const listFamilies = (type) =>
        priceData
            .run(`SELECT id, name, ${FAMILY[type].field} AS familyvalue FROM ${FAMILY[type].type} WHERE isinactive = 'F' ORDER BY name, id`)
            .map((row) => ({ id: String(row.id), name: decodeName(row.name), value: Number(row.familyvalue) || 0 }));

    const saveValue = (type, id, value) =>
        record.submitFields({ type: FAMILY[type].type, id: Number(id), values: { [FAMILY[type].field]: value } });

    const previews = () => cache.getCache({ name: CACHE_NAME, scope: cache.Scope.PRIVATE });

    // The key carries the user, so a preview can be confirmed only by the user who made it.
    const previewKey = (userId, token) => `${userId}_${token}`;

    const savePreview = (userId, preview) => {
        const token = String(Date.now());
        previews().put({ key: previewKey(userId, token), value: JSON.stringify(preview), ttl: PREVIEW_SECONDS });
        return token;
    };

    /**
     * Reads a preview and removes it, so it is confirmed once.
     *
     * @param {number} userId User ID.
     * @param {string} token Token of `savePreview`.
     * @returns {Object|null} Preview, or null when it does not exist or expired.
     */
    const takePreview = (userId, token) => {
        if (!/^\d+$/.test(String(token || ''))) {
            return null;
        }
        const key = previewKey(userId, token);
        const text = previews().get({ key });
        if (!text) {
            return null;
        }
        previews().remove({ key });
        return JSON.parse(text);
    };

    return { listFamilies, saveValue, savePreview, takePreview };
});
