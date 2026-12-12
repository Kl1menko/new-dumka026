import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useNavigation, useRouteLoaderData } from "react-router";
import { parseFilters, PRICES, SORTS, withFilter } from "../lib/filters.js";
import { collectionPath } from "../lib/format.js";
import { Drawer, Icon, openDrawer } from "./drawer.jsx";
import { resultsText } from "./search.jsx";
import { swatch } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

export function CategoryTabs({ handle }) {
  const t = useT();
  const categories = useRouteLoaderData("root")?.collections.filter((c) => c.kind === "category") ?? [];
  return (
    <nav className="tabs" aria-label={t("Категорії")}>
      {[{ id: 0, handle: "all", title: t("Усе") }, ...categories].map((c) => (
        <Link key={c.id} to={collectionPath(c.handle)} aria-current={c.handle === handle ? "page" : undefined}>{c.title}</Link>
      ))}
    </nav>
  );
}

const Choice = ({ type = "checkbox", name, checked, onChange, className, children }) => (
  <label className={className}><input type={type} name={name} checked={checked} onChange={onChange} /><span>{children}</span></label>
);

// «Колекція «Маки» весна-літо 2026» → «Маки» і дрібніше «весна-літо 2026».
function SeasonName({ title }) {
  const [, name, season] = title.match(/«(.+?)»\s*(.*)/) ?? [null, title, ""];
  return <b>{name}{season && <small>{season}</small>}</b>;
}

const close = (id) => document.getElementById(id).close();

function Sort({ value, onChange }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const button = useRef(null);
  // Закривається дотиком повз список, клавішею Esc або коли фокус пішов далі.
  useEffect(() => {
    if (!open) return;
    const outside = (e) => !ref.current.contains(e.target) && setOpen(false);
    const escape = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const pick = (v) => {
    setOpen(false);
    button.current.focus();
    if (v !== value) onChange(v);
  };
  return (
    <div className="sort" ref={ref}>
      <button type="button" ref={button} className="sort-button" aria-expanded={open} aria-controls="sort-list" aria-label={t("Сортування: {name}", { name: t(SORTS[value]) })} onClick={() => setOpen(!open)}>
        {t(SORTS[value])}<Icon d="M6 9l6 6 6-6" size={18} />
      </button>
      <ul id="sort-list" className="sort-list" hidden={!open}>
        {Object.entries(SORTS).map(([v, label]) => (
          <li key={v}>
            <button type="button" aria-current={v === value ? "true" : undefined} onClick={() => pick(v)}>
              {t(label)}{v === value && <Icon d="M5 12.5l4.5 4.5L19 7.5" size={18} />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Filters({ facets, total }) {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const pending = useNavigation().location;
  // Галочка реагує одразу, не чекаючи на відповідь сервера.
  const query = new URLSearchParams((pending?.pathname === location.pathname ? pending : location).search);
  const f = parseFilters(query);
  // Швидкі дотики поспіль: кожен наступний відштовхується від попереднього, навіть якщо екран ще не оновився.
  const latest = useRef(query);
  useEffect(() => {
    latest.current = new URLSearchParams(location.search);
  }, [location]);
  const go = (next) => {
    latest.current = next;
    navigate({ search: next.toString() }, { replace: true, preventScrollReset: true });
  };
  const set = (name, value, options) => go(withFilter(latest.current, name, value, options));
  const many = { multiple: true };

  const activeCount = f.sizes.length + f.colors.length + f.seasons.length + (f.price ? 1 : 0) + (f.inStock ? 1 : 0);
  const reset = () => go(new URLSearchParams(f.sort ? { sort: f.sort } : {}));

  return (
    <>
      <div className="toolbar">
        <button type="button" className="toolbar-all" aria-haspopup="dialog" onClick={() => openDrawer("filters")}>
          <Icon d="M3 7h10M19 7h2M3 17h2M11 17h10M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" size={20} />
          {t("Фільтри")}{activeCount > 0 && <span className="toolbar-count">{activeCount}</span>}
        </button>
        <Sort value={f.sort} onChange={(v) => set("sort", v)} />
      </div>
      <div className="found">
        <p role="status">{resultsText(total, t.lang)}</p>
        {activeCount > 0 && <button type="button" className="found-reset" onClick={reset}><T>Скинути</T></button>}
      </div>

      <Drawer id="filters" label={t("Фільтри")} className="sheet" keepOpen head={<h2><T>Фільтри</T></h2>}>
        <div className="sheet-body">
          {facets.seasons.length > 0 && (
            <fieldset><legend><T>Колекція</T></legend><div className="rows checks">
              {facets.seasons.map((c) => <Choice key={c.handle} checked={f.seasons.includes(c.handle)} onChange={() => set("season", c.handle, many)}><SeasonName title={c.title} /></Choice>)}
            </div></fieldset>
          )}
          {facets.sizes.length > 0 && (
            <fieldset><legend><T>Розмір</T></legend><div className="options">
              {facets.sizes.map((v) => <Choice key={v} checked={f.sizes.includes(v)} onChange={() => set("size", v, many)}>{v}</Choice>)}
            </div></fieldset>
          )}
          {facets.colors.length > 0 && (
            <fieldset><legend><T>Колір</T></legend><div className="colors">
              {facets.colors.map((v) => <Choice key={v} checked={f.colors.includes(v)} onChange={() => set("color", v, many)}><i style={{ background: swatch(v) }} />{t(v)}</Choice>)}
            </div></fieldset>
          )}
          <fieldset><legend><T>Ціна</T></legend><div className="rows">
            {Object.entries({ "": "Будь-яка", ...PRICES }).map(([v, label]) => <Choice key={v} type="radio" name="price" checked={f.price === v} onChange={() => set("price", v)}>{t(label)}</Choice>)}
          </div></fieldset>
          <Choice className="switch" checked={f.inStock} onChange={() => set("stock", "1")}><T>Лише те, що в наявності</T></Choice>
        </div>
        <div className="sheet-foot">
          <button type="button" className="button" onClick={reset} disabled={!activeCount}><T>Скинути</T></button>
          <button type="button" className="button button-solid" onClick={() => close("filters")}>{total ? t("Показати {results}", { results: resultsText(total, t.lang) }) : t("Нічого не знайдено")}</button>
        </div>
      </Drawer>
    </>
  );
}
