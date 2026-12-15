import { getDb } from "../lib/db.server.js";
import { collectionPath, productPath } from "../lib/format.js";
import { localPath } from "../lib/i18n.js";
import { siteOrigin } from "../lib/site.server.js";

const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Карта сайту для Google. Англійську адресу додаємо лише там, де сторінку відкрито для пошуку
// (товар без англійського опису та історії англійською закриті noindex).
export async function loader({ request }) {
  const origin = siteOrigin(request);
  const db = await getDb();
  const [products, collections, stories] = await Promise.all([
    db.query(`select handle, description_en is not null as en, updated_at::date::text as day from products p
      where status='active' and exists(select 1 from variants v where v.product_id=p.id) order by id`),
    db.query(`select handle from collections c where exists(select 1 from collection_products cp join products p on p.id=cp.product_id
      where cp.collection_id=c.id and p.status='active') order by kind, position, id`),
    db.query("select slug, updated_at::date::text as day from pages where kind='story' and published order by position, id"),
  ]);
  const entry = (path, { en = true, day } = {}) => {
    const links = en ? [["uk", path], ["en", localPath(path, "en")], ["x-default", path]]
      .map(([lang, p]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${xml(origin + p)}"/>`).join("") : "";
    const one = (p) => `<url><loc>${xml(origin + p)}</loc>${day ? `<lastmod>${day}</lastmod>` : ""}${links}</url>`;
    return en ? one(path) + one(localPath(path, "en")) : one(path);
  };
  const urls = [
    entry("/"), entry("/collections/all"), entry("/pages/stories"), entry("/fitting"),
    ...collections.map((c) => entry(collectionPath(c.handle))),
    ...stories.map((s) => entry(`/pages/${encodeURIComponent(s.slug)}`, { en: false, day: s.day })),
    ...products.map((p) => entry(productPath(p.handle), { en: p.en, day: p.day })),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
