// У DUMKA комплект і його речі об'єднує назва: «Dust Bloom» = «Піджак Dust Bloom» + «Штани Dust Bloom»,
// «Royal Queen» = «Спідниця Royal» + «Топ Queen». За нею й складаємо серію.
const GARMENTS = {
  сукня: "dress", спідниця: "skirt", шорти: "pants", штани: "pants", жилет: "vest", жилетка: "vest",
  піджак: "jacket", жакет: "jacket", "піджак-корсет": "jacket", пальто: "coat", кейп: "coat",
  топ: "top", блуза: "top", корсет: "top", "топ-корсет": "top",
  баска: "accessory", маніжка: "accessory", "маніжка-баска": "accessory", комір: "accessory",
};

// Немає виду одягу в назві або їх кілька («Піджак Oskar Шорти Beads»), отже, це комплект.
export function kind(title) {
  const found = title.toLowerCase().split(/\s+/).filter((w) => w in GARMENTS);
  return found.length === 1 && title.toLowerCase().startsWith(found[0]) ? GARMENTS[found[0]] : "set";
}

// Назви моделей латинкою, а «палаццо» чи «з вишивкою» лише уточнення.
const tokens = (name) => name.toLowerCase().match(/[a-z\d]{2,}/g)?.filter((t) => t !== "of") ?? [];
// «Спідниця Velvet Icon / Linea» належить одразу двом серіям.
const names = (title) => (kind(title) === "set" ? [title] : title.split("/")).map(tokens).filter((t) => t.length);

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    row = row.reduce((next, up, j) => (j ? [...next, Math.min(up + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]))] : [i]), []);
  }
  return row[b.length];
}
// Skarlet / Scarlet, Latice / Lattice, Riverie / Reverie.
const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 6 && distance(a, b) <= (a.length === b.length && a.length > 6 ? 2 : 1));
const inside = (part, whole) => part.every((a) => whole.some((b) => same(a, b)));

function piecesOf(set, products) {
  const whole = tokens(set.title);
  const found = products.filter((p) => kind(p.title) !== "set")
    .flatMap((product) => names(product.title).filter((n) => inside(n, whole)).map((name) => ({ product, name })));
  const full = found.filter((f) => inside(whole, f.name));
  if (full.length) return [...new Set(full.map((f) => f.product))];
  // Частковий збіг рахується, коли він з двох слів або коли речі разом покривають усю назву комплекту.
  const best = found.filter((f) => !found.some((g) => g.name.length > f.name.length && inside(f.name, g.name)));
  const covered = whole.every((t) => best.some((f) => f.name.some((n) => same(n, t))));
  return [...new Set(best.filter((f) => covered || f.name.length > 1).map((f) => f.product))];
}

// Для комплекту повертає його речі, для речі повертає комплекти з нею та решту їхніх речей.
export function findSeries(product, products) {
  const others = products.filter((p) => p.id !== product.id);
  if (kind(product.title) === "set") return piecesOf(product, others);
  const sets = products.filter((p) => kind(p.title) === "set")
    .map((set) => ({ set, pieces: piecesOf(set, products) })).filter(({ pieces }) => pieces.some((p) => p.id === product.id))
    .sort((a, b) => a.pieces.length - b.pieces.length);
  return [...new Set([...sets.slice(0, 2).map((s) => s.set), ...(sets[0]?.pieces ?? [])])].filter((p) => p.id !== product.id);
}

// Схожі: той самий вид одягу з найближчого сезону (сусідні id), бо каталог поповнюють колекціями.
export const findRelated = (product, products, skip) => products
  .filter((p) => p.id !== product.id && !skip.includes(p) && kind(p.title) === kind(product.title))
  .sort((a, b) => Math.abs(a.id - product.id) - Math.abs(b.id - product.id));
