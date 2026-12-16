import { ORDER_STATUSES } from "./admin-labels.js";
import { deliveryText, fullName, phoneText } from "./checkout.js";
import { randomBytes } from "node:crypto";
import { getDb } from "./db.server.js";
import { paymentStatus } from "./hutko.server.js";
import { money } from "./format.js";
import { escapeHtml, notify } from "./telegram.server.js";

export class SoldOut extends Error {}

const RESERVE_MINUTES = 35; // трохи довше, ніж живе сторінка оплати Hutko (30 хв)

// Замовлення з резервом: залишок списується одразу, щоб останню річ не оплатили двоє.
export async function createOrder({ lines, contact, delivery, note, lang }) {
  const db = await getDb();
  const total = lines.reduce((n, l) => n + l.price_uah * l.quantity, 0);
  return db.transaction(async (tx) => {
    const [order] = await tx.query(`insert into orders (subtotal, total, contact, delivery, note, lang, reserved_until)
      values ($1, $1, $2, $3, $4, $5, now() + make_interval(mins => $6::int)) returning id::int, public_id::text`,
      [total, JSON.stringify(contact), JSON.stringify(delivery), note, lang, RESERVE_MINUTES]);
    for (const line of lines) {
      const [taken] = await tx.query(`update variants set stock = case when allow_backorder then stock else stock - $2 end
        where id=$1 and (allow_backorder or stock >= $2) returning allow_backorder`, [line.id, line.quantity]);
      if (!taken) throw new SoldOut(line.title);
      await tx.query(`insert into order_items (order_id, variant_id, title, variant_title, price, quantity, reserved)
        values ($1,$2,$3,$4,$5,$6,$7)`,
        [order.id, line.id, line.title, line.option_values.join(" / "), line.price_uah, line.quantity, !taken.allow_backorder]);
    }
    // Hutko не приймає той самий order_id двічі, а тестовий магазин спільний для всіх: додаємо випадковий хвіст.
    const paymentRef = `dumka-${order.id}-${order.public_id.slice(0, 8)}`;
    await tx.query("update orders set payment_ref=$2 where id=$1", [order.id, paymentRef]);
    return { ...order, total, paymentRef };
  });
}

// Неоплачене замовлення: pending — покупець на сторінці оплати, failed — банк відмовив, але товар ще тримаємо
// (на сторінці Hutko можна одразу спробувати іншу картку). status='cancelled' — резерв знято, товар знову в продажу.
const OPEN = "payment_status in ('pending','failed') and status <> 'cancelled'";

// Повертає залишок назад. Лише для неоплачених: оплачене замовлення скасовує менеджер.
export async function releaseOrder(id) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx.query(`update orders set payment_status='failed', status='cancelled', reserved_until=null
      where id=$1 and ${OPEN} returning id`, [id]);
    if (!order) return false;
    await tx.query(`update variants v set stock = v.stock + oi.quantity from order_items oi
      where oi.order_id=$1 and oi.reserved and v.id=oi.variant_id`, [id]);
    await tx.query("update order_items set reserved=false where order_id=$1", [id]);
    return true;
  });
}

// Покупниця оформлює заново, не завершивши попередню оплату: звільняємо її ж старий резерв.
export async function releaseOwn(publicId) {
  if (!/^[0-9a-f-]{36}$/i.test(publicId ?? "")) return false;
  const db = await getDb();
  const [order] = await db.query(`select id::int from orders where public_id=$1 and ${OPEN}`, [publicId]);
  return order ? releaseOrder(order.id) : false;
}

// Хтось відкрив оплату й пішов: через 35 хвилин річ знову доступна іншим. Крон не потрібен,
// прибираємо принагідно: під час оформлення й в адмінці.
export async function releaseExpired() {
  const db = await getDb();
  const rows = await db.query(`select id::int from orders where ${OPEN} and reserved_until < now() order by id limit 50`);
  for (const { id } of rows) await releaseOrder(id);
  return rows.length;
}

export async function getOrder(publicId) {
  if (!/^[0-9a-f-]{36}$/i.test(publicId ?? "")) return null;
  const db = await getDb();
  const [order] = await db.query(`select id::int, public_id::text, status, payment_status, payment_ref, total, contact, delivery, note, lang,
      created_at::text as created, paid_at, reserved_until from orders where public_id=$1`, [publicId]);
  if (!order) return null;
  order.items = await db.query(`select oi.title, oi.variant_title, oi.price, oi.quantity, p.handle, p.title_en,
      coalesce(v.image_url,(select url from product_images i where i.product_id=p.id order by position, id limit 1)) as image
    from order_items oi left join variants v on v.id=oi.variant_id left join products p on p.id=v.product_id
    where oi.order_id=$1 order by oi.id`, [order.id]);
  return order;
}

