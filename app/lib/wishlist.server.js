import { createCookie } from "react-router";
import { getDb } from "./db.server.js";
import { parseWish } from "./wishlist.js";

const cookie = createCookie("dumka_wish", {
  path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365,
  secure: process.env.NODE_ENV === "production",
});

export const readWish = async (request) => parseWish(await cookie.parse(request.headers.get("Cookie")));
export const writeWish = (ids) => cookie.serialize(ids);

// Лише ті, що досі в продажу: знятий з продажу товар зникає з обраного сам.
export async function loadWish(request) {
  const ids = await readWish(request);
  if (!ids.length) return ids;
  const db = await getDb();
  const active = new Set((await db.query("select id::int from products where id = any($1::bigint[]) and status='active'", [ids])).map((r) => r.id));
  return ids.filter((id) => active.has(id));
}
