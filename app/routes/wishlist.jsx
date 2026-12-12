import { data } from "react-router";
import { RecentlyViewed } from "../components/recent.jsx";
import { ProductGrid } from "../components/ui.jsx";
import { getCards } from "../lib/catalog.server.js";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { toggleWish } from "../lib/wishlist.js";
import { loadWish, readWish, writeWish } from "../lib/wishlist.server.js";
import { Link, T } from "../components/i18n.jsx";

export async function loader({ request }) {
  const ids = await loadWish(request);
  return { products: localize(await getCards(ids), langOf(new URL(request.url).pathname)) };
}

export const meta = ({ location }) => [{ title: `${pageT(location)("Обране")} | DUMKA` }, { name: "robots", content: "noindex" }];

export async function action({ request }) {
  const form = await request.formData();
  const id = Number(form.get("product"));
  if (!Number.isSafeInteger(id) || id <= 0) return data({ ok: false }, { status: 400 });
  const next = toggleWish(await readWish(request), id, form.get("save") === "1");
  return data({ ok: true }, { headers: { "Set-Cookie": await writeWish(next) } });
}

export default function Wishlist({ loaderData: { products } }) {
  return (
    <>
      <section className="wrap page">
        <h1><T>Обране</T></h1>
        {products.length ? (
          <>
            <p className="muted wish-note"><T>Зберігаємо на цьому пристрої, реєстрація не потрібна.</T></p>
            <ProductGrid products={products} />
          </>
        ) : (
          <div className="cart-empty">
            <p><T>Тут поки порожньо. Натисніть ♡ на товарі, щоб зберегти його.</T></p>
            <Link to="/collections/all" className="button button-solid"><T>Перейти до каталогу</T></Link>
          </div>
        )}
      </section>
      <RecentlyViewed />
    </>
  );
}
