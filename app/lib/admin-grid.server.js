import { getDb } from "./db.server.js";

// «Сітка»: порядок товарів так, як їх видно на сайті. key — "all" (Весь каталог) або id категорії чи колекції.
// Добірки для головної сюди не входять: їх розставляють на сторінці «Головна».
export async function getGrid(key) {
  const db = await getDb();
  const collections = await db.query(`select c.id::int, c.title, c.kind, count(p.id)::int as n from collections c
      left join collection_products cp on cp.collection_id=c.id left join products p on p.id=cp.product_id and p.status='active'
    where c.kind <> 'hidden' group by c.id order by case c.kind when 'category' then 0 else 1 end, c.position, c.id`);
  const id = key === "all" ? null : Number(key);
  if (id !== null && !collections.some((c) => c.id === id)) return null;
  const products = await db.query(`select p.id::int, p.title,
      (select url from product_images i where i.product_id=p.id order by position, id limit 1) as image,
      exists(select 1 from variants v where v.product_id=p.id and (v.stock>0 or v.allow_backorder)) as available
    from products p ${id === null ? "" : "join collection_products cp on cp.product_id=p.id and cp.collection_id=$1"}
    where p.status='active' order by ${id === null ? "p.position" : "cp.position"} nulls first, p.id desc`, id === null ? [] : [id]);
  return { key: id === null ? "all" : String(id), collections, products };
}

// ids — видимі товари в новому порядку. Решта (чернетки, архів і щойно додані, яких менеджер ще не бачив)
// стають перед ними: так новий товар не загубиться в кінці, а прихований після повернення буде помітним.
export async function saveGrid(key, input) {
  const id = key === "all" ? null : Number(key);
  if (id !== null && !Number.isSafeInteger(id)) return false;
  const ids = [...new Set((Array.isArray(input) ? input : []).filter((x) => Number.isSafeInteger(x) && x > 0))];
  const db = await getDb();
  return db.transaction(async (tx) => {
    const current = id === null
      ? await tx.query("select id::int from products order by position nulls first, id desc for update")
      : await tx.query("select product_id::int as id from collection_products where collection_id=$1 order by position nulls first, product_id desc for update", [id]);
    if (id !== null && !current.length && !(await tx.query("select 1 from collections where id=$1", [id])).length) return false;
    const known = new Set(current.map((r) => r.id));
    const shown = ids.filter((x) => known.has(x));
    const order = [...current.map((r) => r.id).filter((x) => !shown.includes(x)), ...shown];
    if (id === null) {
      await tx.query("update products p set position=x.i from unnest($1::bigint[]) with ordinality as x(id, i) where p.id=x.id", [order]);
    } else {
      await tx.query(`update collection_products cp set position=x.i from unnest($2::bigint[]) with ordinality as x(id, i)
        where cp.collection_id=$1 and cp.product_id=x.id`, [id, order]);
    }
    return true;
  });
}
