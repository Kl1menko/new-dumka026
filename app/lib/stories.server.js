import { getDb } from "./db.server.js";

// Список колекцій для сторінки «Колекції» й меню: лише те, що треба для картки.
export async function getStories() {
  const db = await getDb();
  const rows = await db.query(`select slug, title, sections->0 as intro from pages
    where kind='story' and published order by position, id`);
  return rows.map(({ slug, title, intro }) => ({
    slug, title, name: intro?.name ?? title, season: intro?.season ?? "", image: intro?.image ?? null, summary: intro?.summary ?? "",
  }));
}

export async function getStory(slug) {
  const db = await getDb();
  return (await db.query("select slug, title, sections from pages where slug=$1 and kind='story' and published", [slug]))[0] ?? null;
}
