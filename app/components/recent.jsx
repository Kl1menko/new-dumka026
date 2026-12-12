import { useEffect } from "react";
import { useFetcher } from "react-router";
import { localPath } from "../lib/i18n.js";
import { Rail } from "./ui.jsx";
import { T, useT } from "./i18n.jsx";

// Список живе лише в цьому браузері: сервер нічого не запам'ятовує.
const KEY = "dumka:viewed";
const read = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(ids) ? ids.filter((id) => Number.isSafeInteger(id) && id > 0) : [];
  } catch {
    return [];
  }
};

export function rememberViewed(id) {
  try {
    localStorage.setItem(KEY, JSON.stringify([id, ...read().filter((x) => x !== id)].slice(0, 12)));
  } catch { /* приватний режим або заповнене сховище: просто не запам'ятовуємо */ }
}

export function RecentlyViewed({ exclude = null }) {
  const t = useT();
  const fetcher = useFetcher();
  const { load } = fetcher;
  useEffect(() => {
    const ids = read().filter((id) => id !== exclude).slice(0, 8);
    if (ids.length) load(localPath(`/viewed?ids=${ids.join(",")}`, t.lang));
  }, [exclude, t.lang, load]);
  const products = fetcher.data?.products ?? [];
  if (!products.length) return null;
  return (
    <section className="page recent">
      <h2 className="section-title"><T>Ви нещодавно переглядали</T></h2>
      <Rail products={products} label={t("Нещодавно переглянуті товари")} />
    </section>
  );
}
