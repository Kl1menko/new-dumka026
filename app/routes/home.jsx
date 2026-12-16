
import { Hero, Media } from "../components/hero.jsx";
import { Look } from "../components/look.jsx";
import { Image, ProductGrid, Rail } from "../components/ui.jsx";
import { getCollection, getCollections, getLook, getPage, getProducts } from "../lib/catalog.server.js";
import { collectionPath, imageUrl } from "../lib/format.js";
import { normalizeSection } from "../lib/home.js";
import { directionsUrl, parsePoint } from "../lib/map.js";
import { ShowroomMap } from "../components/showroom-map.jsx";
import { langOf, localize, pageT } from "../lib/i18n.js";
import { Link, T, useT } from "../components/i18n.jsx";

export async function loader({ request }) {
  const [page, collections] = await Promise.all([getPage("home"), getCollections()]);
  const sections = await Promise.all((page?.sections ?? []).map(normalizeSection).map(async (s) => {
    if (s.type === "collections") {
      return { ...s, items: s.handles.map((h) => collections.find((c) => c.handle === h)).filter(Boolean) };
    }
    if (s.type === "bestsellers" || s.type === "collection") {
      const collection = await getCollection(s.collection);
      return { ...s, products: collection ? (await getProducts({ collectionId: collection.id, limit: s.type === "bestsellers" ? 4 : 12 })).products : [] };
    }
    if (s.type === "look") return { ...s, look: await getLook(s.look) };
    return s;
  }));
  return { sections: localize(sections, langOf(new URL(request.url).pathname)) };
}

export const meta = ({ location }) => [
  { title: `DUMKA by Nadiya Dumka | ${pageT(location)("Жіночий одяг")}` },
  { name: "description", content: pageT(location)("Сукні, костюми та вечірній одяг від DUMKA by Nadiya Dumka. Шоурум у Львові.") },
];

const blocks = {
  hero: (s) => s.slides.length > 0 && <Hero slides={s.slides} />,
  bestsellers: (s) => s.products.length > 0 && (
    <section className="block wrap">
      <header className="block-head"><h2>{s.title}</h2><Link to={collectionPath(s.collection)}><T>Переглянути всі</T></Link></header>
      <ProductGrid products={s.products} />
    </section>
  ),
  collection: function CollectionBlock(s) {
    const t = useT();
    const [y, x] = s.align.split("-");
    return (
    <section className="block">
      <div className={`banner banner-${s.layout}`} data-video={s.video && s.video_phone !== false ? true : undefined} data-x={x} data-y={y} data-ym={s.align_mobile} data-tone={s.tone}>
        <div className="banner-media"><Media image={s.image} mobile={s.image_mobile} video={s.video} desk={s.video_desk} phone={s.video_phone} sizes={s.layout === "wide" ? "100vw" : "(min-width: 900px) 50vw, 100vw"} /></div>
        <div className="banner-text">
          {s.text && <p>{s.text}</p>}<h2>{s.title}</h2>
          <div className="banner-actions">
            <Link to={collectionPath(s.collection)} className="button"><T>Переглянути колекцію</T></Link>
            <Link to="/collections/all" className="button button-quiet"><T>Весь каталог</T></Link>
          </div>
        </div>
      </div>
      {s.products.length > 0 && <Rail products={s.products} label={t("Товари колекції «{title}»", { title: s.title })} />}
    </section>
    );
  },
  look: (s) => s.look && <Look title={s.title} look={s.look} />,
  collections: (s) => (
    <section className="block wrap">
      <header className="block-head"><h2>{s.title}</h2><Link to="/collections/all"><T>Весь каталог</T></Link></header>
      <div className="tiles">
        {s.items.map((c) => (
          <Link key={c.id} to={collectionPath(c.handle)}>
            <Image src={c.image_url} sizes="(min-width: 900px) 33vw, 50vw" /><h3>{c.title}</h3>
          </Link>
        ))}
      </div>
    </section>
  ),
  story: (s) => (
    <section className="story" id="about">
      <Image src={s.image} sizes="(min-width: 900px) 50vw, 100vw" />
      <div><h2>{s.title}</h2>{s.paragraphs.map((t) => <p key={t}>{t}</p>)}</div>
    </section>
  ),
  showroom: function Showroom(s) {
    const point = parsePoint(s.map);
    return (
      <section className="showroom" data-map={point ? "" : undefined}>
        <Image src={s.image} sizes={point ? "(min-width: 900px) 33vw, 100vw" : "(min-width: 900px) 50vw, 100vw"} />
        <div className="showroom-text">
          <h2>{s.title}</h2>{s.lines.map((l) => <p key={l}>{l}</p>)}
          {s.button && <Link className="button" to={s.link}>{s.button}</Link>}
          {point && <a className="showroom-route" href={directionsUrl(point)} target="_blank" rel="noreferrer"><T>Прокласти маршрут</T></a>}
        </div>
        {point && <ShowroomMap point={point} label="DUMKA" />}
      </section>
    );
  },
  // Медіа про нас: логотип видання й заголовок статті, посилання відкривається в новій вкладці.
  press: function Press(s) {
    const t = useT();
    return s.items.length > 0 && (
      <section className="block wrap press">
        <header className="block-head"><h2>{s.title}</h2></header>
        <ul className="press-list">
          {s.items.map((x) => (
            <li key={x.url}>
              <a href={x.url} target="_blank" rel="noopener">
                <span className="press-logo"><img src={imageUrl(x.logo, 480)} alt={x.name} loading="lazy" /></span>
                <span className="press-title">{x.title}</span>
                <span className="press-more">{t("Читати статтю")}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    );
  },
};

export default function Home({ loaderData }) {
  return loaderData.sections.map((s, i) => {
    const Block = blocks[s.type];
    return Block ? <Block key={i} {...s} /> : null;
  });
}
