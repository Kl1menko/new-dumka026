import { getDb } from "./db.server.js";
import { SIZES } from "./format.js";
import { findRelated, findSeries } from "./series.js";
import { popularIds } from "./admin-search.server.js";

const CARD = `select p.id, p.handle, p.title, p.title_en,
  (select min(price_uah) from variants v where v.product_id=p.id) as price,
  (select max(compare_at_uah) from variants v where v.product_id=p.id) as compare_at,
  exists(select 1 from variants v where v.product_id=p.id and (v.stock>0 or v.allow_backorder)) as available,
  array(select url from product_images i where i.product_id=p.id order by position, id limit 2) as images,
  p.tags && array['новинка','Новинка','new','New'] as is_new,
  not exists(select 1 from variants v where v.product_id=p.id and v.stock>0) as made_to_order,
  array(select v.option_values[array_position(p.options,'Колір')] from variants v
    where v.product_id=p.id and 'Колір' = any(p.options) group by 1 order by min(v.position)) as colors
  from products p`;
const SORTS = { cheap: "price, p.id", expensive: "price desc, p.id" };

export async function getCollections() {
  const db = await getDb();
  return db.query(`select c.id, c.handle, c.title, c.title_en, c.kind, coalesce(c.image_url, (
      select i.url from collection_products cp join product_images i on i.product_id=cp.product_id
      where cp.collection_id=c.id order by cp.position, i.position limit 1)) as image_url
    from collections c
    where exists(select 1 from collection_products cp join products p on p.id=cp.product_id
      where cp.collection_id=c.id and p.status='active')
    order by c.position, c.id`);
}

export async function getCollection(handle) {
  if (handle === "all") return { id: null, handle, title: "Усі товари", description: "" };
  const db = await getDb();
  return (await db.query("select * from collections where handle=$1", [handle]))[0];
}

export async function getProducts({ collectionId = null, sizes = [], colors = [], seasons = [], priceMin = null, priceMax = null, inStock = false, sort = null, search = null, exclude = null, limit = 24, offset = 0 } = {}) {
  const db = await getDb();
  // Без сортування — порядок з адмінки: у колекції її власний, у «Весь каталог» загальний. Ще не розставлені (нові) — першими.
  const order = SORTS[sort] ?? "position nulls first, p.id desc";
  const rows = await db.query(`select *, count(*) over()::int as total from (${CARD.replace(" from products p", ", case when $1::bigint is null then p.position else cp.position end as position from products p")}
      left join collection_products cp on cp.product_id=p.id and cp.collection_id=$1::bigint
      where p.status='active' and ($1::bigint is null or cp.collection_id is not null)
        and exists(select 1 from variants v where v.product_id=p.id
          and (cardinality($2::text[])=0 or v.option_values && $2::text[])
          and (cardinality($7::text[])=0 or v.option_values && $7::text[])
          and ($8::int is null or v.price_uah >= $8::int) and ($9::int is null or v.price_uah <= $9::int)
          and (not $10::boolean or v.stock>0 or v.allow_backorder))
        and ($3::text[] is null or not exists(select 1 from unnest($3::text[]) term where strpos(lower(concat_ws(' ',
          p.title, p.title_en, p.product_type, array_to_string(p.tags,' '),
          (select string_agg(concat_ws(' ', c.title, c.title_en),' ') from collection_products x join collections c on c.id=x.collection_id where x.product_id=p.id),
          (select string_agg(concat_ws(' ', v.sku, array_to_string(v.option_values,' ')),' ') from variants v where v.product_id=p.id)
        )), term) = 0))
        and ($4::bigint is null or p.id<>$4::bigint)
        and (cardinality($11::text[])=0 or exists(select 1 from collection_products x join collections c on c.id=x.collection_id
          where x.product_id=p.id and c.kind='season' and c.handle = any($11::text[])))
    ) p order by ${order} limit $5::int offset $6::int`,
    // Розмір чи колір без наявності нікому не потрібен, тому разом із ними вимагаємо й залишок.
    [collectionId, sizes, search, exclude, limit, offset, colors, priceMin, priceMax, inStock || sizes.length + colors.length > 0, seasons]);
  return { products: rows, total: rows[0]?.total ?? 0 };
}

export async function getFacets(collectionId) {
  const db = await getDb();
  const seasons = await db.query(`select c.handle, c.title, c.title_en from collections c where c.kind='season' and exists(
      select 1 from collection_products s join products p on p.id=s.product_id and p.status='active'
      where s.collection_id=c.id and ($1::bigint is null or exists(
        select 1 from collection_products cp where cp.product_id=p.id and cp.collection_id=$1::bigint)))
    order by c.position, c.id`, [collectionId]);
  const rows = await db.query(`select distinct name, value from products p
    join variants v on v.product_id=p.id
    cross join lateral unnest(p.options, v.option_values) as o(name, value)
    where p.status='active' and name in ('Розмір','Колір') and value <> '' and (v.stock>0 or v.allow_backorder) and ($1::bigint is null or exists(
      select 1 from collection_products cp where cp.product_id=p.id and cp.collection_id=$1::bigint))`, [collectionId]);
  const rank = (s) => (SIZES.indexOf(s) + 1 || 99);
  const values = (name) => rows.filter((r) => r.name === name).map((r) => r.value)
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "uk", { numeric: true }));
  return { sizes: values("Розмір"), colors: values("Колір"), seasons };
}

