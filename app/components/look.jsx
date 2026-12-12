import { localPath } from "../lib/i18n.js";
import { Fragment, useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { money, productPath } from "../lib/format.js";
import { Icon, openDrawer } from "./drawer.jsx";
import { Image } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

const canBuy = (v) => v.stock > 0 || v.allow_backorder;
const Sign = ({ d }) => <span className="look-sign" aria-hidden="true"><Icon d={d} size={20} /></span>;

export function Look({ title, look }) {
  const t = useT();
  const cart = useFetcher();
  const form = useRef(null);
  const [chosen, setChosen] = useState({});
  useEffect(() => {
    if (cart.state === "idle" && cart.data?.added) openDrawer("cart");
  }, [cart.state, cart.data]);

  const price = (p) => (p.variants.find((v) => v.id === chosen[p.id]) ?? p.variants.find(canBuy)).price_uah;
  const total = money(look.items.reduce((sum, p) => sum + price(p), 0));
  const missing = look.items.findIndex((p) => !chosen[p.id]);
  const showMissing = () => {
    const sizes = form.current.querySelectorAll("fieldset")[missing];
    sizes.scrollIntoView({ block: "center", behavior: "smooth" });
    sizes.querySelector("input:not(:disabled)").focus({ preventScroll: true });
  };

  return (
    <section className="look">
      <div className="look-photo"><Image src={look.image} alt={t("Образ {title}", { title: look.title })} sizes="(min-width: 900px) 50vw, 100vw" /></div>
      <cart.Form method="post" action={localPath("/cart", t.lang)} ref={form} className="look-form">
        <p className="look-kicker">{t("Образ {title}", { title: look.title })}</p>
        <h2>{title}</h2>
        {look.items.map((p, i) => (
          <Fragment key={p.id}>
            {i > 0 && <Sign d="M12 3v18M3 12h18" />}
            <div className="look-item">
              <Link to={productPath(p.handle)} tabIndex={-1} aria-hidden="true"><Image src={p.image} sizes="140px" /></Link>
              <div>
                <p className="look-name"><Link to={productPath(p.handle)}>{p.title}</Link><span>{money(price(p))}</span></p>
                <fieldset>
                  <legend className="sr-only">{t("Розмір: {title}", { title: p.title })}</legend>
                  <div className="options">
                    {p.variants.map((v) => (
                      <label key={v.id} className={canBuy(v) ? "" : "sold-out"}>
                        <input type="radio" name={`variant-${i}`} value={v.id} required disabled={!canBuy(v)}
                          checked={chosen[p.id] === v.id} onChange={() => setChosen({ ...chosen, [p.id]: v.id })} />
                        <span>{v.option_values.map((x) => t(x)).join(" / ")}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            </div>
          </Fragment>
        ))}
        <Sign d="M3 8.5h18M3 15.5h18" />
        <p className="look-total"><span><T>Весь образ</T></span><strong>{total}</strong></p>
        {missing >= 0 ? (
          <button key="size" type="button" className="button button-solid" onClick={showMissing}>
            {Object.keys(chosen).length ? t("Оберіть розмір: {title}", { title: look.items[missing].title }) : t("Оберіть розміри")}
          </button>
        ) : (
          <button key="add" className="button button-solid" name="intent" value="add-look" disabled={cart.state !== "idle"}><T>Додати весь образ</T></button>
        )}
        <p role="status" className={cart.data?.added ? "sr-only" : undefined}>{cart.state === "idle" && t(cart.data?.message)}</p>
      </cart.Form>
    </section>
  );
}
