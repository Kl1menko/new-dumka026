import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listProducts, PER_PAGE } from "../../lib/admin-products.server.js";
import { getDb } from "../../lib/db.server.js";

// Пошук і каталог для вибору товарів (колекції, образи, головна): назва або артикул, колекція, лише ті, що на сайті.
export async function loader({ request }) {
  await requireAdmin(request);
  const query = new URL(request.url).searchParams;
  const q = (query.get("q") ?? "").slice(0, 100);
  const page = Math.max(1, Math.trunc(Number(query.get("page"))) || 1);
  const collection = Number(query.get("collection")) || null;
  const { rows, total } = await listProducts({ search: q, page, collection, status: query.get("active") === "1" ? "active" : "" });
  // Список колекцій для фільтра потрібен лише раз, коли вікно відкривається.
  const collections = query.get("collections") === "1"
    ? await (await getDb()).query(`select c.id::int, c.title, c.kind, count(cp.product_id)::int as n from collections c
        left join collection_products cp on cp.collection_id=c.id group by c.id order by c.kind, c.position, c.id`)
    : undefined;
  return {
    q, page, total, more: page * PER_PAGE < total, collections,
    rows: rows.map((p) => ({ id: Number(p.id), title: p.title, status: p.status, image: p.image, price: p.price, priceMax: p.price_max, stock: p.stock, backorder: p.backorder })),
  };
}