// Замовлення для покупця. Повідомлення від Hutko могло ще не дійти (а локально не дійде ніколи): тоді питаємо стан самі.
export async function freshOrder(publicId, origin) {
  const order = await getOrder(publicId);
  if (!isOpen(order) || !order.payment_ref) return order;
  try {
    const payment = await paymentStatus(order.payment_ref);
    if (payment && (await applyPayment(payment, origin)) !== null) return getOrder(publicId);
  } catch (error) {
    console.error(error);
  }
  return order;
}

export const isOpen = (order) => Boolean(order) && ["pending", "failed"].includes(order.payment_status) && order.status !== "cancelled";

// Ще одна спроба оплатити те саме замовлення, поки товар за покупцем. Повертає дані для нової сторінки оплати.
export async function retryPayment(publicId) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx.query(`select id::int, total, lang, contact, public_id::text from orders
      where public_id=$1 and ${OPEN} and reserved_until > now() for update`, [publicId]);
    if (!order) return null;
    const paymentRef = `dumka-${order.id}-${randomBytes(4).toString("hex")}`;
    await tx.query(`update orders set payment_ref=$2, payment_status='pending', reserved_until=now() + make_interval(mins => $3::int) where id=$1`,
      [order.id, paymentRef, RESERVE_MINUTES]);
    return { ...order, paymentRef };
  });
}

// Кошик чистимо лише одразу після оплати: якщо покупниця відкриє замовлення згодом, новий кошик не зникне.
export const clearsCart = (order) => order?.payment_status === "paid" && Date.now() - new Date(order.paid_at) < 30 * 60_000;

// Результат від Hutko: з повідомлення на /api/hutko або з перевірки статусу. Повторні виклики нічого не дублюють.
export async function applyPayment(payment, origin) {
  const id = Number(String(payment.order_id ?? "").match(/^dumka-(\d+)-/)?.[1]);
  if (!id) return null;
  const db = await getDb();
  // Будь-яка спроба цього замовлення: покупець міг повернутися зі старої сторінки оплати й таки заплатити там.
  const [order] = await db.query("select id::int, total, payment_status, payment_ref, public_id::text from orders where id=$1", [id]);
  if (!order) return null;
  const status = payment.order_status;

  if (status === "approved") {
    if (Number(payment.amount) !== order.total || (payment.currency && payment.currency !== "UAH")) {
      await notify(`⚠️ Замовлення №${id}: Hutko підтвердив оплату ${escapeHtml(payment.amount)} ${escapeHtml(payment.currency)}, а мало бути ${money(order.total)}. Перевірте в кабінеті Hutko.`);
      return order.payment_status;
    }
    const result = await db.transaction(async (tx) => {
      const [current] = await tx.query("select payment_status, payment_ref, status from orders where id=$1 for update", [id]);
      if (current.payment_status === "paid" || current.payment_status === "refunded") {
        return current.payment_ref === payment.order_id ? null : { twice: true };
      }
      // Резерв уже зняли (покупець платив довше, ніж ми чекали): списуємо залишок ще раз.
      const again = current.status === "cancelled";
      if (again) {
        await tx.query(`update variants v set stock = v.stock - oi.quantity from order_items oi
          where oi.order_id=$1 and v.id=oi.variant_id and not v.allow_backorder`, [id]);
        await tx.query(`update order_items oi set reserved=true from variants v where oi.order_id=$1 and v.id=oi.variant_id and not v.allow_backorder`, [id]);
      }
      await tx.query(`update orders set payment_status='paid', status='new', paid_at=now(), reserved_until=null, payment_ref=$2 where id=$1`, [id, payment.order_id]);
      return { again };
    });
    if (result?.twice) {
      await notify(`⚠️ Замовлення №${id} оплачено двічі (${escapeHtml(payment.order_id)}). Поверніть зайву оплату в кабінеті Hutko.`);
    } else if (result) {
      await notifyPaid(order.public_id, origin, result.again, payment);
    }
    return "paid";
  }
  // Відмова банку: товар поки тримаємо, покупець може спробувати іншу картку. Резерв зніметься сам за 35 хвилин.
  // Hutko після відмови лишає замовлення в processing з кодом помилки (на його сторінці можна спробувати ще),
  // а created означає, що покупець пішов зі сторінки оплати, нічого не ввівши.
  const unfinished = status === "declined" || status === "created" || (status === "processing" && Number(payment.response_code) > 0);
  if (unfinished && payment.order_id === order.payment_ref) {
    await db.query("update orders set payment_status='failed' where id=$1 and payment_status='pending'", [id]);
    return order.payment_status === "pending" ? "failed" : order.payment_status;
  }
  if (status === "expired" && payment.order_id === order.payment_ref) {
    await releaseOrder(id);
    return order.payment_status === "paid" ? "paid" : "failed";
  }
  if (status === "reversed" && order.payment_status === "paid") {
    await db.query("update orders set payment_status='refunded' where id=$1", [id]);
    await notify(`↩️ Замовлення №${id}: кошти повернуто покупцю.`);
    return "refunded";
  }
  return order.payment_status;
}

