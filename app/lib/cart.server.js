import { createCookie } from "react-router";
import { parseCart } from "./cart.js";
import { getVariantsForCart } from "./catalog.server.js";

const cookie = createCookie("dumka_cart", {
  path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 30,
  secure: process.env.NODE_ENV === "production",
});

// Останнє неоплачене замовлення цього браузера: якщо покупниця повернеться й оформить знову,
// її ж старий резерв не має заважати новому замовленню.
const pending = createCookie("dumka_order", {
  path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60,
  secure: process.env.NODE_ENV === "production",
});
export const readPendingOrder = async (request) => {
  const value = await pending.parse(request.headers.get("Cookie"));
  return typeof value === "string" ? value : null;
};
export const writePendingOrder = (publicId) => pending.serialize(publicId);

export const readCart = async (request) => parseCart(await cookie.parse(request.headers.get("Cookie")));
export const writeCart = (cart) => cookie.serialize(cart);

export async function loadCart(request) {
  const cart = await readCart(request);
  const variants = new Map((await getVariantsForCart(cart.map((i) => i.v))).map((v) => [v.id, v]));
  const lines = cart.flatMap(({ v, q }) => {
    const variant = variants.get(v);
    return variant && variant.max > 0 ? [{ ...variant, quantity: Math.min(q, variant.max) }] : [];
  });
  return {
    lines,
    removed: cart.length - lines.length,
    // Що лишилося насправді: записуємо назад у cookie, якщо товар розпродали.
    items: lines.map((l) => ({ v: l.id, q: l.quantity })),
    changed: lines.length !== cart.length || lines.some((l) => l.quantity !== cart.find((i) => i.v === l.id).q),
    count: lines.reduce((n, l) => n + l.quantity, 0),
    total: lines.reduce((n, l) => n + l.quantity * l.price_uah, 0),
  };
}
