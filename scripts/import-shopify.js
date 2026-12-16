// npm run import:shopify -- products_export.csv [--dry-run]
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parse } from "csv-parse/sync";
import { getDb } from "../app/lib/db.server.js";
import { migrate } from "../app/lib/migrate.server.js";
import { withPlusSizes } from "../app/lib/pricing.js";
import { COLOR_FIXES } from "./color-fixes.js";
import { cleanOptions, cleanTitle, parseDescription, parseFacts } from "./shopify-clean.js";

// Shopify має старий і новий формати заголовків, підтримуємо обидва.
const COLUMNS = {
  handle: ["Handle", "URL handle"],
  title: ["Title"],
  description: ["Body (HTML)", "Description"],
  type: ["Type"],
  tags: ["Tags"],
  status: ["Status"],
  published: ["Published", "Published on online store"],
  sku: ["Variant SKU", "SKU"],
  price: ["Variant Price", "Price"],
  compareAt: ["Variant Compare At Price", "Compare-at price"],
  stock: ["Variant Inventory Qty", "Inventory quantity"],
  tracker: ["Variant Inventory Tracker", "Inventory tracker"],
  giftCard: ["Gift Card", "Gift card"],
  policy: ["Variant Inventory Policy", "Continue selling when out of stock"],
  image: ["Image Src", "Product image URL"],
  imagePosition: ["Image Position", "Image position"],
  imageAlt: ["Image Alt Text", "Image alt text"],
  variantImage: ["Variant Image", "Variant image URL"],
  seoTitle: ["SEO Title", "SEO title"],
  seoDescription: ["SEO Description", "SEO description"],
  ...Object.fromEntries([1, 2, 3].flatMap((n) => [
    [`option${n}Name`, [`Option${n} Name`, `Option${n} name`]],
    [`option${n}Value`, [`Option${n} Value`, `Option${n} value`]],
  ])),
};

const money = (value) => (value ? Math.round(Number(value) * 100) : null);

const FIXED = new Map(Object.entries(COLOR_FIXES).flatMap(([color, handles]) => handles.map((h) => [h, color])));
function fixColor(p) {
  const color = FIXED.get(p.handle), i = p.options.indexOf("Колір");
  const single = i >= 0 && new Set(p.variants.map((v) => v.values[i])).size === 1;
  return color && single ? { ...p, variants: p.variants.map((v) => ({ ...v, values: v.values.with(i, color) })) } : p;
}

export function parseShopifyCsv(text) {
  const rows = parse(text, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true });
  const products = new Map();
  for (const row of rows) {
    const column = (key) => COLUMNS[key].find((c) => c in row);
    const get = (key) => {
      const name = column(key);
      return (name ? row[name] : "").trim();
    };
    const handle = get("handle");
    if (!handle) throw new Error("У рядку немає Handle. Це точно експорт товарів Shopify?");
    if (!products.has(handle)) {
      const hidden = /^false$/i.test(get("published"));
      const status = get("status").toLowerCase() || "active";
      const { description, details } = parseDescription(get("description"));
      details.facts.push(...parseFacts(row));
      products.set(handle, {
        handle,
        title: cleanTitle(get("title")) || handle,
        description,
        details,
        giftCard: /^true$/i.test(get("giftCard")),
        type: get("type"),
        tags: get("tags").split(",").map((t) => t.trim()).filter(Boolean),
        status: !["active", "draft", "archived"].includes(status) ? "draft"
          : status === "active" && hidden ? "draft" : status,
        options: [1, 2, 3].map((n) => get(`option${n}Name`)).filter((n) => n && n !== "Title"),
        seoTitle: get("seoTitle") || null,
        seoDescription: get("seoDescription") || null,
        variants: [],
        images: [],
      });
    }
    const product = products.get(handle);
    const image = get("image");
    if (image && !product.images.some((i) => i.url === image)) {
      product.images.push({ url: image, alt: get("imageAlt"), position: Number(get("imagePosition")) || product.images.length + 1 });
    }
    // Рядок без ціни несе лише додаткове фото.
    if (get("price")) {
      const price = money(get("price"));
      if (!Number.isFinite(price)) throw new Error(`Некоректна ціна у товарі ${handle}: ${get("price")}`);
      product.variants.push({
        values: product.options.map((_, i) => get(`option${i + 1}Value`)),
        sku: get("sku") || null,
        price,
        compareAt: money(get("compareAt")),
        stock: Math.trunc(Number(get("stock"))) || 0,
        // Порожній «Tracker» означає, що Shopify не рахує залишок і товар завжди можна купити.
        backorder: /^(continue|true)$/i.test(get("policy")) || Boolean(column("tracker") && !get("tracker")),
        image: get("variantImage") || null,
      });
    }
  }
  // Сертифікати продаватимемо окремо, а «Test test» є в експорті як справжній товар.
  return [...products.values()].filter((p) => !p.giftCard && p.handle !== "test")
    .map(({ giftCard, ...p }) => fixColor({ ...p, ...cleanOptions(p.options, p.variants) }));
}

