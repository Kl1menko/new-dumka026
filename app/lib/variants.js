// Спільне для сторінки товару й швидкого додавання.
export const canBuy = (v) => v.stock > 0 || v.allow_backorder;
export const distinct = (list) => [...new Set(list)];
// null означає «ще не обрано», тому підходить будь-яке значення.
export const fits = (v, values) => values.every((x, i) => x === null || x === v.option_values[i]);
