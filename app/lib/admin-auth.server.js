import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { createCookie, redirect } from "react-router";
import { getDb } from "./db.server.js";

const DAYS = 30;
const derive = promisify(scrypt);
const cookie = createCookie("dumka_admin", {
  path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * DAYS,
  secure: process.env.NODE_ENV === "production" && Boolean(process.env.DATABASE_URL),
});
const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const cleanEmail = (email) => String(email ?? "").trim().toLowerCase();

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt, 64)).toString("hex")}`;
}

async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":").map((s) => Buffer.from(s, "hex"));
  return timingSafeEqual(await derive(password, salt, 64), hash);
}

export function validateAccount(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail(email))) return "Вкажіть пошту повністю";
  if (String(password ?? "").length < 8) return "Пароль має бути щонайменше 8 символів";
  return null;
}

// Перший вхід на локальній базі сам створює акаунт. На справжній базі лише npm run admin:create.
export async function canSetUp() {
  if (process.env.DATABASE_URL) return false;
  const db = await getDb();
  return !(await db.query("select 1 from admins limit 1")).length;
}

export async function createFirstAdmin(email, password) {
  const db = await getDb();
  const hash = await hashPassword(password);
  const rows = await db.query(`insert into admins (email, password_hash)
    select $1, $2 where not exists(select 1 from admins) returning id`, [cleanEmail(email), hash]);
  return rows[0]?.id ?? null;
}

// Пам'ять одного процесу: п'ять невдалих спроб на пошту за 15 хвилин.
const failures = new Map();
const WINDOW = 15 * 60 * 1000;
const DUMMY = `${"00".repeat(16)}:${"00".repeat(64)}`;

export async function login(email, password) {
  const key = cleanEmail(email);
  const recent = (failures.get(key) ?? []).filter((t) => t > Date.now() - WINDOW);
  if (recent.length >= 5) return { error: "Забагато спроб. Спробуйте за 15 хвилин." };
  const db = await getDb();
  const [admin] = await db.query("select id, password_hash from admins where email=$1", [key]);
  // Хеш рахуємо завжди, щоб за часом відповіді не було видно, чи існує пошта.
  const ok = await checkPassword(String(password ?? ""), admin?.password_hash ?? DUMMY);
  if (!admin || !ok) {
    if (failures.size > 1000) failures.clear();
    failures.set(key, [...recent, Date.now()]);
    return { error: "Неправильна пошта або пароль" };
  }
  failures.delete(key);
  return { id: admin.id };
}

export async function startSession(adminId) {
  const db = await getDb();
  const token = randomBytes(32).toString("hex");
  await db.query("delete from admin_sessions where expires_at < now()");
  await db.query(`insert into admin_sessions (token_hash, admin_id, expires_at) values ($1,$2, now() + interval '${DAYS} days')`, [hashToken(token), adminId]);
  return cookie.serialize(token);
}

export async function endSession(request) {
  const token = await cookie.parse(request.headers.get("Cookie"));
  if (typeof token === "string") await (await getDb()).query("delete from admin_sessions where token_hash=$1", [hashToken(token)]);
  return cookie.serialize("", { maxAge: 0 });
}

export async function getAdmin(request) {
  const token = await cookie.parse(request.headers.get("Cookie"));
  if (typeof token !== "string" || !token) return null;
  const db = await getDb();
  return (await db.query(`select a.id, a.email from admin_sessions s join admins a on a.id=s.admin_id
    where s.token_hash=$1 and s.expires_at > now()`, [hashToken(token)]))[0] ?? null;
}

// Викликати в кожному loader і action адмінки: батьківський маршрут дочірні не захищає.
export async function requireAdmin(request) {
  const admin = await getAdmin(request);
  if (admin) return admin;
  const { pathname, search } = new URL(request.url);
  throw redirect(`/admin/login?to=${encodeURIComponent(pathname.replace(/\.data$/, "") + (request.method === "GET" ? search : ""))}`);
}
