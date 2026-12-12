import { getCards } from "../lib/catalog.server.js";
import { langOf, localize } from "../lib/i18n.js";

// Картки нещодавно переглянутих. Список id живе в браузері (localStorage), сервер лише малює картки.
export async function loader({ request }) {
  const url = new URL(request.url);
  const ids = [...new Set((url.searchParams.get("ids") ?? "").split(",").map(Number))]
    .filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 12);
  return { products: localize(await getCards(ids), langOf(url.pathname)) };
}
