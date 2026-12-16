import { useEffect, useRef, useState } from "react";
import { data, Form, redirect, useNavigation } from "react-router";
import { Combobox } from "../components/combobox.jsx";
import { Image } from "../components/ui.jsx";
import { Link, T, useT } from "../components/i18n.jsx";
import { loadCart, readPendingOrder, writeCart, writePendingOrder } from "../lib/cart.server.js";
import { DELIVERY, DELIVERY_COST as COST, SHOWROOM, validateCheckout } from "../lib/checkout.js";
import { money, productPath } from "../lib/format.js";
import { createCheckout, hutkoConfig } from "../lib/hutko.server.js";
import { langOf, localize, localPath, pageT } from "../lib/i18n.js";
import { createOrder, releaseExpired, releaseOrder, releaseOwn, SoldOut } from "../lib/orders.server.js";

export async function loader({ request }) {
  const lang = langOf(new URL(request.url).pathname);
  await releaseExpired();
  // Повернулася з оплати, не заплативши: її ж резерв повертаємо в кошик, інакше річ здавалася б розпроданою.
  await releaseOwn(await readPendingOrder(request));
  const cart = await loadCart(request);
  if (!cart.lines.length) throw redirect(localPath("/cart", lang));
  const config = hutkoConfig();
  return data(
    { lines: localize(cart.lines, lang), total: cart.total, count: cart.count, payable: Boolean(config) },
    cart.changed ? { headers: { "Set-Cookie": await writeCart(cart.items) } } : undefined,
  );
}

export const meta = ({ location }) => [{ title: `${pageT(location)("Оформлення замовлення")} | DUMKA` }, { name: "robots", content: "noindex" }];

export async function action({ request }) {
  const url = new URL(request.url);
  const lang = langOf(url.pathname);
  const form = Object.fromEntries(await request.formData());
  if (form.website) return data({ message: "Не вдалося оформити замовлення" }, { status: 400 });
  const { errors, value } = validateCheckout(form);
  if (Object.keys(errors).length) return data({ errors }, { status: 400 });

  const config = hutkoConfig();
  if (!config) return data({ message: "Оплата тимчасово недоступна. Напишіть нам або спробуйте пізніше." }, { status: 503 });
  await releaseExpired();
  await releaseOwn(await readPendingOrder(request));
  const cart = await loadCart(request);
  if (!cart.lines.length) throw redirect(localPath("/cart", lang));

  let order;
  try {
    order = await createOrder({ lines: cart.lines, ...value, lang });
  } catch (error) {
    if (!(error instanceof SoldOut)) throw error;
    return data({ message: "Хтось щойно купив «{title}». Перевірте кошик і спробуйте ще раз.", title: error.message }, { status: 409 });
  }
  try {
    const checkoutUrl = await createCheckout({
      orderId: order.paymentRef,
      amount: order.total,
      description: `DUMKA, замовлення №${order.id}`,
      responseUrl: `${url.origin}${localPath(`/checkout/${order.public_id}/return`, lang)}`,
      callbackUrl: `${url.origin}/api/hutko`,
      lang,
      email: value.contact.email,
    }, config);
    return redirect(checkoutUrl, { headers: { "Set-Cookie": await writePendingOrder(order.public_id) } });
  } catch (error) {
    console.error(error);
    await releaseOrder(order.id);
    return data({ message: "Не вдалося відкрити сторінку оплати. Спробуйте ще раз за хвилину." }, { status: 502 });
  }
}

const api = (params) => async (q, signal) => {
  const response = await fetch(`/api/np?${new URLSearchParams({ ...params, q })}`, { signal });
  if (!response.ok) throw new Error("np");
  return (await response.json()).items;
};

function Field({ name, label, error, hint, ...props }) {
  const t = useT();
  const ids = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ");
  return (
    <label>{label}
      <input name={name} aria-invalid={error ? true : undefined} aria-describedby={ids || undefined} {...props} />
      {hint && <span className="hint" id={`${name}-hint`}>{hint}</span>}
      {error && <span className="error" id={`${name}-error`}>{t(error)}</span>}
    </label>
  );
}

