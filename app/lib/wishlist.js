// Обране зберігаємо в cookie: id товарів, найновіші попереду. Без реєстрації, на рік.
export const MAX_WISH = 100;

export function parseWish(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, MAX_WISH);
}

export function toggleWish(ids, id, save) {
  const rest = ids.filter((x) => x !== id);
  return save ? [id, ...rest].slice(0, MAX_WISH) : rest;
}
