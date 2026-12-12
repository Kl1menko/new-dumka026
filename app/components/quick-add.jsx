import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { money, productPath } from "../lib/format.js";
import { localPath } from "../lib/i18n.js";
import { canBuy, distinct, fits } from "../lib/variants.js";
import { Drawer, openDrawer } from "./drawer.jsx";
import { Image, QUICK_ADD, swatch } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

function QuickForm({ product }) {
  const t = useT();
  const cart = useFetcher();
  const { options, variants } = product;
  const sizeIndex = options.indexOf("Розмір");
  const colorIndex = options.indexOf("Колір");
  const choices = options.map((_, i) => distinct(variants.map((v) => v.option_values[i])));
  // Колір одразу обираємо перший наявний, розмір клієнтка обирає сама.
  const [values, setValues] = useState(() => choices.map((c, i) => (
    c.length === 1 ? c[0] : i === colorIndex ? variants.find(canBuy)?.option_values[i] ?? null : null
  )));
  const inStock = (vals) => variants.some((v) => canBuy(v) && fits(v, vals));
  const variant = variants.find((v) => v.option_values.every((x, i) => x === values[i]));
  const available = variant && canBuy(variant);
  const missing = values.indexOf(null);
  const shown = variant ?? variants.filter((v) => fits(v, values)).toSorted((a, b) => canBuy(b) - canBuy(a) || a.price_uah - b.price_uah)[0] ?? variants[0];
  const image = (colorIndex >= 0 && variants.find((v) => v.image_url && v.option_values[colorIndex] === values[colorIndex])?.image_url) || product.image;

  useEffect(() => {
    if (cart.state !== "idle" || !cart.data?.added) return;
    document.getElementById("quick-add")?.close();
    openDrawer("cart");
  }, [cart.state, cart.data]);

  const choose = (i, value) => {
    const next = values.with(i, value);
    if (i === colorIndex && sizeIndex >= 0 && choices[sizeIndex].length > 1 && !inStock(next)) next[sizeIndex] = null;
    setValues(next);
  };

  return (
    <cart.Form method="post" action={localPath("/cart", t.lang)} className="quick-body">
      <div className="quick-product">
        <Image src={image} alt="" sizes="120px" />
        <div>
          <p className="quick-price">{money(shown.price_uah)} {shown.compare_at_uah > shown.price_uah && <s>{money(shown.compare_at_uah)}</s>}</p>
          <Link to={productPath(product.handle)} className="text-link"><T>Детальніше про товар</T></Link>
        </div>
      </div>
      {options.map((name, i) => choices[i].length > 1 && (
        <fieldset key={name}>
          <legend>{t(name)} <span>{values[i] && t(values[i])}</span></legend>
          <div className={i === colorIndex ? "color-dots" : "options"}>
            {choices[i].map((value) => {
              const ok = inStock(values.with(i, value).map((x, j) => (i === colorIndex && j === sizeIndex ? null : x)));
              return (
                <label key={value} className={ok ? "" : "sold-out"}>
                  <input type="radio" name={`quick-${i}`} value={value} checked={values[i] === value} disabled={!ok && i !== colorIndex}
                    onChange={() => choose(i, value)} />
                  {i === colorIndex
                    ? <span title={t(value)}><i style={{ background: swatch(value) }} /><b className="sr-only">{t(value)}</b></span>
                    : <span>{value}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <input type="hidden" name="variant" value={variant?.id ?? ""} />
      {available && variant.stock <= 0 && <p className="stock"><T>Під замовлення</T></p>}
      {available && !variant.allow_backorder && variant.stock === 1 && <p className="stock"><T>Залишилася остання</T></p>}
      <button className="button button-solid" name="intent" value="add" disabled={!available || cart.state !== "idle"}>
        {missing >= 0 ? t(missing === colorIndex ? "Оберіть колір" : "Оберіть розмір") : available ? t("До кошика") : t("Немає в наявності")}
      </button>
      <p role="status">{cart.state === "idle" && !cart.data?.added && t(cart.data?.message)}</p>
    </cart.Form>
  );
}

// Одна панель на весь сайт. Картка лише каже, який товар показати.
export function QuickAddDrawer() {
  const t = useT();
  const fetcher = useFetcher();
  const [handle, setHandle] = useState(null);
  const lang = useRef(t.lang);
  lang.current = t.lang;
  const { load } = fetcher;
  useEffect(() => {
    const open = (e) => {
      setHandle(e.detail);
      load(localPath(`/quick/${encodeURIComponent(e.detail)}`, lang.current));
      openDrawer("quick-add");
    };
    window.addEventListener(QUICK_ADD, open);
    return () => window.removeEventListener(QUICK_ADD, open);
  }, [load]);
  const product = fetcher.data?.product?.handle === handle ? fetcher.data.product : null;
  return (
    <Drawer id="quick-add" label={t("Швидке додавання")} className="quick" head={<h2>{product?.title}</h2>}>
      {product ? <QuickForm key={product.handle} product={product} /> : <div className="quick-loading" aria-busy="true" />}
    </Drawer>
  );
}
