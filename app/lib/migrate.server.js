import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export async function migrate(db) {
  await db.exec(`create table if not exists schema_migrations (
    name text primary key, applied_at timestamptz not null default now());
    alter table schema_migrations enable row level security;`);
  const done = new Set((await db.query("select name from schema_migrations")).map((r) => r.name));
  const dir = join(process.cwd(), "db/migrations");
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    const sql = await readFile(join(dir, name), "utf8");
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.query("insert into schema_migrations (name) values ($1)", [name]);
    });
    console.log("Застосовано", name);
  }
}
