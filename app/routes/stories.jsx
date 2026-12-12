import { Image } from "../components/ui.jsx";
import { storyPath } from "../components/stories.jsx";
import { langOf, pageT } from "../lib/i18n.js";
import { getStories } from "../lib/stories.server.js";
import { Link, T, useT } from "../components/i18n.jsx";

export async function loader({ request }) {
  return { stories: await getStories(), lang: langOf(new URL(request.url).pathname) };
}

export const meta = ({ location }) => {
  const t = pageT(location);
  return [
    { title: `${t("Колекції")} | DUMKA` },
    { name: "description", content: t("Історії колекцій DUMKA by Nadiya Dumka: символи, натхнення й ручна вишивка.") },
  ];
};

export default function Stories({ loaderData: { stories } }) {
  const t = useT();
  const uk = t.lang === "en" ? "uk" : undefined;
  return (
    <section className="stories">
      <header className="stories-head wrap">
        <h1><T>Колекції</T></h1>
        <p><T>Кожна колекція — окрема історія: символ, натхнення й ручна вишивка.</T></p>
      </header>
      {stories.map((s, i) => (
        <article key={s.slug} className="stories-item">
          <Link to={storyPath(s.slug)} className="stories-media" tabIndex={-1} aria-hidden="true">
            <Image src={s.image} sizes="(min-width: 900px) 50vw, 100vw" eager={i === 0} />
          </Link>
          <div className="stories-text">
            {s.season && <p className="story-season">{t(s.season)}</p>}
            <h2><Link to={storyPath(s.slug)}>{t(s.name)}</Link></h2>
            <p lang={uk}>{s.summary}</p>
            <Link to={storyPath(s.slug)} className="text-link"><T>Читати історію</T></Link>
          </div>
        </article>
      ))}
    </section>
  );
}
