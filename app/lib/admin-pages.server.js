import { getDb } from "./db.server.js";
import { normalizeSection, validateHome } from "./home.js";

const MAX_PICKS = 60;

// Товари добірок (бестселери тощо) у тому порядку, як на сайті.
async function pickedProducts(db, handles) {
  if (!handles.length) return {};
  const rows = await db.query(`select c.handle, p.id::int, p.title, p.status,
      (select url from product_images i where i.product_id=p.id order by position, id limit 1) as image
    from collections c join collection_products cp on cp.collection_id=c.id join products p on p.id=cp.product_id
    where c.handle = any($1::text[]) order by cp.position, p.id`, [handles]);
  const out = Object.fromEntries(handles.map((h) => [h, []]));
  for (const { handle, ...p } of rows) out[handle].push(p);
  return out;
}

export async function getHomeForm() {
  const db = await getDb();
  const [[page], collections, looks] = await Promise.all([
    db.query("select sections, updated_at::text as version from pages where slug='home'"),
    db.query("select id::int, handle, title, kind from collections order by position, id"),
    db.query("select handle, title from looks where active order by id"),
  ]);
  const sections = (page?.sections ?? []).map(normalizeSection);
  // Для добірок підвантажуємо всі «Добірки для головної» й ті, що вже стоять на сторінці: їх можна обрати в блоці.
  const handles = [...new Set([...collections.filter((c) => c.kind === "hidden").map((c) => c.handle),
    ...sections.filter((s) => s.type === "bestsellers").map((s) => s.collection)])].filter((h) => collections.some((c) => c.handle === h));
  return { sections, version: page?.version ?? null, collections, looks, picks: await pickedProducts(db, handles) };
}

// picks — { handle: [id товарів] } для добірок, які змінили на цій сторінці.
const validPicks = (input) => Object.fromEntries(Object.entries(input && typeof input === "object" ? input : {}).slice(0, 10)
  .map(([h, ids]) => [String(h), [...new Set((Array.isArray(ids) ? ids : []).filter((x) => Number.isSafeInteger(x) && x > 0))].slice(0, MAX_PICKS)]));

// version — коли сторінку востаннє зберігали. Якщо її змінили в іншій вкладці, нічого не перезаписуємо.
export async function saveHome(input, version, picksInput) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [page] = await tx.query("select sections, updated_at::text as version from pages where slug='home' for update");
    if ((page?.version ?? null) !== version) return { errors: ["Головну щойно змінили в іншій вкладці. Оновіть сторінку, щоб побачити зміни."] };
    const handles = (await tx.query("select handle from collections")).map((c) => c.handle);
    const looks = (await tx.query("select handle from looks")).map((l) => l.handle);
    const { value, errors } = validateHome(input, page?.sections ?? [], handles, looks);
    if (errors.length) return { errors };
    const picks = validPicks(picksInput);
    for (const [handle, ids] of Object.entries(picks)) {
      const [c] = await tx.query("select id from collections where handle=$1", [handle]);
      if (!c) continue;
      await tx.query("delete from collection_products where collection_id=$1 and product_id <> all($2::bigint[])", [c.id, ids]);
      await tx.query(`insert into collection_products (collection_id, product_id, position)
        select $1, p.id, x.i from unnest($2::bigint[]) with ordinality as x(id, i) join products p on p.id=x.id
        on conflict (collection_id, product_id) do update set position=excluded.position`, [c.id, ids]);
    }
    // updated_at міняємо завжди: інакше після зміни лише товарів інша вкладка не дізналася б про неї.
    const [row] = await tx.query(`insert into pages (slug, title, sections) values ('home', 'Головна', $1::jsonb)
      on conflict (slug) do update set sections=excluded.sections, updated_at=now()
      returning updated_at::text as version`, [JSON.stringify(value)]);
    return { version: row.version };
  });
}
