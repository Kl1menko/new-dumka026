// Чиста логіка форми товару: спільна для браузера, сервера й тестів.
import { withPlusSizes } from "./pricing.js";
import { SIZES } from "./format.js";

export const STATUSES = { active: "Опубліковано", draft: "Чернетка", archived: "Архів" };

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export const htmlToText = (html) => unescape(html.replace(/<br ?\/?>/g, "\n").replace(/<\/p>/g, "\n\n").replace(/<[^>]+>/g, "")).trim();
export const textToHtml = (text) => text.replace(/\r/g, "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p>${escape(p).split("\n").map((l) => l.trim()).join("<br>")}</p>`).join("");

const TRANSLIT = { а: "a", б: "b", в: "v", г: "h", ґ: "g", д: "d", е: "e", є: "ie", ж: "zh", з: "z", и: "y", і: "i", ї: "i", й: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "shch", ь: "", ю: "iu", я: "ia" };
export const slugify = (title) => [...title.toLowerCase()].map((c) => TRANSLIT[c] ?? c).join("").replace(/['’ʼ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

const distinct = (list) => [...new Set(list)];
export const colorsOf = (variants) => distinct(variants.map((v) => v.color).filter(Boolean));
const rank = (size) => (SIZES.indexOf(size) + 1 || 99);
export const sizesOf = (variants) => distinct(variants.map((v) => v.size).filter(Boolean)).sort((a, b) => rank(a) - rank(b));

// Нова комбінація бере ціну й режим у найближчого варіанта, а залишок завжди нульовий.
const like = (v, changes) => ({ id: null, sku: "", price: v?.price ?? "", stock: "0", stockWas: null, backorder: v?.backorder ?? false, color: v?.color ?? null, size: v?.size ?? null, ...changes });

export function addVariant(variants, color, size) {
  if (variants.some((v) => v.color === color && v.size === size)) return variants;
  return [...variants, like(variants.find((v) => v.color === color) ?? variants[0], { color, size })];
}

// Перший колір (чи розмір) не додає рядків, а підписує ті, що вже є.
export function addOption(variants, key, value) {
  if (!variants.length) return [like(null, { [key]: value })];
  if (variants.some((v) => v[key] === value)) return variants;
  if (variants.every((v) => !v[key])) return variants.map((v) => ({ ...v, [key]: value }));
  const other = key === "color" ? "size" : "color";
  return distinct(variants.map((v) => v[other])).reduce((list, x) => (
    [...list, like(variants.find((v) => v[other] === x), { [other]: x, [key]: value })]
  ), variants);
}

// Прибираючи останній колір, лишаємо самі розміри (і навпаки), інакше товар втратить усі ціни.
export function removeOption(variants, key, value) {
  const rest = variants.filter((v) => v[key] !== value);
  return rest.length ? rest : variants.map((v) => ({ ...v, [key]: null }));
}

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const integer = (v) => (/^-?\d+$/.test(String(v ?? "").trim()) ? Number(v) : null);
export function kopiyky(v) {
  const s = String(v ?? "").replace(/[\s ₴]/g, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
}
export const isPhoto = (url) => /^(https:\/\/[^\s"'<>]+|\/uploads\/[\w.-]+)$/.test(url);

// Перетворює дані форми на готові до запису значення або повертає список помилок українською.
export function validateProduct(input) {
  const errors = [];
  const title = text(input.title, 200);
  if (!title) errors.push("Вкажіть назву");
  if (!Object.hasOwn(STATUSES, input.status)) errors.push("Невідомий статус");

  const compareAt = text(input.compareAt, 20) ? kopiyky(input.compareAt) : null;
  if (text(input.compareAt, 20) && compareAt === null) errors.push("Стара ціна має бути числом");
  const parsed = (Array.isArray(input.variants) ? input.variants : []).slice(0, 300).map((v) => {
    const color = text(v.color, 60) || null, size = text(v.size, 40) || null;
    const label = [color, size].filter(Boolean).join(" / ") || title || "товар";
    const stock = integer(v.stock);
    const untouched = v.stockWas !== null && v.stockWas !== undefined && String(v.stock) === String(v.stockWas);
    if (!untouched && (stock === null || stock < 0 || stock > 100000)) errors.push(`Залишок має бути цілим числом від 0: ${label}`);
    return { id: integer(v.id), color, size, label, price: kopiyky(v.price), compareAt, stock: untouched ? null : stock, backorder: Boolean(v.backorder), sku: text(v.sku, 80) || null };
  });
  // XL і більші рахуються від менших розмірів (+15%): що б не стояло в їхньому полі, береться розрахована ціна.
  const variants = withPlusSizes(parsed).map(({ label, ...v }) => {
    if (!v.price) errors.push(`Вкажіть ціну: ${label}`);
    return v;
  });
  if (!variants.length) errors.push("Додайте хоча б один розмір або ціну");
  if (new Set(variants.map((v) => `${v.color}|${v.size}`)).size < variants.length) errors.push("Однакові колір і розмір повторюються");
  for (const [key, name] of [["color", "колір"], ["size", "розмір"]]) {
    const set = variants.filter((v) => v[key]).length;
    if (set && set < variants.length) errors.push(`Для частини варіантів не вказано ${name}`);
  }

  const images = (Array.isArray(input.images) ? input.images : []).slice(0, 60).map((i) => ({ url: text(i.url, 1000), alt: text(i.alt, 300), color: text(i.color, 60) || null }));
  if (images.some((i) => !isPhoto(i.url))) errors.push("Одне з фото має неправильну адресу");
  if (new Set(images.map((i) => i.url)).size < images.length) errors.push("Те саме фото додано двічі");

  const d = input.details ?? {}, en = input.english ?? {};
  const lines = (v) => text(v, 2000).split("\n").map((n) => n.trim()).filter(Boolean);
  const rows = (list, a, b) => (Array.isArray(list) ? list : []).slice(0, 30).map((r) => [text(r[a], 100), text(r[b], 300)]).filter(([, value]) => value);
  const number = (v) => { const n = integer(v); return n > 0 && n < 300 ? n : undefined; };
  const model = Object.fromEntries(["height", "bust", "waist", "hips"].map((k) => [k, number(d.model?.[k])]).filter(([, v]) => v));
  if (text(d.model?.size, 10)) model.size = text(d.model.size, 10);
  return {
    errors: distinct(errors),
    value: {
      title, status: input.status, description: textToHtml(text(input.description, 20000)), compareAt,
      seoTitle: text(input.seoTitle, 200) || null, seoDescription: text(input.seoDescription, 500) || null,
      // Порожнє англійське поле зберігаємо як null: сайт візьме автоматичний переклад або український текст.
      english: {
        title: text(en.title, 200) || null, description: textToHtml(text(en.description, 20000)) || null,
        seoTitle: text(en.seoTitle, 200) || null, seoDescription: text(en.seoDescription, 500) || null,
      },
      variants, images, collections: distinct((Array.isArray(input.collections) ? input.collections : []).map(integer).filter(Boolean)),
      details: {
        composition: rows(d.composition, "part", "text").map(([part, value]) => ({ part: part || null, text: value })),
        facts: rows(d.facts, "name", "value").filter(([name]) => name),
        notes: lines(d.notes), ...(text(en.notes, 2000) && { notes_en: lines(en.notes) }),
        model, ...(text(d.care, 300) && { care: text(d.care, 300) }),
      },
    },
  };
}
