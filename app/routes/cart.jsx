import { data } from "react-router";
import { CartLines } from "../components/cart.jsx";
import { RecentlyViewed } from "../components/recent.jsx";
import { ProductGrid } from "../components/ui.jsx";
import { addAll, addItem, setItem } from "../lib/cart.js";
import { loadCart, readCart, readPendingOrder, writeCart } from "../lib/cart.server.js";
import { releaseOwn } from "../lib/orders.server.js";
import { getCartSuggestions, getVariantsForCart } from "../lib/catalog.server.js";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { money } from "../lib/format.js";
import { hutkoConfig } from "../lib/hutko.server.js";
import { Link, T, useT } from "../components/i18n.jsx";

export async function loader({ request }) {
  // Повернулася з оплати в кошик: її незавершене замовлення більше не тримає речі, інакше вони б зникли з кошика.
  await releaseOwn(await readPendingOrder(request));
  const cart = await loadCart(request);
  const suggestions = await getCartSuggestions(cart.lines.map((l) => l.product_id));
  return data(localize({ ...cart, suggestions, payable: Boolean(hutkoConfig()) }, langOf(new URL(request.url).pathname)), cart.changed ? { headers: { "Set-Cookie": await writeCart(cart.items) } } : undefined);
}
export const meta = ({ location }) => [{ title: `${pageT(location)("Кошик")} | DUMKA` }, { name: "robots", content: "noindex" }];

export async function action({ request }) {
  const form = await request.formData();
  if (form.get("intent") === "add-look") {
    const ids = [...form].filter(([name]) => name.startsWith("variant")).map(([, id]) => Number(id));
    if (ids.length < 2 || ids.length > 10 || ids.some((v) => !Number.isSafeInteger(v) || v <= 0)) {
      return data({ message: "Оберіть розмір кожної речі" }, { status: 400 });
    }
    const found = await getVariantsForCart(ids);
    const next = addAll(await readCart(request), ids, new Map(found.map((v) => [v.id, v.max])));
    if (!next) return data({ message: "Одна з речей уже недоступна в цьому розмірі або вся в кошику" }, { status: 409 });
    return data({ message: "Образ додано до кошика", added: true }, { headers: { "Set-Cookie": await writeCart(next) } });
  }
  const id = Number(form.get("variant"));
  if (!Number.isSafeInteger(id) || id <= 0) return data({ message: "Оберіть варіант товару" }, { status: 400 });
  const cart = await readCart(request);
  const [variant] = await getVariantsForCart([id]);
  const max = variant?.max ?? 0;
  let next;
  let message = null;
  let added = false;
  if (form.get("intent") === "add") {
    next = addItem(cart, id, 1, max);
    const before = cart.find((i) => i.v === id)?.q ?? 0;
    const after = next.find((i) => i.v === id)?.q ?? 0;
    added = after > before;
    message = added ? "Додано до кошика" : max ? "У кошику вже весь доступний залишок" : "Товару немає в наявності";
  } else {
    const quantity = Math.trunc(Number(form.get("quantity"))) || 0;
    next = setItem(cart, id, quantity, max);
  }
  return data({ message, added }, { headers: { "Set-Cookie": await writeCart(next) } });
}

export default function Cart({ loaderData: cart }) {
  const t = useT();
  return (
    <>
      <section className="wrap page">
        <h1><T>Кошик</T></h1>
        {cart.removed > 0 && <p role="status" className="notice"><T>Деяких товарів уже немає в наявності, ми прибрали їх із кошика.</T></p>}
        {cart.lines.length ? (
          <div className="cart-page">
            <CartLines lines={cart.lines} />
            <aside className="summary" aria-label={t("Підсумок")}>
              <p><span>{t("Товари, {n} шт.", { n: cart.count })}</span><span>{money(cart.total)}</span></p>
              <p><span><T>Доставка</T></span><span><T>під час оформлення</T></span></p>
              <p className="total"><span><T>Разом</T></span><strong>{money(cart.total)}</strong></p>
              {cart.payable
                ? <Link to="/checkout" className="button button-solid buy"><T>Оформити замовлення</T></Link>
                : <button className="button button-solid buy" disabled><T>Оформлення скоро буде</T></button>}
              <ul><li><T>Нова Пошта, відправка за 1–2 робочі дні</T></li><li><T>Обмін протягом 14 днів</T></li><li><Link to="/fitting"><T>Примірка в шоурумі у Львові</T></Link></li></ul>
            </aside>
          </div>
        ) : (
          <div className="cart-empty"><p><T>Тут поки порожньо</T></p><Link to="/collections/all" className="button button-solid"><T>Перейти до каталогу</T></Link></div>
        )}
      </section>
      {cart.suggestions.length > 0 && (
        <section className="wrap page"><h2 className="section-title">{cart.lines.length ? t("Вам може сподобатися") : t("Наші бестселери")}</h2><ProductGrid products={cart.suggestions} /></section>
      )}
      <RecentlyViewed />
    </>
  );
}
