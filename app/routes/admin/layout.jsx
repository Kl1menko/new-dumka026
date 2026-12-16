import { Form, Link, NavLink, Outlet } from "react-router";
import "../../admin.css";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { countNewFittings } from "../../lib/admin-fittings.server.js";
import { countNewOrders } from "../../lib/orders.server.js";

export async function loader({ request }) {
  const { email } = await requireAdmin(request);
  const [fittings, orders] = await Promise.all([countNewFittings(), countNewOrders()]);
  return { email, fittings, orders };
}
export const meta = () => [{ title: "Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

export default function AdminLayout({ loaderData: { email, fittings, orders } }) {
  return (
    <div className="adm">
      <header className="adm-side">
        <Link to="/admin" className="adm-logo"><img src="/DUMKA_logo.svg" alt="Адмінка DUMKA" width="120" height="27" /></Link>
        <nav aria-label="Адмінка">
          <NavLink to="/admin/orders">Замовлення{orders > 0 && <span className="adm-badge" aria-label={`нових: ${orders}`}>{orders}</span>}</NavLink>
          <NavLink to="/admin/products">Товари</NavLink>
          <NavLink to="/admin/collections">Колекції</NavLink>
          <NavLink to="/admin/grid">Сітка</NavLink>
          <NavLink to="/admin/looks">Образи</NavLink>
          <NavLink to="/admin/stories">Історії</NavLink>
          <NavLink to="/admin/home">Головна</NavLink>
          <NavLink to="/admin/search">Пошук</NavLink>
          <NavLink to="/admin/fittings">Примірки{fittings > 0 && <span className="adm-badge" aria-label={`нових: ${fittings}`}>{fittings}</span>}</NavLink>
          <NavLink to="/admin/import">Імпорт</NavLink>
        </nav>
        <div className="adm-user">
          <NavLink to="/admin/account" title={email}>Акаунт</NavLink>
          <a href="/" target="_blank" rel="noreferrer">На сайт</a>
          <Form method="post" action="/admin/logout"><button title={email}>Вийти</button></Form>
        </div>
      </header>
      <div className="adm-main"><Outlet /></div>
    </div>
  );
}