function Lines({ lines }) {
  const t = useT();
  return (
    <ul className="checkout-lines">
      {lines.map((l) => (
        <li key={l.id}>
          <Link to={productPath(l.handle)} tabIndex={-1} aria-hidden="true"><Image src={l.image} sizes="72px" /></Link>
          <div>
            <Link to={productPath(l.handle)}>{l.title}</Link>
            <span>{l.option_values.map((v) => t(v)).join(" / ")}{l.quantity > 1 && ` · ${l.quantity} ${t("шт.")}`}</span>
          </div>
          <span>{money(l.price_uah * l.quantity)}</span>
        </li>
      ))}
    </ul>
  );
}

const NOTE = {
  branch: "1–2 робочі дні на відправку. Доставку оплачуєте при отриманні.",
  postomat: "Для речей до 30 кг і невеликих коробок. Доставку оплачуєте при отриманні.",
  courier: "Кур'єр привезе до дверей. Доставку оплачуєте при отриманні.",
  pickup: SHOWROOM,
  abroad: "Після оплати менеджер напише вам на email, розрахує доставку й узгодить перевізника.",
};

export default function Checkout({ loaderData: d, actionData }) {
  const t = useT();
  const busy = useNavigation().state !== "idle";
  const errors = actionData?.errors ?? {};
  const [method, setMethod] = useState("branch");
  const [city, setCity] = useState(null);
  const [warehouse, setWarehouse] = useState(null);
  const [street, setStreet] = useState(null);
  const form = useRef(null);
  const np = method === "branch" || method === "postomat" || method === "courier";

  // Після помилки ведемо одразу до першого поля, яке треба виправити.
  useEffect(() => {
    if (actionData) form.current?.querySelector('[aria-invalid="true"], [role="alert"]')?.focus();
  }, [actionData]);

  const pickCity = (next) => {
    setCity(next);
    if (next?.value !== city?.value) { setWarehouse(null); setStreet(null); }
  };
  const pickMethod = (next) => {
    setMethod(next);
    setWarehouse(null);
  };

  return (
    <section className="wrap page checkout-page">
      <h1><T>Оформлення замовлення</T></h1>
      {/* На телефоні підсумок унизу, тож тут коротко: що й на яку суму. */}
      <details className="checkout-peek">
        <summary><span>{t("Ваше замовлення")} · {d.count} {t("шт.")}</span><strong>{money(d.total)}</strong></summary>
        <Lines lines={d.lines} />
      </details>
      <Form method="post" className="checkout" ref={form} noValidate>
        <div className="checkout-form form">
          <fieldset>
            <legend><span className="step" aria-hidden="true">1</span><T>Контакти</T></legend>
            <div className="pair">
              <Field name="first_name" label={t("Ім'я")} autoComplete="given-name" required error={errors.first_name} />
              <Field name="last_name" label={t("Прізвище")} autoComplete="family-name" required error={errors.last_name} />
            </div>
            <Field name="phone" label={t("Телефон")} type="tel" inputMode="tel" autoComplete="tel" required error={errors.phone}
              placeholder={method === "abroad" ? "+48 600 123 456" : "067 123 45 67"} />
            <Field name="email" label={method === "abroad" ? t("Email") : t("Email (необов'язково)")} type="email" autoComplete="email"
              required={method === "abroad"} error={errors.email} hint={t("Сюди надійде чек про оплату")} />
          </fieldset>

          <fieldset>
            <legend><span className="step" aria-hidden="true">2</span><T>Доставка</T></legend>
            <div className="choices" role="radiogroup" aria-label={t("Спосіб доставки")}>
              {Object.entries(DELIVERY).map(([key, name]) => (
                <label key={key} className="choice">
                  <input type="radio" name="delivery" value={key} checked={method === key} onChange={() => pickMethod(key)} />
                  <span>{t(name)}</span><small>{t(COST[key])}</small>
                </label>
              ))}
            </div>
            <p className="hint">{t(NOTE[method])}</p>

            {np && (
              <>
                <Combobox label={t("Місто")} placeholder={t("Почніть вводити назву")} minChars={2} selected={city} onSelect={pickCity}
                  load={api({ type: "cities" })} error={errors.city} />
                <input type="hidden" name="city" value={city?.label ?? ""} />
                <input type="hidden" name="city_ref" value={city?.value ?? ""} />
                <input type="hidden" name="settlement_ref" value={city?.settlement ?? ""} />
              </>
            )}
            {(method === "branch" || method === "postomat") && (
              <>
                <Combobox key={`${method}-${city?.value}`} label={method === "branch" ? t("Відділення") : t("Поштомат")}
                  placeholder={city ? t("Номер або вулиця") : t("Спершу оберіть місто")} disabled={!city}
                  selected={warehouse} onSelect={setWarehouse} load={api({ type: method, city: city?.value ?? "" })} error={errors.warehouse} />
                <input type="hidden" name="warehouse" value={warehouse?.label ?? ""} />
                <input type="hidden" name="warehouse_ref" value={warehouse?.value ?? ""} />
              </>
            )}
            {method === "courier" && (
              <>
                {city && !city.courier && <p className="error"><T>У цей населений пункт кур'єр Нової пошти не доїжджає. Оберіть відділення або поштомат.</T></p>}
                <Combobox key={`street-${city?.value}`} label={t("Вулиця")} placeholder={city ? t("Почніть вводити назву") : t("Спершу оберіть місто")}
                  disabled={!city} minChars={2} selected={street} onSelect={setStreet}
                  load={api({ type: "streets", settlement: city?.settlement ?? "" })} error={errors.street} />
                <input type="hidden" name="street" value={street?.label ?? ""} />
                <input type="hidden" name="street_ref" value={street?.value ?? ""} />
                <div className="pair">
                  <Field name="house" label={t("Будинок")} autoComplete="off" required error={errors.house} />
                  <Field name="flat" label={t("Квартира")} autoComplete="off" />
                </div>
              </>
            )}
            {method === "abroad" && (
              <>
                <Field name="country" label={t("Країна")} autoComplete="country-name" required error={errors.country} />
                <div className="pair">
                  <Field name="abroad_city" label={t("Місто")} autoComplete="address-level2" required error={errors.abroad_city} />
                  <Field name="postcode" label={t("Поштовий індекс")} autoComplete="postal-code" required error={errors.postcode} />
                </div>
                <Field name="address" label={t("Адреса")} autoComplete="street-address" required error={errors.address} />
              </>
            )}
            {errors.delivery && <p className="error">{t(errors.delivery)}</p>}
          </fieldset>

          <details className="checkout-note">
            <summary><T>Додати коментар до замовлення</T></summary>
            <label><span className="sr-only"><T>Коментар</T></span><textarea name="note" rows="3" maxLength="1000" placeholder={t("Побажання до замовлення (необов'язково)")} /></label>
          </details>
          <div className="trap" aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
        </div>

        <aside className="summary checkout-summary" aria-label={t("Ваше замовлення")}>
          <h2><T>Ваше замовлення</T></h2>
          <Lines lines={d.lines} />
          <p><span>{t("Товари, {n} шт.", { n: d.count })}</span><span>{money(d.total)}</span></p>
          <p><span><T>Доставка</T></span><span>{t(COST[method])}</span></p>
          <p className="total"><span><T>До оплати</T></span><strong>{money(d.total)}</strong></p>
          {actionData?.message && <p className="error" role="alert" tabIndex={-1}>{t(actionData.message, { title: actionData.title })}</p>}
          <button className="button button-solid buy" disabled={busy || !d.payable}>
            {busy ? t("Переходимо до оплати…") : t("Оплатити {total}", { total: money(d.total) })}
          </button>
          {!d.payable && <p className="error"><T>Оплата тимчасово недоступна. Напишіть нам або спробуйте пізніше.</T></p>}
          <ul className="checkout-trust">
            <li><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="1.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg><T>Оплата карткою на захищеній сторінці Hutko</T></li>
            <li><T>Обмін протягом 14 днів</T></li>
            <li><Link to="/cart"><T>Змінити кошик</T></Link></li>
          </ul>
        </aside>
      </Form>
    </section>
  );
}
