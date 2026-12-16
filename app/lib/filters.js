// Стандартне сортування — «Новинки»: порядок, який менеджер задає в адмінці («Сітка»), нові товари в ньому першими.
export const SORTS = { "": "Новинки", cheap: "Спершу дешевші", expensive: "Спершу дорожчі" };
// Межі в гривнях: «від-до», порожнє значення = без межі.
export const PRICES = { "-15000": "До 15 000 ₴", "15000-25000": "15 000–25 000 ₴", "25000-": "Від 25 000 ₴" };

export function parseFilters(q) {
  const list = (name) => [...new Set(q.getAll(name).map((v) => v.trim().slice(0, 100)).filter(Boolean))].slice(0, 20);
  const price = Object.hasOwn(PRICES, q.get("price")) ? q.get("price") : "";
  const [min, max] = price.split("-").map((v) => (v ? Number(v) * 100 : null));
  return {
    sizes: list("size"), colors: list("color"), seasons: list("season"), price, priceMin: min ?? null, priceMax: max ?? null,
    inStock: q.get("stock") === "1",
    sort: q.get("sort") && Object.hasOwn(SORTS, q.get("sort")) ? q.get("sort") : "",
    page: Math.min(1000, Math.max(1, Math.trunc(Number(q.get("page"))) || 1)),
  };
}

// Номери сторінок для навігації: 1 … 4 5 6 … 12. null = три крапки. Замість однієї пропущеної сторінки показуємо її саму.
export function pageNumbers(page, last) {
  const shown = [1, page - 1, page, page + 1, last].filter((n) => n >= 1 && n <= last);
  return [...new Set(shown)].flatMap((n, i, all) => {
    const gap = n - (all[i - 1] ?? n);
    return gap > 2 ? [null, n] : gap === 2 ? [n - 1, n] : [n];
  });
}

// Нова адреса після зміни фільтра. Сторінку завжди скидаємо на першу.
export function withFilter(q, name, value, { multiple = false } = {}) {
  const next = new URLSearchParams(q);
  next.delete("page");
  if (multiple) {
    const values = next.getAll(name);
    next.delete(name);
    for (const v of values.includes(value) ? values.filter((x) => x !== value) : [...values, value]) next.append(name, v);
  } else if (value && next.get(name) !== value) next.set(name, value);
  else next.delete(name);
  return next;
}
