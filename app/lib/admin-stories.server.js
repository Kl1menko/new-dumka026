import { getDb } from "./db.server.js";
import { slugify } from "./product-form.js";
import { normalizeStory, RESERVED_SLUGS, validateStory } from "./story-form.js";

export async function listStories() {
  const db = await getDb();
  return db.query(`select id::int, slug, title, published, sections->0->>'image' as image, sections->0->>'season' as season
    from pages where kind='story' order by position, id`);
}

// Стрілки ↑ ↓: міняємо місцями з сусідом і перенумеровуємо. Порядок той самий, що на сторінці «Колекції».
export async function moveStory(id, step) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const ids = (await tx.query("select id::int from pages where kind='story' order by position, id")).map((r) => r.id);
    const from = ids.indexOf(id), to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return false;
    ids.splice(to, 0, ...ids.splice(from, 1));
    for (const [i, x] of ids.entries()) await tx.query("update pages set position=$2 where id=$1", [x, i]);
    return true;
  });
}

const collectionsFor = (db) => db.query("select handle, title, kind from collections where kind <> 'hidden' order by kind desc, position, id");

export async function getStoryForm(id) {
  const db = await getDb();
  const collections = await collectionsFor(db);
  if (id === null) return { collections, slug: null, version: null, form: { title: "", published: false, ...normalizeStory([]) } };
  const [page] = await db.query("select slug, title, published, sections, updated_at::text as version from pages where id=$1 and kind='story'", [id]);
  if (!page) return null;
  return { collections, slug: page.slug, version: page.version, form: { title: page.title, published: page.published, ...normalizeStory(page.sections) } };
}

// Повертає { id } або { errors }. version — щоб не затерти зміни з іншої вкладки.
export async function saveStory(id, input, version) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const handles = (await tx.query("select handle from collections")).map((c) => c.handle);
    const { title, published, sections, errors } = validateStory(input, handles);
    if (errors.length) return { errors };
    if (id === null) {
      const base = slugify(title) || "kolekcziya";
      const taken = new Set((await tx.query("select slug from pages where slug like $1 || '%'", [base])).map((r) => r.slug));
      let slug = base;
      for (let n = 2; taken.has(slug) || RESERVED_SLUGS.has(slug); n++) slug = `${base}-${n}`;
      // Нова історія стає першою: зазвичай це найсвіжіша колекція.
      const [row] = await tx.query(`insert into pages (slug, title, sections, published, kind, position)
        values ($1, $2, $3::jsonb, $4, 'story', (select coalesce(min(position), 0) - 1 from pages where kind='story')) returning id::int`,
      [slug, title, JSON.stringify(sections), published]);
      return { id: row.id };
    }
    const rows = await tx.query(`update pages set title=$2, sections=$3::jsonb, published=$4, updated_at=now()
      where id=$1 and kind='story' and updated_at::text=$5 returning id::int`, [id, title, JSON.stringify(sections), published, version]);
    return rows.length ? { id } : { errors: ["Сторінку щойно змінили в іншій вкладці або видалили. Оновіть сторінку, щоб не затерти ті зміни."] };
  });
}

export async function deleteStory(id) {
  const db = await getDb();
  await db.query("delete from pages where id=$1 and kind='story'", [id]);
}
