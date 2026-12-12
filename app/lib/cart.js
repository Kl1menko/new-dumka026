// У cookie лише id варіанта й кількість. Ціни завжди беруться з бази.
export function parseCart(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((i) => i && Number.isInteger(i.v) && i.v > 0 && Number.isInteger(i.q) && i.q > 0)
    .slice(0, 50);
}

export function setItem(cart, variantId, quantity, max) {
  const q = Math.min(quantity, max);
  const rest = cart.filter((i) => i.v !== variantId);
  if (q <= 0) return rest;
  return cart.some((i) => i.v === variantId)
    ? cart.map((i) => (i.v === variantId ? { v: variantId, q } : i))
    : [...rest, { v: variantId, q }];
}

// Додає всі речі образу або жодної: неповний образ у кошику лише заплутає.
export function addAll(cart, ids, maxById) {
  let next = cart;
  for (const id of ids) {
    const before = next.find((i) => i.v === id)?.q ?? 0;
    if (before + 1 > (maxById.get(id) ?? 0)) return null;
    next = addItem(next, id, 1, maxById.get(id));
  }
  return next;
}

export function addItem(cart, variantId, quantity, max) {
  const current = cart.find((i) => i.v === variantId)?.q ?? 0;
  return setItem(cart, variantId, current + quantity, max);
}
