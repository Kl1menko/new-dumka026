import { data, Form } from "react-router";
import { RecentlyViewed } from "../components/recent.jsx";
import { ProductGrid } from "../components/ui.jsx";
import { HEART } from "../components/wishlist.jsx";
import { getCards } from "../lib/catalog.server.js";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { parseWish, toggleWish } from "../lib/wishlist.js";
import { loadWish, readWish, writeWish } from "../lib/wishlist.server.js";
import { Link, T } from "../components/i18n.jsx";

export async function loader({ request }) {
  const ids = await loadWish(request);
  return { products: localize(await getCards(ids), langOf(new URL(request.url).pathname)) };
}

export const meta = ({ location }) => [{ title: `${pageT(location)("Обране")} | DUMKA` }, { name: "robots", content: "noindex" }];

export async function action({ request }) {
  const form = await request.formData();
  const intent = form.get("intent");
  const saved = await readWish(request);
  // Очищення без підтвердження: повертаємо збережені id, щоб їх можна було відновити одним натиском.
  if (intent === "clear") return data({ cleared: saved }, { headers: { "Set-Cookie": await writeWish([]) } });
  if (intent === "restore") {
    const back = String(form.get("ids") ?? "").split(",").map(Number);
    return data({ restored: true }, { headers: { "Set-Cookie": await writeWish(parseWish([...saved, ...back])) } });
  }
  const id = Number(form.get("product"));
  if (!Number.isSafeInteger(id) || id <= 0) return data({ ok: false }, { status: 400 });
  const next = toggleWish(saved, id, form.get("save") === "1");
  return data({ ok: true }, { headers: { "Set-Cookie": await writeWish(next) } });
}

const Heart = () => (
  <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true"><path d={HEART} /></svg>
);

export default function Wishlist({ loaderData: { products }, actionData }) {
  const cleared = !products.length && actionData?.cleared?.length ? actionData.cleared : null;
  return (
    <>
      <section className="wrap page wish-page">
        <div className="wish-head">
          <h1><T>Обране</T></h1>
          {products.length > 0 && (
            <Form method="post" preventScrollReset>
              <button className="text-link wish-clear" name="intent" value="clear"><T>Очистити список</T></button>
            </Form>
          )}
        </div>
        {products.length ? (
          <ProductGrid products={products} />
        ) : (
          <div className="wish-empty" role="status">
            <Heart />
            {cleared ? (
              <>
                <p className="wish-empty-title"><T>Список очищено</T></p>
                <Form method="post" preventScrollReset>
                  <input type="hidden" name="ids" value={cleared.join(",")} />
                  <button className="text-link" name="intent" value="restore"><T>Повернути товари</T></button>
                </Form>
              </>
            ) : (
              <>
                <p className="wish-empty-title"><T>Ви ще нічого не зберегли</T></p>
                <p className="muted"><T>Натисніть ♡ на товарі, щоб повернутися до нього пізніше.</T></p>
              </>
            )}
            <Link to="/collections/all" className="button button-solid"><T>Перейти до каталогу</T></Link>
          </div>
        )}
      </section>
      <RecentlyViewed />
    </>
  );
}
