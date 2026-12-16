import { useEffect, useRef, useState } from "react";
import { Form, useFetcher } from "react-router";
import { localPath } from "../lib/i18n.js";
import { collectionPath, money, productPath } from "../lib/format.js";
import { Drawer, Icon, openDrawer } from "./drawer.jsx";
import { Image } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

const LIMIT = 6;

export function openSearch() {
  const dialog = openDrawer("search");
  dialog?.querySelector("input").focus();
}

export function resultsText(n, lang) {
  if (lang === "en") return `${n} ${n === 1 ? "item" : "items"}`;
  const form = new Intl.PluralRules("uk").select(n);
  return `${n} ${form === "one" ? "товар" : form === "few" ? "товари" : "товарів"}`;
}

export const CategoryChips = ({ items }) => (
  <div className="chips">{items.map((c) => <Link key={c.id} to={collectionPath(c.handle)}>{c.title}</Link>)}</div>
);

export function SearchDrawer({ categories }) {
  const t = useT();
  const fetcher = useFetcher();
  const input = useRef(null);
  const [q, setQ] = useState("");
  const text = q.trim();

  useEffect(() => {
    if (!text) return;
    const timer = setTimeout(() => fetcher.load(`${localPath("/search", t.lang)}?q=${encodeURIComponent(text)}`), 200);
    return () => clearTimeout(timer);
  }, [text]);
  // Порожній запит повертає популярне: завантажуємо його під час першого відкриття.
  const loadPopular = () => !text && !fetcher.data && fetcher.state === "idle" && fetcher.load(localPath("/search", t.lang));

  const data = fetcher.data;
  const pending = text !== (data?.q ?? "") || fetcher.state !== "idle";
  const found = text && data?.q ? data.products : [];
  const items = (found.length ? found : data?.popular ?? []).slice(0, LIMIT);
  const nothing = text && !pending && !found.length;
  const matched = text && data?.q ? data.collections : [];

  return (
    <Drawer id="search" label={t("Пошук")} className="search-drawer" onOpen={loadPopular} head={(
      <Form action={localPath("/search", t.lang)} role="search" className="search-form">
        <Icon d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 21 21" />
        <input ref={input} type="search" name="q" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder={t("Сукня, корсет, чорний…")} aria-label={t("Що шукаєте")} autoComplete="off" enterKeyHint="search" maxLength={100} />
        {q && <button type="button" className="search-clear" onClick={() => { setQ(""); input.current.focus(); }}><T>Очистити</T></button>}
      </Form>
    )}>
      <div className="search-body" aria-busy={Boolean(pending)}>
        <p className="sr-only" role="status">{text && !pending ? (found.length ? t("Знайдено: {results}", { results: resultsText(found.length, t.lang) }) : t("Нічого не знайдено")) : ""}</p>
        {nothing && <p className="search-empty">{t("За запитом «{text}» нічого не знайшли. Спробуйте іншу назву або загляньте в категорії.", { text })}</p>}
        {(matched.length > 0 || !found.length) && (
          <div><h2 className="small-title">{matched.length ? t("Розділи") : t("Категорії")}</h2><CategoryChips items={matched.length ? matched : categories} /></div>
        )}
        {items.length > 0 && (
          <div className={pending && text ? "search-results is-pending" : "search-results"}>
            <h2 className="small-title">{found.length ? t("Товари") : t("Популярне")}</h2>
            <ul>
              {items.map((p) => (
                <li key={p.id}>
                  <Link to={productPath(p.handle)}>
                    <Image src={p.images[0]} sizes="200px" />
                    <span><strong>{p.title}</strong><span>{p.available ? money(p.price) : t("Немає в наявності")}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
            {found.length > LIMIT && <Link className="button" to={`/search?q=${encodeURIComponent(text)}`}>{t("Показати всі: {results}", { results: resultsText(found.length, t.lang) })}</Link>}
          </div>
        )}
      </div>
    </Drawer>
  );
}
