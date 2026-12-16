import { data, Form, redirect, useNavigation } from "react-router";
import { getDb } from "../lib/db.server.js";
import { getProduct } from "../lib/catalog.server.js";
import { langOf, localize, localPath, pageT } from "../lib/i18n.js";
import { todayInKyiv, validateFitting } from "../lib/fitting.js";
import { escapeHtml, notify } from "../lib/telegram.server.js";
import { T, useT } from "../components/i18n.jsx";

export async function loader({ request }) {
  const { searchParams: query, pathname } = new URL(request.url);
  // Зі сторінки товару приходимо з ?product=, щоб не вписувати назву вручну.
  const product = query.has("product") ? await getProduct(query.get("product")) : null;
  return { sent: query.has("sent"), today: todayInKyiv(), note: localize(product, langOf(pathname))?.title ?? "" };
}
export const meta = ({ location }) => [{ title: `${pageT(location)("Запис на примірку у Львові")} | DUMKA` }];

export async function action({ request }) {
  const done = () => redirect(localPath("/fitting?sent", langOf(new URL(request.url).pathname)));
  const form = Object.fromEntries(await request.formData());
  if (form.website) return done(); // Приховане поле заповнюють лише боти.
  const { errors, value } = validateFitting(form, todayInKyiv());
  if (Object.keys(errors).length) return data({ errors }, { status: 400 });
  const db = await getDb();
  await db.query("insert into fitting_requests (name, phone, preferred_date, note) values ($1,$2,$3,$4)",
    [value.name, value.phone, value.date, value.note]);
  const date = new Date(`${value.date}T12:00:00`).toLocaleDateString("uk-UA", { weekday: "long", day: "numeric", month: "long" });
  await notify([`📅 <b>Запис на примірку</b>, ${date}`, `👤 ${escapeHtml(value.name)}, ${escapeHtml(value.phone)}`, ...(value.note ? [`💬 ${escapeHtml(value.note)}`] : []),
    "", `<a href="${new URL(request.url).origin}/admin/fittings">Відкрити в адмінці</a>`].join("\n"));
  return done();
}

function Field({ name, label, error, ...props }) {
  const t = useT();
  return (
    <label>{label}
      <input name={name} aria-invalid={error ? true : undefined} aria-describedby={error ? `${name}-error` : undefined} {...props} />
      {error && <span className="error" id={`${name}-error`}>{t(error)}</span>}
    </label>
  );
}

export default function Fitting({ loaderData: { sent, today, note }, actionData }) {
  const t = useT();
  const busy = useNavigation().state === "submitting";
  const errors = actionData?.errors ?? {};
  return (
    <section className="wrap page">
      <h1><T>Запис на примірку</T></h1>
      <p><T>вул. Шпитальна, 1, Львів, «Магнус», 3-й поверх</T></p>
      {sent ? <p role="status"><T>Дякуємо! Заявку отримано. Ми зателефонуємо, щоб підтвердити час.</T></p> : (
        <Form method="post" className="form">
          <Field name="name" label={t("Ім'я")} autoComplete="name" required error={errors.name} />
          <Field name="phone" label={t("Телефон")} type="tel" autoComplete="tel" required error={errors.phone} />
          <Field name="date" label={t("Бажана дата")} type="date" min={today} required error={errors.date} />
          <label><T>Що хочете приміряти</T><textarea name="note" rows="3" maxLength="1000" defaultValue={note} /></label>
          <div className="trap" aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
          <button className="button button-solid" disabled={busy}><T>Записатися</T></button>
        </Form>
      )}
    </section>
  );
}