// Повторний імпорт оновлює товари за handle і варіанти за значеннями опцій,
// а фото й варіанти, яких у файлі вже немає, прибирає.
// Товари, змінені в адмінці, не чіпає (хіба що force).
export async function importProducts(db, all, { force = false } = {}) {
  const edited = new Set(force ? [] : (await db.query("select handle from products where edited_at is not null")).map((p) => p.handle));
  const products = all.filter((p) => !edited.has(p.handle));
  await db.transaction(async (tx) => {
    // Shopify віддає найновіші першими, а в нас більший id означає новіший товар.
    for (const p of products.toReversed()) {
      const [{ id }] = await tx.query(
        `insert into products (handle,title,description,product_type,tags,status,options,seo_title,seo_description,details)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         on conflict (handle) do update set title=excluded.title, description=excluded.description,
           product_type=excluded.product_type, tags=excluded.tags, status=excluded.status,
           options=excluded.options, seo_title=excluded.seo_title,
           seo_description=excluded.seo_description, details=excluded.details, updated_at=now()
         returning id`,
        [p.handle, p.title, p.description, p.type, p.tags, p.status, p.options, p.seoTitle, p.seoDescription, JSON.stringify(p.details ?? {})]);
      await tx.query("delete from product_images where product_id=$1 and url <> all($2::text[])", [id, p.images.map((i) => i.url)]);
      const known = await tx.query("select id, option_values from variants where product_id=$1", [id]);
      const current = new Set(p.variants.map((v) => v.values.join("\n")));
      const gone = known.filter((v) => !current.has(v.option_values.join("\n"))).map((v) => v.id);
      if (gone.length) await tx.query("delete from variants where id = any($1::bigint[])", [gone]);
      // XL і більші — +15% від менших розмірів (app/lib/pricing.js), як і в адмінці.
      const at = (v, name) => v.values[p.options.indexOf(name)] ?? null;
      const priced = withPlusSizes(p.variants.map((v) => ({ ...v, color: at(v, "Колір"), size: at(v, "Розмір") })));
      for (const [i, v] of priced.entries()) {
        await tx.query(
          `insert into variants (product_id,option_values,sku,price_uah,compare_at_uah,stock,allow_backorder,image_url,position)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           on conflict (product_id,option_values) do update set sku=excluded.sku, price_uah=excluded.price_uah,
             compare_at_uah=excluded.compare_at_uah, stock=excluded.stock,
             allow_backorder=excluded.allow_backorder, image_url=excluded.image_url, position=excluded.position`,
          [id, v.values, v.sku, v.price, v.compareAt, v.stock, v.backorder, v.image, i + 1]);
      }
      for (const img of p.images) {
        await tx.query(
          `insert into product_images (product_id,url,alt,position) values ($1,$2,$3,$4)
           on conflict (product_id,url) do update set alt=excluded.alt, position=excluded.position`,
          [id, img.url, img.alt, img.position]);
      }
    }
  });
  return { imported: products.length, skipped: all.length - products.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!file) {
    console.error("Вкажіть файл: npm run import:shopify -- products_export.csv");
    process.exit(1);
  }
  const products = parseShopifyCsv(await readFile(file, "utf8"));
  const count = (key) => products.reduce((n, p) => n + p[key].length, 0);
  console.log(`Товарів: ${products.length}, варіантів: ${count("variants")}, фото: ${count("images")}`);
  const noPrice = products.filter((p) => !p.variants.length);
  if (noPrice.length) console.warn("Без варіантів:", noPrice.map((p) => p.handle).join(", "));
  if (!process.argv.includes("--dry-run")) {
    const db = await getDb();
    await migrate(db);
    const { imported, skipped } = await importProducts(db, products, { force: process.argv.includes("--force") });
    await db.close();
    console.log(`Імпортовано: ${imported}${skipped ? `, пропущено змінених в адмінці: ${skipped}` : ""}`);
  }
}
