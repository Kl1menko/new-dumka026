// Великі розміри коштують дорожче: XL і більші +15% до ціни менших розмірів того ж кольору.
// Ціну рахуємо при збереженні товару (адмінка, імпорт), тож у базі вже повна сума: її бачать на сайті, в кошику й платять у Hutko.
export const PLUS_SIZES = ["XL", "XXL", "3XL"];
export const PLUS_PERCENT = 15;
// Округлюємо до 50 ₴, ціни в копійках.
const STEP = 5000;

export const isPlusSize = (size) => PLUS_SIZES.includes(size);
export const plusPrice = (base) => Math.round((base * (100 + PLUS_PERCENT)) / 100 / STEP) * STEP;

// variants: [{ color, size, price, compareAt }] у копійках. Розмірам XL+ ставить ціну й стару ціну від менших розмірів
// того ж кольору (якщо такого кольору в менших немає — від будь-яких). Якщо менших розмірів немає зовсім, ціну не чіпає.
export function withPlusSizes(variants) {
  const small = variants.filter((v) => !isPlusSize(v.size) && v.price > 0);
  return variants.map((v) => {
    if (!isPlusSize(v.size)) return v;
    const same = small.filter((x) => x.color === v.color);
    const from = same.length ? same : small;
    if (!from.length) return v;
    const compareAt = Math.max(0, ...from.map((x) => x.compareAt ?? 0));
    return { ...v, price: plusPrice(Math.min(...from.map((x) => x.price))), compareAt: compareAt ? plusPrice(compareAt) : null };
  });
}
