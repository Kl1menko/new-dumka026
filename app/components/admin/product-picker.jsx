import { useEffect, useState } from "react";
import { useFetcher } from "react-router";
import { imageUrl } from "../../lib/format.js";
import { STATUSES } from "../../lib/product-form.js";
import { move } from "./ui.jsx";

const Thumb = ({ src }) => (src ? <img src={imageUrl(src, 120)} alt="" /> : <span className="adm-thumb-empty" />);

// Вибрані товари в потрібному порядку плюс пошук, щоб додати нові. known — дані про вже вибрані (назва, фото).
export function ProductPicker({ ids, onChange, known }) {
  const search = useFetcher();
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState(() => new Map(known.map((p) => [p.id, p])));
  const { load } = search;
  useEffect(() => {
    if (!query.trim()) return;
    const timer = setTimeout(() => load(`/admin/product-search?q=${encodeURIComponent(query.trim())}`), 250);
    return () => clearTimeout(timer);
  }, [query, load]);
  const add = (p) => {
    setInfo((m) => new Map(m).set(p.id, p));
    onChange([...ids, p.id]);
  };
  const results = (query.trim() ? search.data?.rows ?? [] : []).filter((p) => !ids.includes(p.id)).slice(0, 12);
  return (
    <div className="adm-picker">
      {ids.length > 0 ? (
        <ol className="adm-picked">
          {ids.map((id, i) => {
            const p = info.get(id) ?? { id, title: `Товар ${id}` };
            return (
              <li key={id}>
                <span className="adm-num">{i + 1}</span><Thumb src={p.image} />
                <span className="adm-name">{p.title}{p.status && p.status !== "active" && <small>{STATUSES[p.status]} — на сайті не видно</small>}</span>
                <span className="adm-move">
                  <button type="button" className="adm-x" onClick={() => onChange(move(ids, i, i - 1))} disabled={i === 0} aria-label={`${p.title}: вище`}>↑</button>
                  <button type="button" className="adm-x" onClick={() => onChange(move(ids, i, i + 1))} disabled={i === ids.length - 1} aria-label={`${p.title}: нижче`}>↓</button>
                  <button type="button" className="adm-x" onClick={() => onChange(ids.filter((x) => x !== id))} aria-label={`Прибрати ${p.title}`}>×</button>
                </span>
              </li>
            );
          })}
        </ol>
      ) : <p className="hint">Товарів ще немає. Знайдіть їх нижче й додайте.</p>}
      <label className="adm-picker-search">Додати товар
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Назва або артикул" />
      </label>
      <ul className="adm-results" aria-busy={search.state !== "idle"}>
        {results.map((p) => (
          <li key={p.id}>
            <Thumb src={p.image} />
            <span className="adm-name">{p.title}{p.status !== "active" && <small>{STATUSES[p.status]}</small>}</span>
            <button type="button" className="button" onClick={() => add(p)}>Додати</button>
          </li>
        ))}
        {query.trim() && search.data && search.state === "idle" && !results.length && <li className="hint">Нічого не знайшли{query && ` за «${query}»`}.</li>}
      </ul>
    </div>
  );
}
