import { useFetcher, useRouteLoaderData } from "react-router";
import { localPath } from "../lib/i18n.js";
import { useT } from "./i18n.jsx";

export const HEART = "M12 20.2s-7.5-4.6-7.5-10.4A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6c0 5.8-7.5 10.4-7.5 10.4Z";

// Сердечко на картці й сторінці товару. Той самий ключ fetcher: усі сердечка одного товару міняються разом.
export function WishButton({ product, className = "wish" }) {
  const t = useT();
  const id = Number(product.id);
  const fetcher = useFetcher({ key: `wish-${id}` });
  const saved = useRouteLoaderData("root")?.wishlist ?? [];
  const on = fetcher.formData ? fetcher.formData.get("save") === "1" : saved.includes(id);
  return (
    <fetcher.Form method="post" action={localPath("/wishlist", t.lang)} className={className}>
      <input type="hidden" name="product" value={id} />
      <button name="save" value={on ? "0" : "1"} aria-pressed={on}
        aria-label={on ? t("Прибрати з обраного: {title}", { title: product.title }) : t("Додати в обране: {title}", { title: product.title })}>
        <span><svg viewBox="0 0 24 24" width="20" height="20" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={HEART} /></svg></span>
      </button>
    </fetcher.Form>
  );
}
