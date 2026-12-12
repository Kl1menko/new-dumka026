const uah = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });
export const money = (minor) => `${uah.format(minor / 100)} ₴`;

export const SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "3XL"];

export const productPath = (handle) => `/products/${encodeURIComponent(handle)}`;
export const collectionPath = (handle) => `/collections/${encodeURIComponent(handle)}`;

// CDN Shopify вміє змінювати розмір через ?width=. Інші адреси лишаємо як є.
export function imageUrl(url, width) {
  if (!url || !/\/cdn\/shop\/|cdn\.shopify\.com/.test(url)) return url;
  const u = new URL(url);
  u.searchParams.set("width", width);
  return u.href;
}
