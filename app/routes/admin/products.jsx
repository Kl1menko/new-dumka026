import { Form, Link, useNavigation, useSearchParams } from "react-router";
import { Image } from "../../components/ui.jsx";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listProducts, PER_PAGE } from "../../lib/admin-products.server.js";
import { pageNumbers } from "../../lib/filters.js";
import { money } from "../../lib/format.js";
import { STATUSES } from "../../lib/product-form.js";

export async function loader({ request }) {
  await requireAdmin(request);
  const q = new URL(request.url).searchParams;
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(q.get("page"))) || 1));
  const filters = { search: (q.get("q") ?? "").slice(0, 100), status: q.get("status") ?? "", page };
  const result = await listProducts(filters);
  return { ...filters, ...result, last: Math.ceil(result.total / PER_PAGE) };
}

export const meta = () => [{ title: "Товари | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const stockText = (p) => (p.stock > 0 ? `${p.stock} шт` : p.backorder ? "Під замовлення" : "Немає");

export default function Products({ loaderData: d }) {
  const [params] = useSearchParams();
  const busy = useNavigation().state === "loading";
  const link = (changes) => {
    const q = new URLSearchParams(params);
    q.delete("page");
    for (const [k, v] of Object.entries(changes)) if (v) q.set(k, v); else q.delete(k);
    return `?${q}`;
  };
  return (
    <>
      <div className="adm-head"><h1>Товари</h1><Link to="/admin/products/new" className="button button-solid">Додати товар</Link></div>
      <Form className="adm-search" role="search">
        {d.status && <input type="hidden" name="status" value={d.status} />}
        <input key={d.search} type="search" name="q" defaultValue={d.search} placeholder="Назва або артикул" aria-label="Пошук товарів" />
        <button className="button">Знайти</button>
      </Form>
      <nav className="adm-tabs" aria-label="Статус">
        {Object.entries({ "": "Усі", ...STATUSES }).map(([key, name]) => (
          <Link key={key} to={link({ status: key })} aria-current={d.status === key ? "page" : undefined}>{name} <span>{d.counts[key] ?? 0}</span></Link>
        ))}
      </nav>
      <ul className="adm-list" aria-busy={busy}>
        {d.rows.map((p) => (
          <li key={p.id}>
            <Link to={`/admin/products/${p.id}`}>
              <Image src={p.image} sizes="60px" />
              <span className="adm-name">{p.title}{p.status !== "active" && <small>{STATUSES[p.status]}</small>}</span>
              <span className="adm-price">{p.price !== null && <>{p.price !== p.price_max && "від "}{money(p.price)}</>}</span>
              <span className={p.stock > 0 || p.backorder ? "adm-stock" : "adm-stock adm-none"}>{stockText(p)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!d.rows.length && <p>Нічого не знайшли. <Link to="/admin/products" className="adm-link">Показати всі товари</Link></p>}
      {d.last > 1 && (
        <nav className="pager" aria-label="Сторінки">
          {pageNumbers(d.page, d.last).map((n, i) => (n === null ? <span key={`gap-${i}`} aria-hidden="true">…</span> : (
            <Link key={n} to={link({ page: n > 1 ? n : "" })} aria-label={`Сторінка ${n}`} aria-current={n === d.page ? "page" : undefined}>{n}</Link>
          )))}
        </nav>
      )}
    </>
  );
}
