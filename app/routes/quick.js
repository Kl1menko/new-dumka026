import { data } from "react-router";
import { getProduct } from "../lib/catalog.server.js";
import { langOf, localize } from "../lib/i18n.js";

// Дані для швидкого додавання з картки: лише варіанти й головне фото, без опису та схожих товарів.
export async function loader({ params, request }) {
  const p = await getProduct(params.handle);
  if (!p) throw data(null, { status: 404 });
  const product = {
    handle: p.handle, title: p.title, title_en: p.title_en, options: p.options, image: p.images[0]?.url ?? null,
    variants: p.variants.map(({ id, option_values, price_uah, compare_at_uah, stock, allow_backorder, image_url }) =>
      ({ id, option_values, price_uah, compare_at_uah, stock, allow_backorder, image_url })),
  };
  return { product: localize(product, langOf(new URL(request.url).pathname)) };
}
