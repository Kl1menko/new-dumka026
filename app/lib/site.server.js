// Справжня адреса магазину. Від неї рахуються canonical, hreflang, карта сайту й повні адреси фото для Google і соцмереж.
export const PRODUCTION_ORIGIN = "https://www.nadiyadumka.com";

// SITE_URL перекриває все. На робочому Vercel — домен магазину, на тестових збірках і локально — та адреса, де відкрили.
export function siteOrigin(request) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_ENV === "production") return PRODUCTION_ORIGIN;
  return new URL(request.url).origin;
}

// Пошуковикам показуємо лише справжній домен: копії на *.vercel.app у пошуку конкурували б із ним.
export const isProductionHost = (request) => new URL(request.url).origin === (process.env.SITE_URL?.replace(/\/$/, "") || PRODUCTION_ORIGIN);
