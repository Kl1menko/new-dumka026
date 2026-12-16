import { isProductionHost, siteOrigin } from "../lib/site.server.js";

// На тестових адресах (*.vercel.app, localhost) закриваємо все, на домені магазину — лише службові сторінки.
export function loader({ request }) {
  const body = isProductionHost(request)
    ? ["User-agent: *", ...["/admin", "/cart", "/checkout", "/wishlist", "/search", "/quick/", "/viewed"]
      .flatMap((p) => [`Disallow: ${p}`, `Disallow: /en${p}`]), "", `Sitemap: ${siteOrigin(request)}/sitemap.xml`]
    : ["User-agent: *", "Disallow: /"];
  return new Response(`${body.join("\n")}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
