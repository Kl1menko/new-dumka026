import { searchCities, searchStreets, searchWarehouses } from "../../lib/novaposhta.server.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Підказки для оформлення: /api/np?type=cities&q=льв, type=branch|postomat&city=<ref>&q=, type=streets&settlement=<ref>&q=
export async function loader({ request }) {
  const query = new URL(request.url).searchParams;
  const type = query.get("type");
  const q = (query.get("q") ?? "").trim().slice(0, 60);
  let items;
  try {
    if (type === "cities") items = q.length >= 2 ? await searchCities(q) : [];
    else if ((type === "branch" || type === "postomat") && UUID.test(query.get("city") ?? "")) items = await searchWarehouses(query.get("city"), type, q);
    else if (type === "streets" && UUID.test(query.get("settlement") ?? "")) items = q.length >= 2 ? await searchStreets(query.get("settlement"), q) : [];
    else return Response.json({ items: [] }, { status: 400 });
  } catch (error) {
    console.error(error);
    return Response.json({ items: [], error: true }, { status: 502 });
  }
  // Довідники змінюються рідко: CDN Vercel тримає відповідь добу, браузер — годину.
  return Response.json({ items }, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