export async function getProduct(handle) {
  const db = await getDb();
  const [product] = await db.query("select * from products where handle=$1 and status='active'", [handle]);
  if (!product) return null;
  const [images, variants] = await Promise.all([
    db.query("select url, alt from product_images where product_id=$1 order by position, id", [product.id]),
    db.query(`select id, option_values, sku, price_uah, compare_at_uah, stock, allow_backorder, image_url
      from variants where product_id=$1 order by position, id`, [product.id]),
  ]);
  return variants.length ? { ...product, images, variants: variants.map((v) => ({ ...v, id: Number(v.id) })) } : null;
}

// Картки для сторінки товару: речі тієї самої серії та схожі товари в наявності.
export async function getCompanions(product) {
  const db = await getDb();
  const all = (await db.query(`select p.id, p.title from products p where p.status='active'
    and exists(select 1 from variants v where v.product_id=p.id and (v.stock>0 or v.allow_backorder))`))
    .map((p) => ({ ...p, id: Number(p.id) }));
  const self = { id: Number(product.id), title: product.title };
  const series = findSeries(self, all).slice(0, 5);
  const related = findRelated(self, all, series).slice(0, 4);
  const cards = await db.query(`${CARD} where p.id = any($1::bigint[])`, [[...series, ...related].map((p) => p.id)]);
  const card = (p) => cards.find((c) => Number(c.id) === p.id);
  return { series: series.map(card), related: related.map(card) };
}

// Спершу речі, що складають образ із товарами в кошику, далі бестселери.
export async function getCartSuggestions(productIds, limit = 4) {
  const db = await getDb();
  return db.query(`select * from (${CARD.replace(" from products p", `,
      exists(select 1 from look_items a join look_items b on b.look_id=a.look_id join looks l on l.id=a.look_id
        where l.active and a.product_id=p.id and b.product_id = any($1::bigint[])) as in_look,
      (select cp.position from collection_products cp join collections c on c.id=cp.collection_id
        where cp.product_id=p.id and c.handle='bestsellers') as best from products p`)}
      where p.status='active' and p.id <> all($1::bigint[])
    ) p where available and (in_look or best is not null) order by in_look desc, best limit $2::int`, [productIds, limit]);
}

// Картки в заданому порядку: для обраного й нещодавно переглянутих.
export async function getCards(ids) {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.query(`${CARD} where p.id = any($1::bigint[]) and p.status='active'`, [ids]);
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export async function getVariantsForCart(ids) {
  if (!ids.length) return [];
  const db = await getDb();
  const rows = await db.query(`select v.id, v.product_id, v.option_values, v.price_uah, v.stock, v.allow_backorder, p.title, p.title_en, p.handle,
      coalesce(v.image_url,(select url from product_images i where i.product_id=p.id order by position, id limit 1)) as image
    from variants v join products p on p.id=v.product_id
    where v.id = any($1::bigint[]) and p.status='active'`, [ids]);
  return rows.map((v) => ({ ...v, id: Number(v.id), max: v.allow_backorder ? 99 : Math.max(0, v.stock) }));
}

// Образ показуємо лише тоді, коли всі його речі є в продажу.
export async function getLook(handle) {
  const db = await getDb();
  const [look] = await db.query("select * from looks where handle=$1 and active", [handle]);
  if (!look) return null;
  const items = await db.query(`select p.handle, li.image_url from look_items li
    join products p on p.id=li.product_id where li.look_id=$1 order by li.position`, [look.id]);
  const products = await Promise.all(items.map(async (i) => {
    const p = await getProduct(i.handle);
    return p && { id: p.id, handle: p.handle, title: p.title, title_en: p.title_en, variants: p.variants, image: i.image_url ?? p.images[0]?.url };
  }));
  const buyable = products.every((p) => p?.variants.some((v) => v.stock > 0 || v.allow_backorder));
  return products.length > 1 && buyable ? { title: look.title, image: look.image_url, items: products } : null;
}

export async function getPage(slug) {
  const db = await getDb();
  return (await db.query("select title, sections from pages where slug=$1 and published", [slug]))[0];
}

// «Популярне» в пошуку: вибране в адмінці (лише те, що можна купити), а якщо там порожньо — перші бестселери.
export async function getPopular() {
  const db = await getDb();
  const [page] = await db.query("select sections from pages where slug='search'");
  const picked = (await getCards(popularIds(page?.sections))).filter((p) => p.available);
  if (picked.length) return picked;
  const best = await getCollection("bestsellers");
  return (await getProducts({ collectionId: best?.id ?? null, limit: 4 })).products;
}