// «VISA 444455…6666, TBC BANK (GE)»: менеджер одразу бачить іноземну картку.
export function cardText(payment) {
  let info = {};
  try {
    info = typeof payment.additional_info === "string" ? JSON.parse(payment.additional_info) : payment.additional_info ?? {};
  } catch { /* без подробиць */ }
  const card = [payment.card_type, payment.masked_card && String(payment.masked_card).replace(/X+/, "…")].filter(Boolean).join(" ");
  const bank = [info.bank_name, info.bank_country && `(${info.bank_country})`].filter(Boolean).join(" ");
  const method = payment.payment_system && payment.payment_system !== "card" ? payment.payment_system : "";
  return [card, bank, method].filter(Boolean).join(", ");
}

async function notifyPaid(publicId, origin, again, payment = {}) {
  const o = await getOrder(publicId);
  const items = o.items.map((i) => `• ${escapeHtml(i.title)}${i.variant_title ? ` (${escapeHtml(i.variant_title)})` : ""} × ${i.quantity} — ${money(i.price * i.quantity)}`);
  const lines = [
    `🛍 <b>Замовлення №${o.id}</b> оплачено, ${money(o.total)}`,
    "",
    ...items,
    "",
    `👤 ${escapeHtml(fullName(o.contact))}, ${escapeHtml(phoneText(o.contact.phone))}${o.contact.email ? `, ${escapeHtml(o.contact.email)}` : ""}`,
    `📦 ${escapeHtml(deliveryText(o.delivery))}`,
    ...(cardText(payment) ? [`💳 ${escapeHtml(cardText(payment))}`] : []),
    ...(o.note ? [`💬 ${escapeHtml(o.note)}`] : []),
    ...(o.lang === "en" ? ["🌍 Оформлено англійською версією сайту"] : []),
    ...(again ? ["⚠️ Оплата прийшла після того, як резерв зняли. Перевірте, чи річ ще є в наявності."] : []),
    "",
    `<a href="${escapeHtml(origin)}/admin/orders?status=all#order-${o.id}">Відкрити в адмінці</a>`,
  ];
  await notify(lines.join("\n"));
}

// ——— Адмінка ———

const TABS = {
  new: "payment_status='paid' and status='new'",
  confirmed: "payment_status='paid' and status='confirmed'",
  shipped: "payment_status='paid' and status='shipped'",
  completed: "payment_status='paid' and status='completed'",
  cancelled: "payment_status in ('paid','refunded') and status='cancelled'",
  unpaid: "payment_status in ('pending','failed')",
  all: "true",
};

export async function listOrders(tab) {
  await releaseExpired();
  const db = await getDb();
  const where = TABS[tab] ?? TABS.new;
  const [rows, counts] = await Promise.all([
    db.query(`select o.id::int, o.status, o.payment_status, o.total, o.contact, o.delivery, o.note, o.lang,
        o.created_at::text as created, o.paid_at::text as paid,
        coalesce((select json_agg(json_build_object('title', oi.title, 'variant', oi.variant_title, 'quantity', oi.quantity, 'price', oi.price, 'handle', p.handle,
          'image', coalesce(v.image_url, (select url from product_images i where i.product_id=p.id order by position, id limit 1))) order by oi.id)
          from order_items oi left join variants v on v.id=oi.variant_id left join products p on p.id=v.product_id where oi.order_id=o.id), '[]') as items
      from orders o where ${where} order by o.id desc limit 200`),
    db.query(`select ${Object.entries(TABS).map(([k, w]) => `count(*) filter (where ${w})::int as ${k}`).join(", ")} from orders`),
  ]);
  return { rows: rows.map((r) => ({ ...r, items: typeof r.items === "string" ? JSON.parse(r.items) : r.items })), counts: counts[0] };
}

export async function setOrderStatus(id, status) {
  if (!Object.hasOwn(ORDER_STATUSES, status) || !Number.isSafeInteger(id)) return false;
  const db = await getDb();
  return (await db.query("update orders set status=$2 where id=$1 and payment_status in ('paid','refunded') returning id", [id, status])).length > 0;
}

export async function countNewOrders() {
  const db = await getDb();
  return (await db.query(`select count(*)::int as n from orders where ${TABS.new}`))[0].n;
}
