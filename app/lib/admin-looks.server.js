import { getDb } from "./db.server.js";
import { MAX_LOOK_ITEMS } from "./admin-labels.js";
import { isPhoto, slugify } from "./product-form.js";

// Образи стоять на головній (блок «Зберіть образ»). Перевіряємо, де саме, щоб не видалити той, що на сторінці.
const usedOnHome = async (db) => new Set((await db.query(`select s->>'look' as handle from pages, jsonb_array_elements(sections) s
  where slug='home' and s->>'type'='look'`)).map((r) => r.handle));

export async function listLooks() {
  const db = await getDb();
  const [rows, home] = await Promise.all([
    db.query(`select l.id::int, l.handle, l.title, l.image_url as image, l.active,
        (select count(*)::int from look_items i where i.look_id=l.id) as items,
        (select count(*)::int from look_items i join products p on p.id=i.product_id where i.look_id=l.id and p.status<>'active') as hidden
      from looks l order by l.id desc`),
    usedOnHome(db),
  ]);
  return rows.map((l) => ({ ...l, onHome: home.has(l.handle) }));
}

const productRows = (db, lookId) => db.query(`select p.id::int, p.title, p.status,
    (select url from product_images i where i.product_id=p.id order by position, id limit 1) as image
  from look_items li join products p on p.id=li.product_id where li.look_id=$1 order by li.position`, [lookId]);

export async function getLookForm(id) {
  if (id === null) return { form: { title: "", image: "", active: true, products: [] }, products: [], onHome: false };
  const db = await getDb();
  const [l] = await db.query("select id::int, handle, title, image_url, active from looks where id=$1", [id]);
  if (!l) return null;
  const [products, home] = await Promise.all([productRows(db, id), usedOnHome(db)]);
  return { products, onHome: home.has(l.handle), form: { title: l.title, image: l.image_url, active: l.active, products: products.map((p) => p.id) } };
}

export function validateLook(input) {
  const text = (v, max) => String(v ?? "").trim().slice(0, max);
  const value = {
    title: text(input?.title, 120), image: text(input?.image, 1000), active: Boolean(input?.active),
    products: [...new Set((Array.isArray(input?.products) ? input.products : []).filter((x) => Number.isSafeInteger(x) && x > 0))],
  };
  const errors = [];
  if (!value.title) errors.push("Вкажіть назву образу");
  if (!value.image) errors.push("Додайте фото образу");
  else if (!isPhoto(value.image)) errors.push("Неправильна адреса фото");
  if (value.products.length < 2) errors.push("Додайте щонайменше дві речі: образ купують разом");
  if (value.products.length > MAX_LOOK_ITEMS) errors.push(`В образі може бути до ${MAX_LOOK_ITEMS} речей`);
  return { value, errors };
}

export async function saveLook(id, value) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    let lookId = id;
    if (id === null) {
      const base = slugify(value.title) || "obraz";
      const taken = new Set((await tx.query("select handle from looks where handle like $1 || '%'", [base])).map((r) => r.handle));
      let handle = base;
      for (let n = 2; taken.has(handle); n++) handle = `${base}-${n}`;
      lookId = (await tx.query("insert into looks (handle, title, image_url, active) values ($1,$2,$3,$4) returning id::int",
        [handle, value.title, value.image, value.active]))[0].id;
    } else {
      const rows = await tx.query("update looks set title=$2, image_url=$3, active=$4 where id=$1 returning id", [id, value.title, value.image, value.active]);
      if (!rows.length) return { error: "Образ не знайдено" };
    }
    await tx.query("delete from look_items where look_id=$1 and product_id <> all($2::bigint[])", [lookId, value.products]);
    // Окреме фото речі в образі (image_url) лишаємо як було.
    await tx.query(`insert into look_items (look_id, product_id, position)
      select $1, p.id, x.i from unnest($2::bigint[]) with ordinality as x(id, i) join products p on p.id=x.id
      on conflict (look_id, product_id) do update set position=excluded.position`, [lookId, value.products]);
    return { id: lookId };
  });
}

export async function deleteLook(id) {
  const db = await getDb();
  const [l] = await db.query("select handle from looks where id=$1", [id]);
  if (!l) return {};
  if ((await usedOnHome(db)).has(l.handle)) return { error: "Цей образ стоїть на головній. Спершу оберіть там інший образ або приберіть блок." };
  await db.query("delete from looks where id=$1", [id]);
  return {};
}
