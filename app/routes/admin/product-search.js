import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listProducts } from "../../lib/admin-products.server.js";

// Пошук товарів для вибору в колекцію: назва або артикул.
export async function loader({ request }) {
  await requireAdmin(request);
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 100);
  const { rows } = await listProducts({ search: q });
  return { q, rows: rows.map((p) => ({ id: Number(p.id), title: p.title, status: p.status, image: p.image })) };
}
