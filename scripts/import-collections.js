// Категорії й сезонні колекції зі старого магазину Shopify: назви, адреси й які товари в них.
// Shopify сам віддає це публічно (/collections/…/products.json), тож нічого вгадувати не треба.
// Лише додає й оновлює: зв'язки, додані в адмінці, лишаються. Можна запускати повторно.
import { getDb } from "../app/lib/db.server.js";
import { migrate } from "../app/lib/migrate.server.js";

const STORE = process.env.OLD_STORE_URL || "https://www.nadiyadumka.com";

// Порядок як на старому сайті. Адреси ті самі, щоб старі посилання й пошук не губили сторінки.
const CATEGORIES = [
  ["suits", "Костюми"], ["dresses", "Сукні"], ["evening-wears", "Вечірній одяг"], ["піджаки", "Піджаки"],
  ["жилеті", "Жилети"], ["blouses", "Блузи"], ["спідниці", "Спідниці"], ["штани", "Штани"], ["топи", "Топи"],
  ["шорти", "Шорти"], ["комбінезони", "Комбінезони"], ["шкіра", "Шкіряні вироби"], ["корсети", "Корсети"],
];
// Назви сезонів не чіпаємо, якщо колекція вже є: їх могли поправити в адмінці.
const SEASONS = [
  ["колекція-maku-весна-літо-2026", "Колекція «Маки» весна-літо 2026"],
  ["fall-winter-2025-26-grono", "Колекція «Гроно» осінь-зима 2025/26"],
  ["kolekcziya-kalyna-vesna-lito-2023", "Колекція «Калина» весна-літо 2023"],
  ["kolekcziya-vesna-lito-2022-okrylena-ukrayinoyu", "Колекція «Окрилена Україною» весна-літо 2022"],
  ["kolekcziya-vesna-lito-2021", "Колекція весна-літо 2021"],
];

async function productHandles(collection) {
  const handles = [];
  for (let page = 1; page < 20; page++) {
    const url = `${STORE}/collections/${encodeURIComponent(collection)}/products.json?limit=250&page=${page}`;
    const response = await fetch(url, { headers: { "User-Agent": "dumka-shop-import" } });
    if (response.status === 404) break;
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const { products } = await response.json();
    handles.push(...products.map((p) => p.handle));
    if (products.length < 250) break;
  }
  return handles;
}

const db = await getDb();
await migrate(db);
const list = [
  ...CATEGORIES.map(([handle, title], i) => ({ handle, title, kind: "category", position: 10 + i, rename: true })),
  ...SEASONS.map(([handle, title], i) => ({ handle, title, kind: "season", position: 50 + i, rename: false })),
];
let missing = 0;
for (const c of list) {
  const [row] = await db.query(`insert into collections (handle, title, kind, position) values ($1, $2, $3, $4)
    on conflict (handle) do update set kind=excluded.kind, position=excluded.position
      ${c.rename ? ", title=excluded.title" : ""}
    returning id`, [c.handle, c.title, c.kind, c.position]);
  const handles = await productHandles(c.handle);
  const found = await db.query("select id, handle from products where handle = any($1::text[])", [handles]);
  const byHandle = new Map(found.map((p) => [p.handle, p.id]));
  for (const [i, handle] of handles.entries()) {
    if (!byHandle.has(handle)) continue;
    await db.query(`insert into collection_products (collection_id, product_id, position) values ($1, $2, $3)
      on conflict (collection_id, product_id) do update set position=excluded.position`, [row.id, byHandle.get(handle), i]);
  }
  missing += handles.length - byHandle.size;
  console.log(`${c.title}: ${byHandle.size} з ${handles.length}`);
}
if (missing) console.log(`Товарів, яких ще немає в базі: ${missing}. Вони з'являться в колекціях після імпорту й повторного запуску.`);
await db.close();
