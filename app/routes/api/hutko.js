import { verify } from "../../lib/hutko.server.js";
import { applyPayment } from "../../lib/orders.server.js";

// Hutko повідомляє сюди про кожну зміну платежу. Поки не відповімо 200, повторює: через 2 с, хвилину, 5 хв… і до доби.
export async function action({ request }) {
  const type = request.headers.get("Content-Type") ?? "";
  let body;
  try {
    body = type.includes("json") ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const payment = body?.response ?? body?.request ?? body;
  // Без правильного підпису це не Hutko: нічого не змінюємо.
  if (!verify(payment)) return new Response("bad signature", { status: 400 });
  await applyPayment(payment, new URL(request.url).origin);
  return new Response("ok");
}

export const loader = () => new Response("method not allowed", { status: 405 });
