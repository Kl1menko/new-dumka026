import { data } from "react-router";
import { StoryCard } from "../components/stories.jsx";
import { Image, ProductGrid } from "../components/ui.jsx";
import { getCollection, getProducts } from "../lib/catalog.server.js";
import { absoluteUrl, collectionPath, imageUrl } from "../lib/format.js";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { getStories, getStory } from "../lib/stories.server.js";
import { Link, T, useT } from "../components/i18n.jsx";

export async function loader({ params, request }) {
  const story = await getStory(params.slug);
  if (!story) throw data(null, { status: 404 });
  const intro = story.sections[0] ?? {};
  const collection = intro.collection ? await getCollection(intro.collection) : null;
  const [{ products, total }, stories] = await Promise.all([
    collection ? getProducts({ collectionId: collection.id, limit: 8 }) : { products: [], total: 0 },
    getStories(),
  ]);
  return {
    story, total, collection: collection?.handle ?? null, translated: false,
    products: localize(products, langOf(new URL(request.url).pathname)),
    others: stories.filter((s) => s.slug !== story.slug).slice(0, 4),
  };
}

export function meta({ loaderData, location, matches }) {
  const t = pageT(location);
  if (!loaderData) return [{ title: `${t("Сторінку не знайдено")} | DUMKA` }];
  const intro = loaderData.story.sections[0] ?? {};
  return [
    { title: `${t(loaderData.story.title)} | DUMKA` },
    { name: "description", content: intro.summary ?? "" },
    ...(intro.image ? [{ property: "og:image", content: absoluteUrl(imageUrl(intro.image), matches.find((m) => m.id === "root")?.data?.origin ?? "") }] : []),
    // Тексти історій поки лише українською: англійська сторінка в пошуку лише заважала б.
    ...(t.lang === "en" ? [{ name: "robots", content: "noindex" }] : []),
  ];
}

const blocks = {
  chapter: ({ s, flip, uk }) => (
    <section className={`story-chapter${s.images.length ? "" : " story-chapter-text"}`} data-flip={flip || undefined} data-count={s.images.length}>
      <div className="story-chapter-text-inner" lang={uk}>
        <h2>{s.title}</h2>
        {s.paragraphs.map((p) => <p key={p}>{p}</p>)}
      </div>
      {s.images.length > 0 && (
        <div className="story-images">
          {s.images.map((src) => <Image key={src} src={src} sizes={s.images.length > 1 ? "(min-width: 900px) 25vw, 50vw" : "(min-width: 900px) 50vw, 100vw"} />)}
        </div>
      )}
    </section>
  ),
  products: ({ products, total, collection }) => products.length > 0 && (
    <section className="story-products wrap">
      <h2 className="section-title"><T>Речі з колекції</T></h2>
      <ProductGrid products={products} />
      {total > products.length && (
        <p className="story-all"><Link to={collectionPath(collection)} className="button"><T>Переглянути всю колекцію</T> · {total}</Link></p>
      )}
    </section>
  ),
  closing: ({ s, uk }) => (
    <section className="story-closing">
      <div lang={uk}>{s.lines.map((l) => <p key={l}>{l}</p>)}</div>
      {s.image && <Image src={s.image} sizes="(min-width: 900px) 40vw, 100vw" />}
    </section>
  ),
};

export default function Story({ loaderData: { story, products, total, collection, others } }) {
  const t = useT();
  const uk = t.lang === "en" ? "uk" : undefined;
  const [intro, ...rest] = story.sections;
  let chapter = 0;
  return (
    <article className="story-page">
      <header className="story-intro">
        <div className="story-intro-media"><Image src={intro.image} eager /></div>
        <div className="story-intro-text">
          {intro.season && <p className="story-season">{t(intro.season)}</p>}
          <h1>{t(intro.name)}</h1>
          <p lang={uk}>{intro.text}</p>
          {collection && <Link to={collectionPath(collection)} className="button button-solid"><T>Переглянути колекцію</T></Link>}
        </div>
      </header>
      {rest.map((s, i) => {
        const Block = blocks[s.type];
        const flip = s.type === "chapter" && chapter++ % 2 === 1;
        return Block ? <Block key={i} s={s} flip={flip} uk={uk} products={products} total={total} collection={collection} /> : null;
      })}
      {others.length > 0 && (
        <section className="story-others wrap">
          <h2 className="section-title"><T>Інші колекції</T></h2>
          <div className="story-others-grid">{others.map((s) => <StoryCard key={s.slug} story={s} />)}</div>
          <p className="story-all"><Link to="/pages/stories" className="text-link"><T>Усі колекції</T></Link></p>
        </section>
      )}
    </article>
  );
}
