import { Link, useFetcher } from "react-router";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listStories, moveStory } from "../../lib/admin-stories.server.js";
import { imageUrl } from "../../lib/format.js";

export async function loader({ request }) {
  await requireAdmin(request);
  return { stories: await listStories() };
}

export async function action({ request }) {
  await requireAdmin(request);
  const form = await request.formData();
  await moveStory(Number(form.get("id")), form.get("step") === "up" ? -1 : 1);
  return { ok: true };
}

export const meta = () => [{ title: "Історії колекцій | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

function Row({ s, first, last }) {
  const fetcher = useFetcher();
  const busy = fetcher.state !== "idle";
  return (
    <li>
      <Link to={`/admin/stories/${s.id}`} className="adm-row-link">
        {s.image ? <img src={imageUrl(s.image, 120)} alt="" /> : <span className="adm-thumb-empty" />}
        <span className="adm-name">{s.title}<small>{s.published ? s.season || "Опубліковано" : "Чернетка — на сайті не видно"}</small></span>
      </Link>
      <fetcher.Form method="post" className="adm-move">
        <input type="hidden" name="id" value={s.id} />
        <button className="adm-x" name="step" value="up" disabled={first || busy} aria-label={`${s.title}: вище`}>↑</button>
        <button className="adm-x" name="step" value="down" disabled={last || busy} aria-label={`${s.title}: нижче`}>↓</button>
      </fetcher.Form>
    </li>
  );
}

export default function Stories({ loaderData: { stories } }) {
  return (
    <>
      <div className="adm-head"><h1>Історії колекцій</h1><Link to="/admin/stories/new" className="button button-solid">Додати</Link></div>
      {stories.length ? (
        <section className="adm-card">
          <p className="hint adm-intro">Сторінка <a className="adm-link" href="/pages/stories" target="_blank" rel="noreferrer">«Колекції»</a> на сайті показує їх у цьому порядку.</p>
          <ul className="adm-rows">{stories.map((s, i) => <Row key={s.id} s={s} first={i === 0} last={i === stories.length - 1} />)}</ul>
        </section>
      ) : <p className="adm-empty">Історій ще немає. Додайте першу: фото, текст про колекцію й речі з неї.</p>}
    </>
  );
}
