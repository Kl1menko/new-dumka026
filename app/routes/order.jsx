import { useEffect, useState } from "react";
import { data, Form, redirect, useNavigation, useRevalidator } from "react-router";
import { Image } from "../components/ui.jsx";
import { Link, T, useT } from "../components/i18n.jsx";
import { readCart, writeCart } from "../lib/cart.server.js";
import { DELIVERY, DELIVERY_COST, SHOWROOM, phoneText } from "../lib/checkout.js";
import { money, productPath } from "../lib/format.js";
import { langOf, localize, localPath, pageT } from "../lib/i18n.js";
import { createCheckout } from "../lib/hutko.server.js";
import { clearsCart, freshOrder, isOpen, retryPayment } from "../lib/orders.server.js";

// Сюди Hutko повертає покупця після оплати. Адреса з випадковим uuid: чуже замовлення не вгадати.
export async function loader({ request, params }) {
  const url = new URL(request.url);
  const order = await freshOrder(params.id, url.origin);
  if (!order) throw data(null, { status: 404 });
  const headers = clearsCart(order) && (await readCart(request)).length ? { "Set-Cookie": await writeCart([]) } : undefined;
  const canRetry = order.payment_status === "failed" && isOpen(order) && new Date(order.reserved_until) > Date.now();
  const lang = langOf(url.pathname);
  // Час рахуємо на сервері за Києвом: інакше сервер (UTC) і браузер показали б різне.
  const paid = order.paid_at && new Date(order.paid_at).toLocaleString(lang === "en" ? "en-GB" : "uk-UA",
    { timeZone: "Europe/Kyiv", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const { payment_ref, paid_at, reserved_until, ...open } = order;
  return data({ ...open, paid, canRetry, items: localize(order.items, lang) }, { headers });
}

// «Спробувати ще раз»: нова сторінка оплати для того самого замовлення, поки товар за покупцем.
export async function action({ request, params }) {
  const url = new URL(request.url);
  const lang = langOf(url.pathname);
  const order = await retryPayment(params.id);
  if (!order) return redirect(localPath("/checkout", lang));
  try {
    return redirect(await createCheckout({
      orderId: order.paymentRef,
      amount: order.total,
      description: `DUMKA, замовлення №${order.id}`,
      responseUrl: `${url.origin}${url.pathname}/return`,
      callbackUrl: `${url.origin}/api/hutko`,
      lang: order.lang,
      email: order.contact.email,
    }));
  } catch (error) {
    console.error(error);
    return data({ message: "Не вдалося відкрити сторінку оплати. Спробуйте ще раз за хвилину." }, { status: 502 });
  }
}

export const meta = ({ location, data: order }) => [
  { title: `${pageT(location)("Замовлення №{n}", { n: order?.id ?? "" })} | DUMKA` },
  { name: "robots", content: "noindex" },
];

const where = (d, t) => {
  if (d.method === "branch" || d.method === "postomat") return `${d.city}, ${d.warehouse}`;
  if (d.method === "courier") return `${d.city}, ${d.street}, ${d.house}${d.flat ? `, ${t("кв.")} ${d.flat}` : ""}`;
  if (d.method === "abroad") return `${d.country}, ${d.city}, ${d.address}, ${d.postcode}`;
  return t(SHOWROOM);
};

// Що буде після оплати: залежить від способу доставки.
const NEXT = {
  post: [["Готуємо до відправки", "1–2 робочі дні"], ["Надішлемо номер накладної", "Нова пошта повідомить, коли посилка прибуде"]],
  pickup: [["Готуємо до видачі", "Менеджер зателефонує й домовиться про зручний час"], ["Чекаємо вас у шоурумі", SHOWROOM]],
  abroad: [["Розрахуємо доставку", "Менеджер напише вам на email і узгодить перевізника"], ["Відправимо посилку", "і надішлемо номер для відстеження"]],
};

// Тонка позначка стану: галочка, годинник або знак оклику.
function Mark({ kind }) {
  return (
    <svg className={`order-mark order-mark-${kind}`} viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <circle cx="24" cy="24" r="23" />
      {kind === "done" && <path d="M15 24.5l6 6 12-13" />}
      {kind === "wait" && <path d="M24 13v11l7 5" />}
      {kind === "stop" && <path d="M24 13v14M24 33v1.5" />}
    </svg>
  );
}

export default function Order({ loaderData: o, actionData }) {
  const t = useT();
  const busy = useNavigation().state !== "idle";
  const revalidator = useRevalidator();
  const [waited, setWaited] = useState(0);
  const pending = o.payment_status === "pending";

  // Поки банк підтверджує платіж, перевіряємо кожні 3 секунди, але не довше хвилини.
  useEffect(() => {
    if (!pending || waited >= 20) return;
    const timer = setTimeout(() => { setWaited((n) => n + 1); revalidator.revalidate(); }, 3000);
    return () => clearTimeout(timer);
  }, [pending, waited]); // eslint-disable-line react-hooks/exhaustive-deps

  const [mark, title, lead] = {
    paid: ["done", t("Дякуємо за покупку"), t("Оплату отримано, ми вже готуємо ваше замовлення.")],
    pending: ["wait", t("Перевіряємо оплату"), waited >= 20 ? t("Банк відповідає довше, ніж зазвичай. Якщо гроші списано, ми побачимо оплату автоматично й зв'яжемося з вами.") : t("Це займає кілька секунд, не закривайте сторінку.")],
    failed: ["stop", o.canRetry ? t("Оплату не завершено") : t("Оплата не пройшла"), o.canRetry ? t("Гроші не списано. Ми тримаємо речі за вами ще кілька хвилин: спробуйте ще раз, іншою карткою, Apple Pay чи Google Pay.") : t("Гроші не списано. Товари лишилися у вашому кошику, можна спробувати ще раз.")],
    refunded: ["done", t("Кошти повернено"), t("Якщо маєте запитання, напишіть нам.")],
  }[o.payment_status];
  const method = o.delivery.method;
  const next = NEXT[method === "pickup" ? "pickup" : method === "abroad" ? "abroad" : "post"];
  const count = o.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <section className="wrap page order">
      <header className="order-head" role="status">
        <Mark kind={mark} />
        <p className="order-number">{t("Замовлення №{n}", { n: o.id })}</p>
        <h1>{title}</h1>
        <p className="order-lead">{lead}</p>
      </header>
      {actionData?.message && <p className="error" role="alert">{t(actionData.message)}</p>}

      {o.payment_status === "failed" ? (
        <div className="order-actions">
          {o.canRetry ? (
            <Form method="post"><button className="button button-solid" disabled={busy}>{busy ? t("Переходимо до оплати…") : t("Спробувати ще раз")}</button></Form>
          ) : (
            <Link to="/checkout" className="button button-solid"><T>Спробувати ще раз</T></Link>
          )}
          <Link to="/cart" className="text-link"><T>Повернутися до кошика</T></Link>
        </div>
      ) : (
        <div className="order-body">
          <div className="order-main">
            {o.payment_status === "paid" && (
              <section aria-labelledby="order-next">
                <h2 id="order-next"><T>Що далі</T></h2>
                <ol className="order-steps">
                  <li className="done"><span><T>Оплату отримано</T></span><small>{o.paid}</small></li>
                  {next.map(([step, note]) => <li key={step}><span>{t(step)}</span><small>{t(note)}</small></li>)}
                </ol>
              </section>
            )}
            <dl className="order-facts">
              <div>
                <dt><T>Отримувач</T></dt>
                <dd>{o.contact.firstName} {o.contact.lastName}<br />{phoneText(o.contact.phone)}{o.contact.email && <><br />{o.contact.email}</>}</dd>
              </div>
              <div>
                <dt><T>Доставка</T></dt>
                <dd>{t(DELIVERY[method])}<br />{where(o.delivery, t)}</dd>
              </div>
            </dl>
            {o.payment_status === "paid" && (
              <div className="order-actions">
                <Link to="/collections/all" className="button button-solid"><T>Продовжити покупки</T></Link>
                {method !== "pickup" && <Link to="/fitting" className="text-link"><T>Записатися на примірку</T></Link>}
              </div>
            )}
          </div>

          <aside className="summary order-summary" aria-label={t("Ваше замовлення")}>
            <h2><T>Ваше замовлення</T></h2>
            <ul className="checkout-lines">
              {o.items.map((i, n) => (
                <li key={n}>
                  {i.handle ? <Link to={productPath(i.handle)} tabIndex={-1} aria-hidden="true"><Image src={i.image} sizes="64px" /></Link> : <span />}
                  <div>
                    {i.handle ? <Link to={productPath(i.handle)}>{i.title}</Link> : <span>{i.title}</span>}
                    <span>{i.variant_title.split(" / ").map((v) => t(v)).join(" / ")}{i.quantity > 1 && ` · ${i.quantity} ${t("шт.")}`}</span>
                  </div>
                  <span>{money(i.price * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <p><span>{t("Товари, {n} шт.", { n: count })}</span><span>{money(o.total)}</span></p>
            <p><span><T>Доставка</T></span><span>{t(DELIVERY_COST[method])}</span></p>
            <p className="total"><span>{o.payment_status === "paid" ? t("Оплачено") : t("Разом")}</span><strong>{money(o.total)}</strong></p>
          </aside>
        </div>
      )}
    </section>
  );
}
