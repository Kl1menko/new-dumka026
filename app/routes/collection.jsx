import { data, useLocation } from "react-router";
import { CategoryTabs, Filters } from "../components/filters.jsx";
import { ProductGrid } from "../components/ui.jsx";
import { getCollection, getFacets, getProducts } from "../lib/catalog.server.js";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { pageNumbers, parseFilters } from "../lib/filters.js";
import { Link, T, useT } from "../components/i18n.jsx";

const PER_PAGE = 24;

export async function loader({ params, request }) {
  const lang = langOf(new URL(request.url).pathname);
  const collection = await getCollection(params.handle);
  if (!collection) throw data(null, { status: 404 });
  const { page, ...filters } = parseFilters(new URL(request.url).searchParams);
  const [result, facets] = await Promise.all([
    getProducts({ ...filters, collectionId: collection.id, limit: PER_PAGE, offset: (page - 1) * PER_PAGE }),
    getFacets(collection.id),
  ]);
  // На сторінці самої колекції вибирати колекцію нема з чого.
  if (collection.kind === "season") facets.seasons = [];
  const { title } = localize(collection, lang);
  return { title, handle: collection.handle, ...localize({ ...result, facets }, lang), page };
}

export const meta = ({ loaderData, location }) => {
  const t = pageT(location);
  const title = loaderData?.title ?? t("Магазин");
  return [
    { title: `${title} | DUMKA` },
    { name: "description", content: t("{title}: жіночий одяг з ручною вишивкою від DUMKA by Nadiya Dumka. Шоурум у Львові, доставка Новою Поштою.", { title }) },
  ];
};

export default function Collection({ loaderData: d }) {
  const t = useT();
  const { search } = useLocation();
  const link = (page) => {
    const q = new URLSearchParams(search);
    if (page > 1) q.set("page", page);
    else q.delete("page");
    return `?${q}`;
  };
  const last = Math.ceil(d.total / PER_PAGE);
  return (
    <section className="wrap page">
      <h1>{d.title}</h1>
      <CategoryTabs handle={d.handle} />
      <Filters facets={d.facets} total={d.total} />
      {d.products.length ? <ProductGrid products={d.products} /> : (
        <div className="cart-empty"><p><T>Нічого не знайшли</T></p><Link to="?" className="button"><T>Скинути фільтри</T></Link></div>
      )}
      {last > 1 && (
        <nav className="pager" aria-label={t("Сторінки")}>
          {pageNumbers(d.page, last).map((n, i) => (n === null ? <span key={`gap-${i}`} aria-hidden="true">…</span> : (
            <Link key={n} to={link(n)} prefetch="intent" aria-label={t("Сторінка {n}", { n })} aria-current={n === d.page ? "page" : undefined}>{n}</Link>
          )))}
        </nav>
      )}
    </section>
  );
}
