import { localPath } from "../lib/i18n.js";
import { useFetcher } from "react-router";
import { money, productPath } from "../lib/format.js";
import { Drawer } from "./drawer.jsx";
import { Image } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

function CartLine({ line }) {
  const t = useT();
  const fetcher = useFetcher();
  const busy = fetcher.state !== "idle";
  // Показуємо нову кількість одразу, не чекаючи на сервер.
  const quantity = Number(fetcher.formData?.get("quantity") ?? line.quantity);
  const options = line.option_values.map((v) => t(v)).join(" / ");
  if (quantity === 0) return null;
  return (
    <li className="cart-line">
      <Link to={productPath(line.handle)} tabIndex={-1} aria-hidden="true">
        <Image src={line.image} sizes="130px" />
      </Link>
      <fetcher.Form method="post" action={localPath("/cart", t.lang)}>
        <input type="hidden" name="variant" value={line.id} />
        <div className="cart-line-top">
          <Link to={productPath(line.handle)}>{line.title}</Link>
          <strong>{money(line.price_uah * quantity)}</strong>
        </div>
        <p>
          {options}
          {quantity > 1 && (
            <> · {t("{price} за шт.", { price: money(line.price_uah) })}</>
          )}
        </p>
        <div className="cart-line-bottom">
          <div className="qty">
            <button
              name="quantity"
              value={quantity - 1}
              disabled={busy}
              aria-label={
                quantity === 1
                  ? t("Прибрати {title}", { title: line.title })
                  : t("Зменшити кількість")
              }
            >
              −
            </button>
            <span aria-label={t("Кількість")}>{quantity}</span>
            <button
              name="quantity"
              value={quantity + 1}
              disabled={busy || quantity >= line.max}
              aria-label={t("Збільшити кількість")}
            >
              +
            </button>
          </div>
          <button name="quantity" value={0} disabled={busy} className="remove">
            <T>Прибрати</T>
          </button>
        </div>
        {quantity >= line.max && (
          <p className="cart-limit">
            {line.max === 1 ? t("Це остання одиниця") : t("Це весь залишок")}
          </p>
        )}
      </fetcher.Form>
    </li>
  );
}

export const CartLines = ({ lines }) => (
  <ul className="cart-lines">
    {lines.map((l) => (
      <CartLine key={l.id} line={l} />
    ))}
  </ul>
);

export function CartDrawer({ cart }) {
  const t = useT();
  return (
    <Drawer
      id="cart"
      label={t("Кошик")}
      className="cart-drawer"
      head={
        <h2>
          {t("Кошик")}
          {cart.count > 0 && <span> {cart.count}</span>}
        </h2>
      }
    >
      {cart.lines.length ? (
        <>
          <div className="cart-scroll">
            <CartLines lines={cart.lines} />
          </div>
          <div className="cart-foot">
            <p className="total">
              <span>
                <T>Разом</T>
              </span>
              <strong>{money(cart.total)}</strong>
            </p>
            <p className="muted">
              <T>Вартість доставки розрахуємо під час оформлення.</T>
            </p>
            <Link to="/cart" className="button button-solid">
              <T>Перейти до кошика</T>
            </Link>
          </div>
        </>
      ) : (
        <div className="cart-empty">
          <p>
            <T>Тут поки порожньо</T>
          </p>
          <Link to="/collections/bestsellers" className="button button-solid">
            <T>Переглянути бестселери</T>
          </Link>
          <Link to="/collections/all" className="text-link">
            <T>Весь каталог</T>
          </Link>
        </div>
      )}
    </Drawer>
  );
}
