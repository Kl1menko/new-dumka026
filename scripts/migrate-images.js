// Переносить усі фото з Shopify (cdn.shopify.com і www.nadiyadumka.com/cdn/shop) у наше сховище й міняє адреси в базі.
// Заодно робить готові розміри для фото, завантажених в адмінці до появи розмірів.
//   npm run images:migrate               — усе
//   npm run images:migrate -- --limit 20 — лише перші 20 (перевірка)
// Сховище й базу бере з тих самих змінних, що й сайт: локально .data, з DATABASE_URL і SUPABASE_* — Supabase.
// Можна перезапускати: уже перенесене не качається вдруге, а невдалі спроби повторяться.
import { getDb } from "../app/lib/db.server.js";
import { migrate } from "../app/lib/migrate.server.js";
import { readUpload, saveUpload, uploadExists } from "../app/lib/uploads.server.js";

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const LIMIT = Number(arg("--limit")) || Infinity;
const PARALLEL = 6;

const db = await getDb();
await migrate(db);

const SHOPIFY = /^https:\/\/(cdn\.shopify\.com|www\.nadiyadumka\.com\/cdn\/shop)\//;
const OLD_UPLOAD = /^\/uploads\/([0-9a-f-]{36})\.(jpg|png|webp)$/;

// Усі місця, де лежать адреси фото. pages.sections — JSON, адреси в ньому шукаємо обходом.
const COLUMNS = [["product_images", "url"], ["variants", "image_url"], ["look_items", "image_url"], ["looks", "image_url"], ["collections", "image_url"]];
const found = new Set();
for (const [table, column] of COLUMNS) {
  for (const r of await db.query(`select distinct ${column} as u from ${table} where ${column} is not null`)) found.add(r.u);
}
const walk = (value, fn) => (typeof value === "string" ? fn(value)
  : Array.isArray(value) ? value.map((v) => walk(v, fn))
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, fn)])) : value);
const pages = await db.query("select id, sections from pages");
for (const p of pages) walk(p.sections, (s) => { found.add(s); return s; });

const done = new Map((await db.query("select source, url from image_imports")).map((r) => [r.source, r.url]));
// Те, що скрипт уже зробив сам, має всі розміри: перевіряти його вдруге нема чого.
const made = new Set(done.values());

// Наше фото без готових розмірів: перша версія адмінки зберігала лише оригінал.
async function needsSizes(url) {
  const m = url.match(OLD_UPLOAD);
  if (!m || made.has(url)) return false;
  return m[2] !== "jpg" || !(await uploadExists(`${m[1]}-480.webp`));
}

const todo = [];
const own = [...found].filter((url) => !done.has(url) && OLD_UPLOAD.test(url));
// Перевіряємо свої фото по кілька одночасно: у сховищі їх можуть бути сотні.
const stale = new Set();
for (let i = 0; i < own.length; i += 16) {
  const part = own.slice(i, i + 16);
  (await Promise.all(part.map(needsSizes))).forEach((need, j) => need && stale.add(part[j]));
}
for (const url of found) {
  if (done.has(url)) continue;
  if (SHOPIFY.test(url) || stale.has(url)) todo.push(url);
}
const batch = todo.slice(0, LIMIT);
console.log(`Фото в базі: ${found.size}. Уже перенесено раніше: ${done.size}. Зараз переносимо: ${batch.length}${todo.length > batch.length ? ` з ${todo.length}` : ""}.`);

async function download(url) {
  // Shopify сам зменшить до 2000 px: менше качати, а більше ми однаково не зберігаємо.
  const u = new URL(url);
  u.searchParams.set("width", "2000");
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(u, { signal: AbortSignal.timeout(60000) });
      if (res.status === 404) throw Object.assign(new Error("404, фото на Shopify вже немає"), { final: true });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      if (error.final || attempt === 3) throw error;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

const failed = [];
let next = 0, finished = 0;
async function worker() {
  while (next < batch.length) {
    const source = batch[next++];
    try {
      const old = source.match(OLD_UPLOAD);
      const bytes = old ? (await readUpload(`${old[1]}.${old[2]}`))?.bytes : await download(source);
      if (!bytes) throw new Error("файлу немає в сховищі");
      // Наше старе фото лишає свою назву, щоб не плодити копій.
      const url = await saveUpload(bytes, old?.[1]);
      if (!url) throw new Error("це не фото або файл пошкоджений");
      await db.query("insert into image_imports (source, url) values ($1, $2) on conflict (source) do update set url=excluded.url", [source, url]);
      done.set(source, url);
    } catch (error) {
      failed.push([source, error.message]);
    }
    if (++finished % 25 === 0 || finished === batch.length) console.log(`  ${finished}/${batch.length}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));

// Міняємо адреси одним махом: або всі, або жодної.
const map = (url) => done.get(url) ?? url;
const pairs = [...done].filter(([source, url]) => source !== url);
await db.transaction(async (tx) => {
  const sources = pairs.map(([s]) => s), urls = pairs.map(([, u]) => u);
  for (const [table, column] of COLUMNS) {
    await tx.query(`update ${table} t set ${column}=m.url from unnest($1::text[], $2::text[]) as m(source, url) where t.${column}=m.source`, [sources, urls]);
  }
  for (const p of pages) {
    const next = walk(p.sections, map);
    if (JSON.stringify(next) !== JSON.stringify(p.sections)) await tx.query("update pages set sections=$2::jsonb where id=$1", [p.id, JSON.stringify(next)]);
  }
});

const left = [];
for (const url of found) if (SHOPIFY.test(map(url))) left.push(url);
console.log(`Готово. Перенесено зараз: ${batch.length - failed.length}. Адрес Shopify в базі лишилось: ${left.length}.`);
for (const [source, message] of failed) console.warn(`  Не вдалося: ${source} — ${message}`);
await db.close();
process.exit(failed.length ? 1 : 0);
