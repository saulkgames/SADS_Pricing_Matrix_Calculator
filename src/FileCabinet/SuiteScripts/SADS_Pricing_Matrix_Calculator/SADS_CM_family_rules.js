/**
 * @NApiVersion 2.1
 * @NModuleScope SameAccount
 *
 * P001-S05: rules for a change (DEC-15, DEC-21) or a creation (DEC-20) of a Price Family or Margin Family.
 * No N/ imports.
 * Messages are shown to the user, so they are in Spanish.
 */
define(['./SADS_CM_price_request'], (priceRequest) => {
    const DEFAULT_LIMITS = Object.freeze({ maxPricePct: 6, minDays: 7, maxMarginPct: 50, maxFamilies: 10 });
    // Absorbs binary float noise, so a change of exactly the limit passes.
    const EPSILON = 1e-7;

    /**
     * @param {Object} raw Limits as read from the script parameters.
     * @returns {Object} Limits. An empty or invalid value takes the default.
     */
    const readLimits = (raw) =>
        Object.keys(DEFAULT_LIMITS).reduce((limits, key) => {
            const value = raw[key];
            const isEmpty = value === null || value === undefined || value === '';
            const number = Number(value);
            return { ...limits, [key]: !isEmpty && number >= 0 ? number : DEFAULT_LIMITS[key] };
        }, {});

    const percentChange = (current, next) => (current > 0 ? ((next - current) / current) * 100 : null);

    const exceeds = (current, next, limit) => Math.abs(percentChange(current, next)) > limit + EPSILON;

    const hasTwoDecimals = (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;

    const checkPrice = ({ next }, current, lastChange, limits, now) => {
        const reasons = [];
        if (next <= 0) {
            reasons.push('el precio debe ser mayor que 0');
        }
        if (!hasTwoDecimals(next)) {
            reasons.push('el precio admite máximo 2 decimales');
        }
        if (exceeds(current, next, limits.maxPricePct)) {
            reasons.push(`el cambio supera ${limits.maxPricePct}%`);
        }
        if (lastChange && priceRequest.daysBetween(lastChange, now) < limits.minDays) {
            reasons.push(`el último cambio fue el ${priceRequest.formatDay(lastChange)}; deben pasar ${limits.minDays} días`);
        }
        return reasons;
    };

    const checkMargin = ({ next }, current, limits) => {
        const reasons = [];
        if (next <= 0 || next >= 100) {
            reasons.push('el margen debe ser mayor que 0 y menor que 100');
        }
        if (exceeds(current, next, limits.maxMarginPct)) {
            reasons.push(`el cambio supera ${limits.maxMarginPct}% del margen actual`);
        }
        return reasons;
    };

    const checkChange = (type, change, family, state, limits) => {
        if (!family) {
            return ['la familia no existe o está inactiva'];
        }
        if (state.open.has(change.id)) {
            return ['tiene una actualización en proceso'];
        }
        if (change.shown !== family.value) {
            return ['su valor cambió desde que se mostró; recarga la página'];
        }
        if (change.next === null) {
            return ['el valor nuevo no es un número válido'];
        }
        if (!(family.value > 0)) {
            return ['su valor actual es 0 y no se puede calcular el cambio'];
        }
        if (change.next === family.value) {
            return ['el valor nuevo es igual al actual'];
        }
        return type === 'price'
            ? checkPrice(change, family.value, state.lastChange[change.id], limits, state.now)
            : checkMargin(change, family.value, limits);
    };

    /**
     * Validates every change. The caller writes nothing when there is one error.
     *
     * @param {string} type `price` or `margin`.
     * @param {Array<{id: string, shown: number, next: number|null}>} changes Submitted changes.
     * @param {{families: Array<{id: string, name: string, value: number}>, lastChange: Object, open: Set<string>, now: string}} state Values read now.
     * @param {Object} limits Limits of `readLimits`.
     * @returns {{changes: Array<{id: string, name: string, current: number, next: number}>, errors: string[]}} Result.
     */
    const validate = (type, changes, state, limits) => {
        const errors = [];
        if (changes.length > limits.maxFamilies) {
            errors.push(`Son ${changes.length} familias; el máximo por envío es ${limits.maxFamilies}.`);
        }
        const byId = new Map(state.families.map((family) => [family.id, family]));
        const valid = [];
        changes.forEach((change) => {
            const family = byId.get(change.id);
            const reasons = checkChange(type, change, family, state, limits);
            if (reasons.length > 0) {
                errors.push(`${family ? family.name : 'Familia'} (${change.id}): ${reasons.join('; ')}.`);
                return;
            }
            valid.push({ id: change.id, name: family.name, current: family.value, next: change.next });
        });
        return { changes: valid, errors };
    };

    const collapseSpaces = (text) => String(text || '').trim().replace(/\s+/g, ' ');

    const checkName = (name, families) => {
        if (!name) {
            return ['El nombre es obligatorio.'];
        }
        const wanted = name.toLowerCase();
        return families.some((family) => collapseSpaces(family.name).toLowerCase() === wanted)
            ? [`Ya existe una familia activa con el nombre "${name}".`]
            : [];
    };

    const checkNewNumber = (label, text, isInRange, rangeReason) => {
        if (!String(text || '').trim()) {
            return { errors: [`${label} es obligatorio.`] };
        }
        const value = priceRequest.parseNumber(text);
        if (value === null) {
            return { errors: [`${label} no es un número válido.`] };
        }
        return { value, errors: isInRange(value) ? [] : [`${label} ${rangeReason}.`] };
    };

    const checkNewPrice = (label, text) => {
        const result = checkNewNumber(label, text, (value) => value > 0, 'debe ser mayor que 0');
        if (result.value !== undefined && !hasTwoDecimals(result.value)) {
            result.errors.push(`${label} admite máximo 2 decimales.`);
        }
        return result;
    };

    const checkUnit = (text, units) => {
        if (!text) {
            return ['La unidad de cotización es obligatoria.'];
        }
        return units.some((unit) => unit.id === String(text)) ? [] : ['La unidad de cotización no es válida.'];
    };

    /**
     * Validates a new family. The caller writes nothing when there is one error.
     *
     * @param {string} type `price` or `margin`.
     * @param {{name: string, price?: string, spot?: string, unit?: string, margin?: string}} input Text as submitted.
     * @param {{families: Array<{name: string}>, units: Array<{id: string}>}} state Active families of the type and quote units.
     * @returns {{family: Object, errors: string[]}} Values to save, valid only without errors.
     */
    const validateNewFamily = (type, input, { families, units }) => {
        const name = collapseSpaces(input.name);
        const errors = checkName(name, families);
        if (type === 'margin') {
            const margin = checkNewNumber('El margen', input.margin, (value) => value > 0 && value < 100, 'debe ser mayor que 0 y menor que 100');
            return { family: { name, margin: margin.value }, errors: errors.concat(margin.errors) };
        }
        const price = checkNewPrice('El precio base', input.price);
        const spot = checkNewPrice('El precio spot', input.spot);
        return {
            family: { name, price: price.value, spot: spot.value, unit: Number(input.unit) },
            errors: errors.concat(price.errors, spot.errors, checkUnit(input.unit, units))
        };
    };

    return { DEFAULT_LIMITS, readLimits, percentChange, validate, validateNewFamily };
});
