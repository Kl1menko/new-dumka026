import { data, Link, useFetcher, useSearchParams } from "react-router";
import { Image } from "../../components/ui.jsx";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { ORDER_STATUSES } from "../../lib/admin-labels.js";
import { deliveryText, fullName, phoneText } from "../../lib/checkout.js";
import { money, productPath } from "../../lib/format.js";
import { listOrders, setOrderStatus } from "../../lib/orders.server.js";

export async function loader({ request }) {
  await requireAdmin(request);
  const tab = new URL(request.url).searchParams.get("status") ?? "new";
  return { tab, ...(await listOrders(tab)) };
}

export async function action({ request }) {
  await requireAdmin(request);
  const form = await request.formData();
  const ok = await setOrderStatus(Number(form.get("id")), form.get("status"));
  return ok ? { ok } : data({ ok }, { status: 400 });
}

export const meta = () => [{ title: "Замовлення | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const ACTIONS = { new: "Нове", confirmed: "В роботі", shipped: "Відправлено", completed: "Виконано", cancelled: "Скасовано" };
const PAYMENT = { pending: "чекає оплати", failed: "не оплачено", paid: "оплачено", refunded: "кошти повернено" };
const when = (s) => new Date(s).toLocaleString("uk-UA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

function Order({ o }) {
  const fetcher = useFetcher();
  const status = fetcher.formData?.get("status") ?? o.status;
  const paid = o.payment_status === "paid" || o.payment_status === "refunded";
  return (
    <li className="adm-fitting adm-order" id={`order-${o.id}`}>
      <div className="adm-fitting-head">
        <strong>№{o.id} · {money(o.total)}</strong>
        <span className={o.payment_status === "paid" ? undefined : "adm-error"}>{PAYMENT[o.payment_status]}</span>
      </div>
      <p>{fullName(o.contact)} · <a href={`tel:+${o.contact.phone.replace(/^\+/, "")}`} className="adm-phone">{phoneText(o.contact.phone)}</a>
        {o.contact.email && <> · <a href={`mailto:${o.contact.email}`}>{o.contact.email}</a></>}</p>
      <p>{deliveryText(o.delivery)}</p>
      <ul className="adm-order-items">
        {o.items.map((i, n) => (
          <li key={n}>
            {i.image ? <Image src={i.image} sizes="72px" alt="" /> : <span className="adm-thumb-empty" />}
            <div>
              {i.handle ? <a href={productPath(i.handle)} target="_blank" rel="noreferrer">{i.title}</a> : i.title}
              <span>{[i.variant, `${i.quantity} шт.`].filter(Boolean).join(" · ")}</span>
              <span>{money(i.price * i.quantity)}</span>
            </div>
          </li>
        ))}
      </ul>
      {o.note && <p className="adm-note">{o.note}</p>}
      <p className="hint">Оформлено {when(o.created)}{o.paid && `, оплачено ${when(o.paid)}`}{o.lang === "en" && " · англійська версія сайту"}</p>
      {paid && (
        <fetcher.Form method="post" className="adm-status">
          <input type="hidden" name="id" value={o.id} />
          {Object.keys(ORDER_STATUSES).map((key) => (
            <button key={key} name="status" value={key} aria-pressed={status === key} disabled={fetcher.state !== "idle"}>{ACTIONS[key]}</button>
          ))}
        </fetcher.Form>
      )}
    </li>
  );
}

export default function Orders({ loaderData: d }) {
  const [params] = useSearchParams();
  const tabs = { ...ORDER_STATUSES, unpaid: "Неоплачені", all: "Усі" };
  const current = params.get("status") ?? "new";
  return (
    <>
      <div className="adm-head"><h1>Замовлення</h1></div>
      <nav className="adm-tabs" aria-label="Статус">
        {Object.entries(tabs).map(([key, name]) => (
          <Link key={key} to={key === "new" ? "?" : `?status=${key}`} aria-current={current === key ? "page" : undefined}>
            {name} <span>{d.counts[key] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {current === "unpaid" && <p className="hint">Покупець почав оплату, але не завершив. Резерв товару знімається сам через 35 хвилин.</p>}
      {d.rows.length ? (
        <ul className="adm-fittings">{d.rows.map((o) => <Order key={o.id} o={o} />)}</ul>
      ) : (
        <p className="adm-empty">{current === "new" ? "Нових замовлень немає. Про кожне оплачене замовлення прийде повідомлення в Telegram." : "Тут порожньо."}</p>
      )}
    </>
  );
}
