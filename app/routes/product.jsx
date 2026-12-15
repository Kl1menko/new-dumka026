import { useEffect, useRef, useState } from "react";
import { data, useFetcher } from "react-router";
import { openDrawer } from "../components/drawer.jsx";
import { Gallery } from "../components/gallery.jsx";
import { RecentlyViewed, rememberViewed } from "../components/recent.jsx";
import { WishButton } from "../components/wishlist.jsx";
import { SizeGuide } from "../components/size-guide.jsx";
import { Image, ProductGrid, swatch } from "../components/ui.jsx";
import { getCompanions, getProduct } from "../lib/catalog.server.js";
import { absoluteUrl, imageUrl, money, productPath } from "../lib/format.js";
import { langOf, localize, localPath, pageT } from "../lib/i18n.js";
import { kind } from "../lib/series.js";
import { canBuy, distinct, fits } from "../lib/variants.js";
import { SIZE_CHART } from "../lib/sizes.js";
import { Link, T, useT } from "../components/i18n.jsx";

export async function loader({ params, request }) {
  const product = await getProduct(params.handle);
  if (!product) throw data(null, { status: 404 });
  // Серію шукаємо за українською назвою, тому перекладаємо наприкінці.
  return localize({ product, ...(await getCompanions(product)), translated: Boolean(product.description_en) }, langOf(new URL(request.url).pathname));
}

const isSet = (title) => kind(title) === "set";

export function meta({ loaderData, location, matches }) {
  const t = pageT(location);
  if (!loaderData) return [{ title: `${t("Товар не знайдено")} | DUMKA` }];
  const { product: p } = loaderData;
  const origin = matches.find((m) => m.id === "root")?.data?.origin ?? "";
  const photo = (url, width) => absoluteUrl(imageUrl(url, width), origin);
  const page = origin + localPath(productPath(p.handle), t.lang);
  const text = p.description.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 160);
  return [
    { title: p.seo_title || `${p.title} | DUMKA` },
    { name: "description", content: p.seo_description || text || t("{title} від DUMKA by Nadiya Dumka", { title: p.title }) },
    // Англійська сторінка з українським описом у пошуку лише заважала б.
    ...(t.lang === "en" && !loaderData.translated ? [{ name: "robots", content: "noindex" }] : []),
    { property: "og:type", content: "product" },
    { property: "og:title", content: p.title },
    { property: "og:url", content: page },
    ...(p.images[0] ? [{ property: "og:image", content: photo(p.images[0].url) }] : []),
    { "script:ld+json": {
      "@context": "https://schema.org", "@type": "Product", name: p.title, description: text || undefined, url: page,
      image: p.images.slice(0, 6).map((i) => photo(i.url)), brand: { "@type": "Brand", name: "DUMKA" },
      offers: p.variants.map((v) => ({
        "@type": "Offer", url: page, price: v.price_uah / 100, priceCurrency: "UAH", sku: v.sku || undefined,
        itemCondition: "https://schema.org/NewCondition",
        availability: `https://schema.org/${v.stock > 0 ? "InStock" : v.allow_backorder ? "PreOrder" : "OutOfStock"}`,
      })),
    } },
  ];
}

// «XL, XXL: 48 300 ₴», коли більші розміри коштують дорожче.
function SizePrices({ variants, sizeIndex }) {
  const base = Math.min(...variants.map((v) => v.price_uah));
  const dearer = distinct(variants.map((v) => v.price_uah)).filter((p) => p > base).sort((a, b) => a - b);
  return dearer.map((price) => (
    <p key={price} className="hint">
      {distinct(variants.filter((v) => v.price_uah === price).map((v) => v.option_values[sizeIndex])).join(", ")}: {money(price)}
    </p>
  ));
}

function ModelHint({ model }) {
  const t = useT();
  if (!model?.height) return null;
  const body = [model.bust, model.waist, model.hips].filter(Boolean).join("–");
  return <p className="hint">{t("Модель: зріст {height} см, {body}", { height: model.height, body })}{model.size && t(", на ній розмір {size}", { size: model.size })}</p>;
}

