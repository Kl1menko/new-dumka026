import { redirect } from "react-router";
import { writeCart } from "../lib/cart.server.js";
import { clearsCart, freshOrder } from "../lib/orders.server.js";

// Hutko повертає покупця POST-запитом зі свого домену. React Router не пускає чужі POST на сторінки
// (захист від підробки форм), тож приймаємо його тут, без сторінки, і ведемо на звичайну адресу замовлення.
// Кошик чистимо вже тут: тоді й лічильник у шапці на наступній сторінці одразу нульовий.
async function back({ request, params }) {
  const url = new URL(request.url);
  const order = await freshOrder(params.id, url.origin);
  const headers = clearsCart(order) ? { "Set-Cookie": await writeCart([]) } : undefined;
  return redirect(url.pathname.replace(/\/return$/, ""), { status: 303, headers });
}
export const action = back;
export const loader = back;
