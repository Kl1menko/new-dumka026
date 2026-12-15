const uah = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });
export const money = (minor) => `${uah.format(minor / 100)} ₴`;

export const SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];

export const productPath = (handle) => `/products/${encodeURIComponent(handle)}`;
export const collectionPath = (handle) => `/collections/${encodeURIComponent(handle)}`;

// Наші фото: /uploads/<id>.jpg (до 2000 px) плюс готові копії /<id>-<ширина>.webp.
// Звідки їх брати, vite.config.js вписує під час збірки (CDN Supabase Storage); без нього — з самого сайту.
export const UPLOAD_WIDTHS = [480, 960, 1600];
const IMAGE_BASE = typeof __IMAGE_BASE__ === "string" && __IMAGE_BASE__ ? __IMAGE_BASE__ : "/uploads";
const OWN = /^\/uploads\/([0-9a-f-]{36})\.jpg$/;
const SHOP_WIDTHS = [360, 720, 1080, 1600, 2200];

// Найменша копія, не вужча за width. Без width або для великих екранів — основне фото.
export function imageUrl(url, width) {
  if (!url) return url;
  const own = url.match(OWN);
  if (own) {
    const w = width && UPLOAD_WIDTHS.find((x) => x >= width);
    return w ? `${IMAGE_BASE}/${own[1]}-${w}.webp` : `${IMAGE_BASE}/${own[1]}.jpg`;
  }
  // CDN Shopify вміє змінювати розмір через ?width=. Інші адреси лишаємо як є.
  if (!width || !/\/cdn\/shop\/|cdn\.shopify\.com/.test(url)) return url;
  const u = new URL(url);
  u.searchParams.set("width", width);
  return u.href;
}

// Набір для srcset: браузер сам обере розмір під екран.
export function imageSrcSet(url) {
  if (!url) return undefined;
  if (OWN.test(url)) return [...UPLOAD_WIDTHS.map((w) => `${imageUrl(url, w)} ${w}w`), `${imageUrl(url)} 2000w`].join(", ");
  if (/\/cdn\/shop\/|cdn\.shopify\.com/.test(url)) return SHOP_WIDTHS.map((w) => `${imageUrl(url, w)} ${w}w`).join(", ");
  return undefined;
}

// Наше відео (/uploads/<id>.mp4) лежить там само, де фото. Чужі https-адреси лишаємо як є.
export function videoUrl(url) {
  const own = url?.match(/^\/uploads\/([0-9a-f-]{36})\.mp4$/);
  return own ? `${IMAGE_BASE}/${own[1]}.mp4` : url;
}

// Повна адреса для соцмереж і Google: відносна /uploads/… їм не підходить.
export const absoluteUrl = (url, origin) => (url && url.startsWith("/") ? origin + url : url);