function BuyForm({ product, onPhoto }) {
  const t = useT();
  const { variants, options } = product;
  const details = product.details ?? {};
  // Починаємо з кольору, який на першому фото. Якщо фото не прив'язане до кольору, його теж обирає клієнтка.
  const onCover = variants.find((v) => canBuy(v) && v.image_url && v.image_url === product.images[0]?.url);
  const first = onCover ?? variants.find(canBuy) ?? variants[0];
  const sizeIndex = options.indexOf("Розмір");
  const colorIndex = options.indexOf("Колір");
  const form = useRef(null);
  const choices = options.map((_, i) => distinct(variants.map((v) => v.option_values[i])));
  // Розмір клієнтка обирає сама, щоб випадково не замовити чужий.
  const [values, setValues] = useState(() => first.option_values.map((x, i) => (
    choices[i].length > 1 && (i === sizeIndex || (i === colorIndex && !onCover)) ? null : x
  )));
  const cart = useFetcher();
  useEffect(() => {
    if (cart.state === "idle" && cart.data?.added) openDrawer("cart");
  }, [cart.state, cart.data]);
  const variant = variants.find((v) => v.option_values.every((x, i) => x === values[i]));
  const missing = values.indexOf(null);
  const inStock = (vals) => variants.some((v) => canBuy(v) && fits(v, vals));
  const available = variant && canBuy(variant);

  const choose = (i, value) => {
    const next = values.with(i, value);
    // Обраного розміру може не бути в новому кольорі.
    if (i === colorIndex && sizeIndex >= 0 && choices[sizeIndex].length > 1 && !inStock(next)) next[sizeIndex] = null;
    setValues(next);
    if (i === colorIndex) onPhoto(variants.find((v) => v.image_url && v.option_values[i] === value)?.image_url);
  };

  const fittingPath = `/fitting?product=${encodeURIComponent(product.handle)}`;
  const hasChart = sizeIndex >= 0 && choices[sizeIndex].some((s) => SIZE_CHART.some((row) => row.size === s));
  const candidates = variants.filter((v) => fits(v, values));
  const shown = variant ?? candidates.toSorted((a, b) => canBuy(b) - canBuy(a) || a.price_uah - b.price_uah)[0] ?? first;
  const varies = !variant && distinct(candidates.map((v) => v.price_uah)).length > 1;
  const price = <>{varies && t("від ")}{money(shown.price_uah)} {shown.compare_at_uah > shown.price_uah && <s>{money(shown.compare_at_uah)}</s>}</>;
  const toOrder = variant ? available && variant.stock <= 0 : candidates.filter(canBuy).length > 0 && candidates.filter(canBuy).every((v) => v.stock <= 0);

  return (
    <>
    <cart.Form method="post" action={localPath("/cart", t.lang)} ref={form}>
      <div>
        <p className="price">{price}</p>
        {details.notes?.length > 0 && <p className="hint">{details.notes.join(" ")}</p>}
      </div>
      {options.map((name, i) => (choices[i].length === 1 ? (
        <p key={name} className="fact">
          <span>{t(name)}</span>{i === colorIndex && <i style={{ background: swatch(choices[i][0]) }} aria-hidden="true" />}{t(choices[i][0])}
        </p>
      ) : (
        <fieldset key={name} data-option={i}>
          <legend>{t(name)} <span>{t(values[i])}</span></legend>
          {i === sizeIndex && hasChart && <button type="button" className="guide-link" aria-haspopup="dialog" onClick={() => openDrawer("size-guide")}><T>Розмірна сітка</T></button>}
          <div className={i === colorIndex ? "color-dots" : "options"}>
            {choices[i].map((value) => {
              const ok = inStock(values.with(i, value).map((x, j) => (i === colorIndex && j === sizeIndex ? null : x)));
              return (
                <label key={value} className={ok ? "" : "sold-out"}>
                  <input type="radio" name={`option-${i}`} value={value} checked={values[i] === value} onChange={() => choose(i, value)} />
                  {i === colorIndex
                    ? <span title={t(value)}><i style={{ background: swatch(value) }} /><b className="sr-only">{t(value)}</b></span>
                    : <span>{value}</span>}
                </label>
              );
            })}
          </div>
          {i === sizeIndex && (
            <div className="hints">
              <SizePrices variants={variants} sizeIndex={sizeIndex} />
              <ModelHint model={details.model} />
              <p className="hint"><T>Вагаєтеся з розміром?</T> <Link to={fittingPath}><T>Приміряйте у Львові</T></Link></p>
            </div>
          )}
        </fieldset>
      )))}
      <input type="hidden" name="variant" value={variant?.id ?? ""} />
      {(toOrder || (available && !variant.allow_backorder && variant.stock <= 2)) && (
        <p className="stock">{toOrder ? t("Під замовлення") : variant.stock === 1 ? t("Залишилася остання") : t("Залишилося дві")}</p>
      )}
      <div className="buy-bar">
        <p className="buy-price">{price}</p>
        {missing >= 0 && inStock(values) ? (
          <button key="size" type="button" className="button button-solid buy" onClick={() => {
            const fieldset = form.current.querySelector(`[data-option="${missing}"]`);
            fieldset.scrollIntoView({ block: "center", behavior: "smooth" });
            fieldset.querySelector("input").focus({ preventScroll: true });
          }}>{t(missing === colorIndex ? "Оберіть колір" : "Оберіть розмір")}</button>
        ) : (
          <button key="add" className="button button-solid buy" name="intent" value="add" disabled={!available || cart.state !== "idle"}>
            {available ? <>{t("До кошика")}{sizeIndex >= 0 && <span> · {values[sizeIndex]}</span>}</> : t("Немає в наявності")}
          </button>
        )}
        <p role="status" className={cart.data?.added ? "sr-only" : undefined}>{cart.state === "idle" && t(cart.data?.message)}</p>
      </div>
      <dl>
        <div><dt><T>Доставка</T></dt><dd><T>Новою Поштою</T></dd></div>
        <div><dt><T>Відправка</T></dt><dd>{toOrder ? t("термін узгодимо з вами") : t("1–2 робочі дні")}</dd></div>
        <div><dt><T>Обмін</T></dt><dd><T>протягом 14 днів</T></dd></div>
      </dl>
    </cart.Form>
    {hasChart && (
      <SizeGuide sizes={choices[sizeIndex].filter((s) => inStock(values.with(sizeIndex, s)))} selected={values[sizeIndex]}
        fittingPath={fittingPath} onPick={(size) => choose(sizeIndex, size)} />
    )}
    </>
  );
}

