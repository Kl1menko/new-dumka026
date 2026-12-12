import { migrate } from "./migrate.server.js";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

// PGlite розрахований на один процес. Другий бачив би застарілі дані або пошкодив файли.
function lockDir(dir) {
  const file = `${dir}.lock`;
  let owner = 0;
  try {
    owner = Number(readFileSync(file, "utf8"));
  } catch { /* блокування ще немає */ }
  if (owner && owner !== process.pid) {
    let alive = true;
    try {
      process.kill(owner, 0);
    } catch (error) {
      alive = error.code === "EPERM";
    }
    if (alive) {
      throw new Error(`Локальна база вже відкрита іншою програмою (процес ${owner}). Зупиніть npm run dev (Ctrl+C) і повторіть.`);
    }
  }
  writeFileSync(file, String(process.pid));
  process.once("exit", () => {
    try {
      if (readFileSync(file, "utf8") === String(process.pid)) rmSync(file);
    } catch { /* уже прибрано */ }
  });
}

// Один інтерфейс query(sql, params) для Postgres/Supabase і локального PGlite.
async function connect() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    return {
      query: async (sql, params) => (await pool.query(sql, params)).rows,
      exec: (sql) => pool.query(sql),
      close: () => pool.end(),
      async transaction(fn) {
        const client = await pool.connect();
        try {
          await client.query("begin");
          const result = await fn({
            query: async (sql, params) => (await client.query(sql, params)).rows,
            exec: (sql) => client.query(sql),
          });
          await client.query("commit");
          return result;
        } catch (error) {
          await client.query("rollback");
          throw error;
        } finally {
          client.release();
        }
      },
    };
  }
  if (process.env.NODE_ENV === "production" && !process.env.PGLITE_DIR) {
    throw new Error("DATABASE_URL не задано");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || ".data/pg";
  if (!dir.startsWith("memory://")) {
    mkdirSync(dir, { recursive: true });
    lockDir(dir);
  }
  const lite = await PGlite.create(dir);
  const wrap = (c) => ({
    query: async (sql, params) => (await c.query(sql, params)).rows,
    exec: (sql) => c.exec(sql),
  });
  return {
    ...wrap(lite),
    close: () => lite.close(),
    transaction: (fn) => lite.transaction((tx) => fn(wrap(tx))),
  };
}

// globalThis переживає гарячі перезавантаження Vite: PGlite не можна відкрити двічі.
let ready;
export function getDb() {
  globalThis.__dumkaDb ??= connect();
  // Локально міграції застосовуються самі. Для справжньої бази лише npm run db:migrate.
  ready ??= globalThis.__dumkaDb.then(async (db) => {
    if (!process.env.DATABASE_URL) await migrate(db);
    return db;
  }).catch((error) => {
    // Не запам'ятовуємо невдачу: наступний запит спробує ще раз.
    ready = undefined;
    globalThis.__dumkaDb = undefined;
    throw error;
  });
  return ready;
}
