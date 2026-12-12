// npm run admin:create -- пошта@example.com: створює акаунт або скидає пароль наявного.
import { randomBytes } from "node:crypto";
import { hashPassword, validateAccount } from "../app/lib/admin-auth.server.js";
import { getDb } from "../app/lib/db.server.js";

const email = process.argv[2]?.trim().toLowerCase();
const password = randomBytes(12).toString("base64url");
const error = validateAccount(email, password);
if (error) {
  console.error(`${error}: npm run admin:create -- пошта@example.com`);
  process.exit(1);
}
const db = await getDb();
const [{ id }] = await db.query(`insert into admins (email, password_hash) values ($1,$2)
  on conflict (email) do update set password_hash=excluded.password_hash returning id`, [email, await hashPassword(password)]);
await db.query("delete from admin_sessions where admin_id=$1", [id]);
await db.close();
console.log(`Пошта: ${email}\nПароль: ${password}\nЗбережіть його зараз, удруге він не покажеться.`);
