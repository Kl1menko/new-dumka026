import { useState } from "react";
import { data, useFetcher, useNavigate } from "react-router";
import { SaveBar } from "../../components/admin/ui.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { getGrid, saveGrid } from "../../lib/admin-grid.server.js";
import { imageUrl } from "../../lib/format.js";

// Стільки товарів на одній сторінці каталогу на сайті (routes/collection.jsx).
const PER_PAGE = 24;

export async function loader({ request }) {
  await requireAdmin(request);
  const grid = await getGrid(new URL(request.url).searchParams.get("c") || "all");
  if (!grid) throw data(null, { status: 404 });
  return grid;
}

export async function action({ request }) {
  await requireAdmin(request);
  const { key, ids } = await request.json();
  if (!(await saveGrid(String(key), ids))) return data({ errors: ["Цю колекцію не знайшли. Оновіть сторінку."] }, { status: 404 });
  return { saved: true };
}

export const meta = () => [{ title: "Сітка каталогу | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

// Переставити: торкнутися товару, потім місця, куди його поставити. На комп'ютері ще й перетягнути мишкою.
function Grid({ loaderData: { key, products, collections }, fetcher }) {
  const navigate = useNavigate();
  const initial = products.map((p) => p.id);
  const [order, setOrder] = useState(initial);
  const [picked, setPicked] = useState(null);
  const [dragged, setDragged] = useState(null);
  const byId = new Map(products.map((p) => [p.id, p]));
  const dirty = order.join() !== initial.join();
  useUnsavedGuard(dirty && fetcher.state === "idle");

  const put = (id, to) => {
    const next = order.filter((x) => x !== id);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, id);
    setOrder(next);
    setPicked(null);
  };
  const tap = (id, index) => {
    if (picked === null) setPicked(id);
    else if (picked === id) setPicked(null);
    else put(picked, index);
  };
  const current = picked !== null && byId.get(picked);
  const groups = [["Категорії", "category"], ["Колекції", "season"]].map(([name, kind]) => [name, collections.filter((c) => c.kind === kind)]);
  // Зміна сторінки лишає ту саму адресу, тож звичайний захист від незбережених змін тут не спрацює: питаємо самі.
  const open = (value) => (!dirty || window.confirm("Зміни не збережено. Перейти без збереження?"))
    && navigate(`/admin/grid${value === "all" ? "" : `?c=${value}`}`);

  return (
    <form onSubmit={(e) => { e.preventDefault(); fetcher.submit({ key, ids: order }, { method: "post", encType: "application/json" }); }}>
      <div className="adm-head adm-grid-head">
        <h1>Сітка каталогу</h1>
        <label className="adm-grid-pick">Яка сторінка
          <select value={key} onChange={(e) => open(e.target.value)}>
            <option value="all">Весь каталог</option>
            {groups.map(([name, list]) => list.length > 0 && (
              <optgroup key={name} label={name}>{list.map((c) => <option key={c.id} value={c.id}>{c.title} · {c.n}</option>)}</optgroup>
            ))}
          </select>
        </label>
      </div>
      <p className="hint adm-intro">
        Так товари стоять на сайті, коли покупець не вибрав інше сортування («Новинки»). Новий товар сам стає першим. Чернетки й архів тут не видно.
      </p>
      {current ? (
        <div className="adm-grid-bar" role="status">
          <span>Куди поставити «{current.title}»? Торкніться товару, на місце якого його поставити.</span>
          <span className="adm-grid-bar-actions">
            <button type="button" className="button" onClick={() => put(picked, 0)}>На початок</button>
            <button type="button" className="button" onClick={() => put(picked, order.length)}>В кінець</button>
            <button type="button" className="adm-link" onClick={() => setPicked(null)}>Скасувати</button>
          </span>
        </div>
      ) : (
        <p className="hint adm-intro">Торкніться товару, а потім місця, куди його поставити. На комп'ютері можна просто перетягнути.</p>
      )}
      <ol className="adm-grid">
        {order.map((id, i) => {
          const p = byId.get(id);
          return [
            i > 0 && i % PER_PAGE === 0 && <li key={`page-${i}`} className="adm-grid-page" aria-hidden="true">Сторінка {i / PER_PAGE + 1}</li>,
            <li key={id} draggable onDragStart={(e) => { setDragged(id); e.dataTransfer.effectAllowed = "move"; }} onDragEnd={() => setDragged(null)}
              onDragOver={(e) => dragged !== null && e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (dragged !== null && dragged !== id) put(dragged, i); setDragged(null); }}
              className={dragged === id ? "is-dragged" : undefined}>
              <button type="button" aria-pressed={picked === id} onClick={() => tap(id, i)}
                aria-label={picked !== null && picked !== id ? `Поставити на місце ${i + 1}` : `${i + 1}. ${p.title}`}>
                {p.image ? <img src={imageUrl(p.image, 240)} alt="" loading="lazy" draggable={false} /> : <span className="adm-thumb-empty" />}
                <span className="adm-grid-num">{i + 1}</span>
                <span className="adm-grid-title">{p.title}</span>
                {!p.available && <span className="adm-grid-meta">немає в наявності</span>}
              </button>
            </li>,
          ];
        })}
      </ol>
      {!order.length && <p className="hint">Тут поки немає товарів, видимих на сайті.</p>}
      <SaveBar fetcher={fetcher} dirty={dirty} />
    </form>
  );
}

export default function GridPage({ loaderData }) {
  const fetcher = useFetcher({ key: `grid-${loaderData.key}` });
  // key: після збереження чи зміни сторінки сітка починає з того, що в базі.
  return <Grid key={`${loaderData.key}-${loaderData.products.map((p) => p.id).join()}`} loaderData={loaderData} fetcher={fetcher} />;
}
