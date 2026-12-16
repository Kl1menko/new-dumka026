import { MAX_POPULAR } from "./admin-labels.js";
import { getDb } from "./db.server.js";

// «Популярне» в пошуку: товари, які вибрав менеджер, у його порядку. Лежать у pages зі slug 'search'.
export const popularIds = (sections) => {
  const block = (Array.isArray(sections) ? sections : []).find((s) => s?.type === "popular");
  return [...new Set((Array.isArray(block?.products) ? block.products : []).map(Number).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, MAX_POPULAR);
};

export async function getSearchForm() {
  const db = await getDb();
  const [page] = await db.query("select sections from pages where slug='search'");
  const ids = popularIds(page?.sections);
  const rows = ids.length ? await db.query(`select p.id::int, p.title, p.status,
      (select url from product_images i where i.product_id=p.id order by position, id limit 1) as image,
      exists(select 1 from variants v where v.product_id=p.id and (v.stock>0 or v.allow_backorder)) as available
    from products p where p.id = any($1::bigint[])`, [ids]) : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const products = ids.map((id) => byId.get(id)).filter(Boolean);
  return { form: { products: products.map((p) => p.id) }, products };
}

export async function saveSearch(input) {
  const ids = popularIds([{ type: "popular", products: input?.products }]);
  const db = await getDb();
  const existing = ids.length ? (await db.query("select id::int from products where id = any($1::bigint[])", [ids])).map((r) => r.id) : [];
  const products = ids.filter((id) => existing.includes(id));
  await db.query(`insert into pages (slug, title, sections, published) values ('search', 'Пошук', $1::jsonb, false)
    on conflict (slug) do update set sections=excluded.sections, updated_at=now()`, [JSON.stringify([{ type: "popular", products }])]);
}
