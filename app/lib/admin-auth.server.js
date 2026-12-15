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

// П'ять невдалих спроб на пошту за 15 хвилин. Лічильник у базі: на Vercel процесів багато.
const DUMMY = `${"00".repeat(16)}:${"00".repeat(64)}`;

export async function login(email, password) {
  const key = cleanEmail(email);
  const db = await getDb();
  const [{ n }] = await db.query("select count(*)::int as n from admin_login_failures where email=$1 and at > now() - interval '15 minutes'", [key]);
  if (n >= 5) return { error: "Забагато спроб. Спробуйте за 15 хвилин." };
  const [admin] = await db.query("select id, password_hash from admins where email=$1", [key]);
  // Хеш рахуємо завжди, щоб за часом відповіді не було видно, чи існує пошта.
  const ok = await checkPassword(String(password ?? ""), admin?.password_hash ?? DUMMY);
  if (!admin || !ok) {
    await db.query("delete from admin_login_failures where at < now() - interval '1 day'");
    await db.query("insert into admin_login_failures (email) values ($1)", [key.slice(0, 200)]);
    return { error: "Неправильна пошта або пароль" };
  }
  await db.query("delete from admin_login_failures where email=$1", [key]);
  return { id: admin.id };
}

// Сторінка «Акаунт»: список адмінів, новий адмін, зміна пароля.
export async function listAdmins() {
  const db = await getDb();
  return db.query(`select a.id::int, a.email, a.created_at::text as created,
      (select max(expires_at) - interval '${DAYS} days' from admin_sessions s where s.admin_id=a.id)::text as last_login
    from admins a order by a.id`);
}

export async function addAdmin(email, password) {
  const error = validateAccount(email, password);
  if (error) return { error };
  const db = await getDb();
  const rows = await db.query("insert into admins (email, password_hash) values ($1,$2) on conflict (email) do nothing returning id",
    [cleanEmail(email), await hashPassword(password)]);
  return rows.length ? {} : { error: "Адмін із такою поштою вже є" };
}

// Нові пароль і сесія: інші пристрої виходять, поточний лишається.
export async function changePassword(adminId, current, next, request) {
  const db = await getDb();
  const [admin] = await db.query("select email, password_hash from admins where id=$1", [adminId]);
  if (!admin || !(await checkPassword(String(current ?? ""), admin.password_hash))) return { error: "Поточний пароль неправильний" };
  const error = validateAccount(admin.email, next);
  if (error) return { error };
  const token = await cookie.parse(request.headers.get("Cookie"));
  await db.transaction(async (tx) => {
    await tx.query("update admins set password_hash=$2 where id=$1", [adminId, await hashPassword(next)]);
    await tx.query("delete from admin_sessions where admin_id=$1 and token_hash <> $2", [adminId, hashToken(String(token ?? ""))]);
  });
  return {};
}

export async function removeAdmin(adminId, currentId) {
  if (adminId === currentId) return { error: "Себе видалити не можна. Попросіть іншого адміна." };
  const db = await getDb();
  await db.query("delete from admins where id=$1", [adminId]);
  return {};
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
