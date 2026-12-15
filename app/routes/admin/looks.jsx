import { Link } from "react-router";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listLooks } from "../../lib/admin-looks.server.js";
import { imageUrl } from "../../lib/format.js";

export async function loader({ request }) {
  await requireAdmin(request);
  return { looks: await listLooks() };
}

export const meta = () => [{ title: "Образи | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const noteOf = (l) => [
  `${l.items} речей`,
  l.onHome && "на головній",
  !l.active && "вимкнено",
  l.hidden > 0 && `${l.hidden} не в продажу — образ не видно`,
].filter(Boolean).join(" · ");

export default function Looks({ loaderData: { looks } }) {
  return (
    <>
      <div className="adm-head"><h1>Образи</h1><Link to="/admin/looks/new" className="button button-solid">Додати</Link></div>
      {looks.length ? (
        <section className="adm-card">
          <p className="hint adm-intro">Образ — кілька речей, які клієнтка кладе в кошик разом. Його показує блок «Зберіть образ» на головній: там і обирається, який саме.</p>
          <ul className="adm-rows">
            {looks.map((l) => (
              <li key={l.id}>
                <Link to={`/admin/looks/${l.id}`} className="adm-row-link">
                  {l.image ? <img src={imageUrl(l.image, 120)} alt="" /> : <span className="adm-thumb-empty" />}
                  <span className="adm-name">{l.title}<small>{noteOf(l)}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : <p className="adm-empty">Образів ще немає. Додайте перший: фото й дві-три речі з нього.</p>}
    </>
  );
}
