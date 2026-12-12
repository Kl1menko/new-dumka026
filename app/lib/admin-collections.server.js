import { getDb } from "./db.server.js";
import { KINDS } from "./admin-labels.js";
import { isPhoto, slugify } from "./product-form.js";

export async function listCollections() {
  const db = await getDb();
  return db.query(`select c.id::int, c.handle, c.title, c.kind, coalesce(c.image_url, (
      select i.url from collection_products cp join product_images i on i.product_id=cp.product_id
      where cp.collection_id=c.id order by cp.position, i.position limit 1)) as image,
      (select count(*)::int from collection_products cp join products p on p.id=cp.product_id
        where cp.collection_id=c.id and p.status='active') as active,
      (select count(*)::int from collection_products cp where cp.collection_id=c.id) as total
    from collections c order by c.position, c.id`);
}

// Стрілки ↑ ↓ у списку: міняємо місцями з сусідом того ж типу й перенумеровуємо, щоб позиції не повторювались.
export async function moveCollection(id, step) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [c] = await tx.query("select kind from collections where id=$1", [id]);
    if (!c) return false;
    const ids = (await tx.query("select id::int from collections where kind=$1 order by position, id", [c.kind])).map((r) => r.id);
    const from = ids.indexOf(id), to = from + step;
    if (to < 0 || to >= ids.length) return false;
    ids.splice(to, 0, ...ids.splice(from, 1));
    const [{ base }] = await tx.query("select coalesce(min(position), 0)::int as base from collections where kind=$1", [c.kind]);
    for (const [i, x] of ids.entries()) await tx.query("update collections set position=$2 where id=$1", [x, base + i]);
    return true;
  });
}

const productRows = (db, collectionId) => db.query(`select p.id::int, p.title, p.status,
    (select url from product_images i where i.product_id=p.id order by position, id limit 1) as image
  from collection_products cp join products p on p.id=cp.product_id where cp.collection_id=$1 order by cp.position, p.id`, [collectionId]);

export async function getCollectionForm(id) {
  if (id === null) return { form: { title: "", title_en: "", kind: "category", image: "", products: [] }, handle: null, products: [] };
  const db = await getDb();
  const [c] = await db.query("select id::int, handle, title, title_en, kind, image_url from collections where id=$1", [id]);
  if (!c) return null;
  const products = await productRows(db, id);
  return { handle: c.handle, products, form: { title: c.title, title_en: c.title_en ?? "", kind: c.kind, image: c.image_url ?? "", products: products.map((p) => p.id) } };
}

export function validateCollection(input) {
  const text = (v, max) => String(v ?? "").trim().slice(0, max);
  const errors = [];
  const value = {
    title: text(input.title, 120), title_en: text(input.title_en, 120) || null,
    kind: Object.hasOwn(KINDS, input.kind) ? input.kind : "category", image: text(input.image, 1000) || null,
    products: [...new Set((Array.isArray(input.products) ? input.products : []).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, 2000),
  };
  if (!value.title) errors.push("Вкажіть назву");
  if (value.image && !isPhoto(value.image)) errors.push("Неправильна адреса фото");
  return { value, errors };
}

// Адресу (handle) задаємо лише для нової колекції: зміна зламала б старі посилання й позиції в пошуку.
export async function saveCollection(id, value) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    let collectionId = id;
    if (id === null) {
      const base = slugify(value.title) || "collection";
      const taken = new Set((await tx.query("select handle from collections where handle like $1", [`${base}%`])).map((r) => r.handle));
      let handle = base;
      for (let n = 2; taken.has(handle); n++) handle = `${base}-${n}`;
      const [{ next }] = await tx.query("select coalesce(max(position), 0)::int + 1 as next from collections where kind=$1", [value.kind]);
      collectionId = (await tx.query(`insert into collections (handle, title, title_en, kind, image_url, position)
        values ($1,$2,$3,$4,$5,$6) returning id::int`, [handle, value.title, value.title_en, value.kind, value.image, next]))[0].id;
    } else {
      const rows = await tx.query("update collections set title=$2, title_en=$3, kind=$4, image_url=$5 where id=$1 returning id",
        [id, value.title, value.title_en, value.kind, value.image]);
      if (!rows.length) return { error: "Колекцію не знайдено" };
    }
    await tx.query("delete from collection_products where collection_id=$1 and product_id <> all($2::bigint[])", [collectionId, value.products]);
    // Товари, видалені за цей час, просто пропускаємо.
    await tx.query(`insert into collection_products (collection_id, product_id, position)
      select $1, p.id, x.i from unnest($2::bigint[]) with ordinality as x(id, i) join products p on p.id=x.id
      on conflict (collection_id, product_id) do update set position=excluded.position`, [collectionId, value.products]);
    return { id: collectionId };
  });
}

export async function deleteCollection(id) {
  const db = await getDb();
  await db.query("delete from collections where id=$1", [id]);
}
