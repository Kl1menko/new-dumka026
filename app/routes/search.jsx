import { Form } from "react-router";
import { CategoryChips, resultsText } from "../components/search.jsx";
import { ProductGrid } from "../components/ui.jsx";
import { getCollection, getCollections, getProducts } from "../lib/catalog.server.js";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { fixLayout, searchTerms, toUkrainian } from "../lib/search.js";
import { T, useT } from "../components/i18n.jsx";

const search = async (terms) => (await getProducts({ search: terms, limit: 48 })).products;
// Спершу буквально, бо «Ivory» чи «Black» бувають і в назвах моделей.
async function find(text) {
  const terms = searchTerms(text), ukrainian = terms.map(toUkrainian);
  const found = await search(terms);
  return found.length || ukrainian.join() === terms.join() ? found : search(ukrainian);
}

export async function loader({ request }) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  const lang = langOf(new URL(request.url).pathname);
  const [collections, best] = await Promise.all([getCollections(), getCollection("bestsellers")]);
  const all = localize(collections, lang);
  const popular = (await getProducts({ collectionId: best?.id ?? null, limit: 4 })).products;
  let products = searchTerms(q).length ? await find(q) : [];
  let used = q;
  if (q && !products.length && fixLayout(q) !== q.toLowerCase()) {
    products = await find(fixLayout(q));
    if (products.length) used = fixLayout(q);
  }
  const terms = searchTerms(used);
  const visible = all.filter((c) => c.kind !== "hidden");
  return {
    q, used, products: localize(products, lang), popular: localize(popular, lang),
    categories: all.filter((c) => c.kind === "category"),
    collections: terms.length ? visible.filter((c) => terms.every((t) => c.title.toLowerCase().includes(t))) : [],
  };
}

export const meta = ({ loaderData, location }) => [
  { title: loaderData?.q ? `${loaderData.q}: ${pageT(location)("пошук")} | DUMKA` : `${pageT(location)("Пошук")} | DUMKA` }, { name: "robots", content: "noindex" },
];

export default function Search({ loaderData: d }) {
  const t = useT();
  return (
    <section className="wrap page">
      <h1>{d.q ? (t.lang === "en" ? `“${d.used}”` : `«${d.used}»`) : t("Пошук")}</h1>
      <Form className="search" role="search">
        <input key={d.q} type="search" name="q" defaultValue={d.used} aria-label={t("Що шукаєте")} placeholder={t("Сукня, корсет, чорний…")} maxLength={100} />
        <button className="button button-solid"><T>Знайти</T></button>
      </Form>
      {d.q && <p role="status">{d.products.length ? t("Знайдено: {results}", { results: resultsText(d.products.length, t.lang) }) : t("Нічого не знайшли. Спробуйте іншу назву або загляньте в категорії.")}</p>}
      {(d.collections.length > 0 || !d.products.length) && <CategoryChips items={d.collections.length ? d.collections : d.categories} />}
      {d.products.length > 0 ? <ProductGrid products={d.products} /> : (
        <><h2 className="section-title"><T>Популярне</T></h2><ProductGrid products={d.popular} /></>
      )}
    </section>
  );
}
