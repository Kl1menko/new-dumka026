import { useRef } from "react";

import { imageUrl, money, productPath } from "../lib/format.js";
import { Link, T, useT } from "./i18n.jsx";
import { WishButton } from "./wishlist.jsx";

// Картка просить відкрити швидке додавання, а саму панель малює QuickAddDrawer у шапці.
export const QUICK_ADD = "dumka:quick-add";

const WIDTHS = [360, 720, 1080, 1600, 2200];
const srcSet = (src) => WIDTHS.map((w) => `${imageUrl(src, w)} ${w}w`).join(", ");

// mobile — окреме фото для телефона (зазвичай вертикальне). Браузер завантажить лише одне з двох.
export function Image({
  src,
  mobile,
  alt = "",
  sizes = "100vw",
  eager = false,
  ...rest
}) {
  if (!src) return <div className="no-image" aria-hidden="true" />;
  const img = (
    <img
      src={imageUrl(src, 1080)}
      srcSet={srcSet(src)}
      sizes={sizes}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      {...rest}
    />
  );
  if (!mobile || mobile === src) return img;
  return (
    <picture>
      <source media="(max-width: 899px)" srcSet={srcSet(mobile)} sizes="100vw" />
      {img}
    </picture>
  );
}

const SWATCHES = {
  чорний: "#111",
  білий: "#fff",
  молочний: "#f5efe2",
  бежевий: "#dcc9ad",
  червоний: "#b3121d",
  бордовий: "#5e1224",
  рожевий: "#e9b3bf",
  синій: "#1f3470",
  блакитний: "#a9c8e6",
  зелений: "#2f5a3c",
  сірий: "#8d8d8d",
  коричневий: "#5b3a26",
  фіолетовий: "#5c3b7a",
  золотий: "#c2a14d",
  срібний: "#c9c9c9",
  оливковий: "#6b6b3a",
  "темно-синій": "#141d3c",
  "попелясто-блакитний": "#93a5b5",
  "попелясто-сірий": "#b4b3ae",
  "сіро-блакитний": "#8b9cab",
  айворі: "#f3ecdc",
  малиновий: "#a3163a",
  жовтий: "#eed35c",
  "у смужку": "repeating-linear-gradient(90deg,#222 0 2px,#fff 2px 5px)",
};

export const COLORS = Object.keys(SWATCHES).map((c) => c[0].toUpperCase() + c.slice(1));

export const swatch = (color) =>
  SWATCHES[color.toLowerCase()] ??
  "linear-gradient(135deg,#ddd 50%,#999 50%)";

export function ProductCard({ product }) {
  const t = useT();
  const label = !product.available
    ? t("Немає в наявності")
    : product.in_look
    ? t("До вашого образу")
    : product.made_to_order
      ? t("Під замовлення")
      : product.is_new
        ? t("Новинка")
        : null;
  // Кнопки лежать поверх фото, але поза посиланням: кнопку не можна вкладати в посилання.
  return (
    <div className="card">
    <Link to={productPath(product.handle)} className="card-link" prefetch="intent">
      <div className="card-media">
        <Image
          src={product.images[0]}
          alt={product.title}
          sizes="(min-width: 900px) 25vw, 50vw"
        />
        {product.images[1] && (
          <Image
            src={product.images[1]}
            sizes="(min-width: 900px) 25vw, 50vw"
            className="card-hover"
          />
        )}
        {label && <span className="badge">{label}</span>}
      </div>
      <h3>{product.title}</h3>
      <p>
        {money(product.price)}{" "}
        {product.compare_at > product.price && (
          <s>{money(product.compare_at)}</s>
        )}
      </p>
      {product.colors.length > 1 && (
        <ul className="swatches" aria-label={t("Кольори")}>
          {product.colors.map((c) => (
            <li
              key={c}
              title={t(c)}
              style={{
                background:
                  swatch(c),
              }}
            >
              <span className="sr-only">{t(c)}</span>
            </li>
          ))}
        </ul>
      )}
    </Link>
    <div className="card-tools">
      <WishButton product={product} />
      {product.available && (
        <button type="button" className="quick-add" aria-haspopup="dialog" aria-label={t("Додати до кошика: {title}", { title: product.title })}
          onClick={() => window.dispatchEvent(new CustomEvent(QUICK_ADD, { detail: product.handle }))}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span><T>Додати до кошика</T></span>
        </button>
      )}
    </div>
    </div>
  );
}

export const ProductGrid = ({ products }) => (
  <div className="grid">
    {products.map((p) => (
      <ProductCard key={p.id} product={p} />
    ))}
  </div>
);

// Гортається пальцем, тачпадом, клавіатурою або стрілками.
export function Rail({ products, label }) {
  const t = useT();
  const track = useRef(null);
  const move = (dir) =>
    track.current.scrollBy({
      left: dir * track.current.clientWidth * 0.75,
      behavior: "smooth",
    });
  return (
    <div className="rail">
      <div
        className="rail-track"
        ref={track}
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      {products.length > 4 && (
        <div className="rail-arrows">
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label={t("Попередні товари")}
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label={t("Наступні товари")}
          >
            →
          </button>
        </div>
      )}
    </div>
  );
}
