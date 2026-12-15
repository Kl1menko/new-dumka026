// Переносить усе з локальної бази (PGlite, .data/pg) у справжню (DATABASE_URL, Supabase) і фото з .data/uploads у Supabase Storage.
// Перед запуском зупиніть npm run dev: PGlite відкривається лише одним процесом.
//   npm run db:push            — лише в порожню базу
//   npm run db:push -- --force — спершу очистити таблиці в Supabase
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { getDb } from "../app/lib/db.server.js";
import { migrate } from "../app/lib/migrate.server.js";
import { storageHeaders } from "../app/lib/uploads.server.js";

if (!process.env.DATABASE_URL) throw new Error("Задайте DATABASE_URL бази Supabase у .env");
const force = process.argv.includes("--force");
const SKIP = new Set(["schema_migrations", "admin_sessions", "admin_login_failures"]); // сесії й невдалі входи не переносимо

const local = await PGlite.create(process.env.PGLITE_DIR || ".data/pg");
const remote = await getDb();
await migrate(remote);

const tables = (await local.query(`select table_name as name from information_schema.tables
  where table_schema='public' and table_type='BASE TABLE'`)).rows.map((r) => r.name).filter((t) => !SKIP.has(t));
// Спершу ті, на які посилаються: products перед variants тощо.
const deps = (await local.query(`select c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent
  from pg_constraint c where c.contype='f' and c.connamespace='public'::regnamespace`)).rows;
const order = [];
const visit = (t, path = new Set()) => {
  if (order.includes(t) || path.has(t)) return;
  path.add(t);
  for (const d of deps) if (d.child === t && d.parent !== t && tables.includes(d.parent)) visit(d.parent, path);
  order.push(t);
};
tables.forEach((t) => visit(t));

const filled = [];
for (const t of order) if ((await remote.query(`select exists(select 1 from ${t}) as x`))[0].x) filled.push(t);
if (filled.length && !force) {
  console.error(`У Supabase вже є дані (${filled.join(", ")}). Щоб замінити їх локальними, запустіть з --force.`);
  process.exit(1);
}

await remote.transaction(async (tx) => {
  if (force) await tx.exec(`truncate ${order.join(", ")} restart identity cascade`);
  for (const t of order) {
    const cols = (await local.query(`select column_name as c from information_schema.columns
      where table_schema='public' and table_name=$1 and is_generated='NEVER' order by ordinal_position`, [t])).rows.map((r) => r.c);
    const list = cols.map((c) => `"${c}"`).join(", ");
    const { rows } = await local.query(`select ${list} from ${t}`);
    for (let i = 0; i < rows.length; i += 500) {
      await tx.query(`insert into ${t} (${list}) overriding system value
        select ${list} from jsonb_populate_recordset(null::${t}, $1::jsonb)`, [JSON.stringify(rows.slice(i, i + 500))]);
    }
    // Лічильники id мають іти після перенесених рядків.
    const ids = (await local.query(`select column_name as c from information_schema.columns
      where table_schema='public' and table_name=$1 and is_identity='YES'`, [t])).rows;
    for (const { c } of ids) {
      await tx.query(`select setval(pg_get_serial_sequence('${t}', '${c}'), greatest((select max("${c}") from ${t}), 1))`);
    }
    console.log(`${t}: ${rows.length}`);
  }
});

// Фото, завантажені в адмінці локально.
const SUPABASE = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.UPLOADS_BUCKET || "uploads";
const dir = process.env.UPLOADS_DIR || ".data/uploads";
const files = await readdir(dir).catch(() => []);
if (files.length && !(SUPABASE && KEY)) console.warn(`Фото (${files.length}) не перенесено: задайте SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY.`);
if (SUPABASE && KEY) {
  const headers = storageHeaders(KEY);
  // Публічний кошик: фото товарів бачать усі. Якщо вже є — Supabase відповість помилкою, це нормально.
  await fetch(`${SUPABASE}/storage/v1/bucket`, { method: "POST", headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }) });
  const types = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
  // Фото й готові розміри — тисячі файлів, тому по кілька одночасно.
  const queue = files.filter((name) => types[name.split(".").pop()]);
  const send = async () => {
    for (let name; (name = queue.shift());) {
      const res = await fetch(`${SUPABASE}/storage/v1/object/${BUCKET}/${name}`, {
        method: "POST", body: await readFile(join(dir, name)),
        headers: { ...headers, "Content-Type": types[name.split(".").pop()], "Cache-Control": "max-age=31536000", "x-upsert": "true" } });
      if (!res.ok) console.warn(name, res.status, await res.text());
    }
  };
  await Promise.all(Array.from({ length: 8 }, send));
  console.log(`Фото: ${files.length}`);
}
await local.close();
await remote.close();
