import { Link, useFetcher } from "react-router";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listCollections, moveCollection } from "../../lib/admin-collections.server.js";
import { KINDS } from "../../lib/admin-labels.js";
import { imageUrl } from "../../lib/format.js";

export async function loader({ request }) {
  await requireAdmin(request);
  return { collections: await listCollections() };
}

export async function action({ request }) {
  await requireAdmin(request);
  const form = await request.formData();
  await moveCollection(Number(form.get("id")), form.get("step") === "up" ? -1 : 1);
  return { ok: true };
}

export const meta = () => [{ title: "Колекції | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const GROUPS = { category: "Категорії", season: "Сезонні колекції", hidden: "Добірки для головної" };
const HINTS = {
  category: "Меню «Магазин» і вкладки над каталогом, у цьому ж порядку.",
  season: "Сезонні колекції: меню, фільтр «Колекція» і банери на головній.",
  hidden: "Добірки для блоків головної, наприклад «Бестселери». У меню їх не видно.",
};

function Row({ c, first, last }) {
  const fetcher = useFetcher();
  const busy = fetcher.state !== "idle";
  return (
    <li>
      <Link to={`/admin/collections/${c.id}`} className="adm-row-link">
        {c.image ? <img src={imageUrl(c.image, 120)} alt="" /> : <span className="adm-thumb-empty" />}
        <span className="adm-name">{c.title}<small>{c.active} на сайті{c.total > c.active && ` · ${c.total - c.active} прихованих`}</small></span>
      </Link>
      <fetcher.Form method="post" className="adm-move">
        <input type="hidden" name="id" value={c.id} />
        <button className="adm-x" name="step" value="up" disabled={first || busy} aria-label={`${c.title}: вище`}>↑</button>
        <button className="adm-x" name="step" value="down" disabled={last || busy} aria-label={`${c.title}: нижче`}>↓</button>
      </fetcher.Form>
    </li>
  );
}

export default function Collections({ loaderData: { collections } }) {
  return (
    <>
      <div className="adm-head"><h1>Колекції</h1><Link to="/admin/collections/new" className="button button-solid">Додати</Link></div>
      {Object.keys(KINDS).map((kind) => {
        const list = collections.filter((c) => c.kind === kind);
        return list.length > 0 && (
          <section key={kind} className="adm-card adm-group">
            <h2>{GROUPS[kind]}</h2>
            <p className="hint adm-intro">{HINTS[kind]}</p>
            <ul className="adm-rows">{list.map((c, i) => <Row key={c.id} c={c} first={i === 0} last={i === list.length - 1} />)}</ul>
          </section>
        );
      })}
      <p className="hint">Щоб змінити товари, назву чи фото, відкрийте колекцію.</p>
    </>
  );
}