const Facts = ({ rows }) => <dl>{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;

// Комплект показує свої речі, окрема річ показує комплект і решту його речей.
function Series({ products, set }) {
  const t = useT();
  return (
    <section className="series">
      <h2>{set ? t("Речі окремо") : t("З цієї ж серії")}</h2>
      <ul>
        {products.map((p) => (
          <li key={p.id}>
            <Link to={productPath(p.handle)} prefetch="intent">
              <Image src={p.images[0]} sizes="72px" />
              <span>{p.title}<small>{money(p.price)}</small></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Product({ loaderData: { product, series, related, translated } }) {
  const t = useT();
  const gallery = useRef(null);
  useEffect(() => rememberViewed(Number(product.id)), [product.id]);
  const { composition = [], care, facts = [] } = product.details ?? {};
  return (
    <>
      <div className="product">
        <Gallery key={product.id} ref={gallery} images={product.images} title={product.title} />
        <div className="product-info">
          <div className="product-title"><h1>{product.title}</h1><WishButton product={product} className="wish wish-big" /></div>
          <BuyForm key={product.id} product={product} onPhoto={(url) => gallery.current.show(url)} />
          {series.length > 0 && <Series products={series} set={isSet(product.title_uk ?? product.title)} />}
          {(product.description || composition.length > 0 || care || facts.length > 0) && <div className="accordion">
            {product.description && (
              <details open><summary><T>Опис</T></summary><div className="prose" lang={t.lang === "en" && !translated ? "uk" : undefined} dangerouslySetInnerHTML={{ __html: product.description }} /></details>
            )}
            {(composition.length > 0 || care) && (
              <details><summary><T>Склад і догляд</T></summary><div>
                <Facts rows={[...composition.map((c) => [t(c.part ?? "Склад"), t.words(c.text)]), ...(care ? [[t("Догляд"), t(care)]] : [])]} />
              </div></details>
            )}
            {facts.length > 0 && <details><summary><T>Характеристики</T></summary><div><Facts rows={facts.map(([name, value]) => [t(name), t.words(value)])} /></div></details>}
          </div>}
        </div>
      </div>
      {related.length > 0 && (
        <section className="wrap page"><h2 className="section-title"><T>Вам також може сподобатися</T></h2><ProductGrid products={related} /></section>
      )}
      <RecentlyViewed exclude={Number(product.id)} />
    </>
  );
}
