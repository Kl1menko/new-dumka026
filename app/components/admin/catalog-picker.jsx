import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { imageUrl, money } from "../../lib/format.js";
import { STATUSES } from "../../lib/product-form.js";

const KIND_NAMES = { category: "Категорії", season: "Колекції", hidden: "Добірки" };

const price = (p) => (p.price === null ? "" : p.priceMax > p.price ? `${money(p.price)} – ${money(p.priceMax)}` : money(p.price));
const stockText = (p) => (p.stock > 0 ? `${p.stock} шт.` : p.backorder ? "під замовлення" : "немає в наявності");

// Каталог у вікні: фото, ціна й наявність, фільтр за категорією чи колекцією, вибір кількох товарів одразу.
// picked — id, які вже вибрані (їх не можна додати вдруге), limit — скільки ще можна додати (для образу).
export function CatalogPicker({ open, onClose, onAdd, picked, limit = Infinity }) {
  const dialog = useRef(null);
  const body = useRef(null);
  const fetcher = useFetcher();
  const [q, setQ] = useState("");
  const [collection, setCollection] = useState("");
  const [onlyActive, setOnlyActive] = useState(true);
  const [rows, setRows] = useState([]);
  const [collections, setCollections] = useState(null);
  const [selected, setSelected] = useState(() => new Map());
  const { load } = fetcher;

  const params = (page) => {
    const s = new URLSearchParams({ q: q.trim(), page: String(page) });
    if (collection) s.set("collection", collection);
    if (onlyActive) s.set("active", "1");
    if (!collections) s.set("collections", "1");
    return `/admin/product-search?${s}`;
  };

  useEffect(() => {
    const d = dialog.current;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Нова сторінка 1 на кожну зміну фільтра; текст пошуку — з паузою, щоб не смикати базу на кожну літеру.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => load(params(1)), q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [open, q, collection, onlyActive]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const d = fetcher.data;
    if (!d) return;
    if (d.collections) setCollections(d.collections);
    if (d.page === 1) body.current?.scrollTo(0, 0);
    setRows((prev) => (d.page === 1 ? d.rows : [...prev, ...d.rows.filter((r) => !prev.some((p) => p.id === r.id))]));
  }, [fetcher.data]);

  const left = limit - selected.size;
  const toggle = (p) => setSelected((m) => {
    const next = new Map(m);
    if (next.has(p.id)) next.delete(p.id);
    else if (next.size < limit) next.set(p.id, p);
    return next;
  });
  const close = () => {
    setSelected(new Map());
    onClose();
  };
  const add = () => {
    onAdd([...selected.values()]);
    close();
  };
  const busy = fetcher.state !== "idle";
  const groups = collections && Object.entries(KIND_NAMES).map(([kind, name]) => [name, collections.filter((c) => c.kind === kind)]).filter(([, list]) => list.length);

  return (
    <dialog ref={dialog} className="adm-catalog" aria-labelledby="adm-catalog-title" onClose={close}
      onClick={(e) => e.target === dialog.current && close()}>
      <div className="adm-catalog-inner">
        <header className="adm-catalog-head">
          <h2 id="adm-catalog-title">Каталог товарів</h2>
          <button type="button" className="adm-x" onClick={close} aria-label="Закрити">×</button>
        </header>
        <div className="adm-catalog-filters">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Назва або артикул" aria-label="Пошук" />
          <select value={collection} onChange={(e) => setCollection(e.target.value)} aria-label="Категорія або колекція">
            <option value="">Усі товари</option>
            {groups?.map(([name, list]) => (
              <optgroup key={name} label={name}>
                {list.map((c) => <option key={c.id} value={c.id}>{c.title} · {c.n}</option>)}
              </optgroup>
            ))}
          </select>
          <label className="adm-check"><input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} /> Лише ті, що на сайті</label>
        </div>

        <div className="adm-catalog-body" ref={body} aria-busy={busy}>
          {fetcher.data && (
            <p className="hint">{fetcher.data.total ? `Знайдено ${fetcher.data.total}` : "Нічого не знайшли. Спробуйте іншу назву або приберіть фільтр."}
              {Number.isFinite(limit) && ` · можна додати ще ${left}`}</p>
          )}
          <ul className="adm-catalog-grid">
            {rows.map((p) => {
              const already = picked.includes(p.id);
              const on = selected.has(p.id);
              return (
                <li key={p.id}>
                  <button type="button" aria-pressed={on} disabled={already || (!on && left <= 0)} onClick={() => toggle(p)}>
                    {p.image ? <img src={imageUrl(p.image, 480)} alt="" loading="lazy" /> : <span className="adm-thumb-empty" />}
                    <span className="adm-catalog-title">{p.title}</span>
                    <span className="adm-catalog-meta">{price(p)}</span>
                    <span className="adm-catalog-meta">{already ? "Уже додано" : p.status !== "active" ? `${STATUSES[p.status]} · не на сайті` : stockText(p)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {fetcher.data?.more && (
            <p className="adm-catalog-more">
              <button type="button" className="button" disabled={busy} onClick={() => load(params(fetcher.data.page + 1))}>{busy ? "Завантажуємо…" : "Показати ще"}</button>
            </p>
          )}
        </div>

        <footer className="adm-catalog-foot">
          <span>{selected.size ? `Вибрано: ${selected.size}` : "Торкніться товарів, щоб вибрати"}</span>
          <button type="button" className="button" onClick={close}>Скасувати</button>
          <button type="button" className="button button-solid" disabled={!selected.size} onClick={add}>Додати{selected.size ? ` ${selected.size}` : ""}</button>
        </footer>
      </div>
    </dialog>
  );
}
