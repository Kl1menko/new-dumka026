import { EN, WORDS } from "./en.js";

// Українська на звичайних адресах, англійська на тих самих із /en попереду.
export const langOf = (pathname) =>
  /^\/en(\/|$)/.test(pathname) ? "en" : "uk";
const isShop = (path) =>
  path.startsWith("/") && !/^\/(en|admin|uploads)(\/|$|\?|#)/.test(path);
export function localPath(path, lang) {
  if (lang !== "en" || typeof path !== "string" || !isShop(path)) return path;
  return `/en${/^\/($|[?#])/.test(path) ? path.slice(1) : path}`;
}
export const switchPath = (pathname) =>
  langOf(pathname) === "en"
    ? pathname.replace(/^\/en\/?/, "/")
    : localPath(pathname, "en");

const fill = (text, values) =>
  values ? text.replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all) : text;

function wordByWord(text) {
  const english = WORDS[text.toLowerCase()] ?? text.replace(/[а-яіїєґ'’ʼ-]+/gi, (w) => WORDS[w.toLowerCase()] ?? w);
  return /^[А-ЯІЇЄҐ]/.test(text) ? english[0].toUpperCase() + english.slice(1) : english;
}

// Ключ перекладу — сам український текст. Немає перекладу: показуємо українською, нічого не ламається.
export function translator(lang) {
  const t = (text, values) =>
    text ? fill((lang === "en" && EN[text]) || text, values) : text;
  t.lang = lang;
  // Короткий текст зі складу чи характеристик: «бавовна 95%, еластан 5%», «Довгий».
  t.words = (text) => (lang === "en" ? text.split(", ").map(wordByWord).join(", ") : text);
  return t;
}
export const pageT = (location) => translator(langOf(location.pathname));

const GARMENTS = {
  сукня: "Dress",
  спідниця: "Skirt",
  шорти: "Shorts",
  штани: "Trousers",
  жилет: "Vest",
  жилетка: "Vest",
  піджак: "Jacket",
  "піджак-корсет": "Corset Jacket",
  жакет: "Jacket",
  пальто: "Coat",
  кейп: "Cape",
  топ: "Top",
  "топ-корсет": "Corset Top", "топ-бра": "Bra Top", "спідниця-корсет": "Corset Skirt", сорочка: "Shirt", костюм: "Suit", боді: "Bodysuit", пояс: "Belt", брошка: "Brooch",
  блуза: "Blouse",
  корсет: "Corset",
  баска: "Peplum",
  маніжка: "Dickey",
  "маніжка-баска": "Peplum Dickey",
  комір: "Collar",
  комплект: "Set",
};
const DETAILS = [
  ["з вишивкою та мереживом", "with Embroidery and Lace"],
  ["з вишивкою", "with Embroidery"],
  ["палаццо", "Palazzo"],
];
const garment = (word) => GARMENTS[word.toLowerCase()];

// «Сукня Skarlet» → «Skarlet Dress»: назви моделей і так латинкою, бракує лише виду одягу.
export function englishTitle(title) {
  if (EN[title]) return EN[title];
  if (!/[а-яіїєґ]/i.test(title)) return title;
  // «/» ділить назву на речі, лише якщо далі знову вид одягу, а не друга назва моделі.
  return title
    .split(/\s*\/\s*(?=[а-яіїєґ])/i)
    .map((part) => {
      const groups = [];
      for (const word of part.split(/\s+/)) {
        if (garment(word) || !groups.length) groups.push([]);
        groups.at(-1).push(word);
      }
      return groups
        .map(([first, ...rest]) => {
          if (!garment(first)) return [first, ...rest].join(" ");
          let name = rest.join(" "),
            before = "",
            after = "";
          for (const [uk, en] of DETAILS) {
            if (!name.includes(uk)) continue;
            name = name.replace(uk, "").trim();
            if (en.startsWith("with")) after = ` ${en}`;
            else before = `${en} `;
            break;
          }
          const note = name.match(/\s*\([^)]*\)$/)?.[0] ?? ""; // «Жакет Seam (Gray)» → «Seam Jacket (Gray)»
          return `${name.slice(0, name.length - note.length)} ${before}${garment(first)}${after}${note}`.trim();
        })
        .join(" & ");
    })
    .join(" / ");
}

const filled = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));
const TEXTS = new Set(["text", "button", "lines", "paragraphs", "notes"]); // блоки головної та примітки до ціни
// lines буває і рядками тексту на головній, і товарами в кошику.
const fromDictionary = (v) => {
  if (Array.isArray(v)) return v.map(fromDictionary);
  return typeof v === "string" ? (EN[v] ?? v) : localize(v, "en");
};

// Обходить дані сторінки: поле title бере з title_en, description з description_en і так далі.
// Українській версії поля *_en не потрібні, тож браузеру їх не віддаємо.
export function localize(value, lang) {
  if (Array.isArray(value)) return value.map((v) => localize(v, lang));
  if (
    !value ||
    typeof value !== "object" ||
    Object.getPrototypeOf(value) !== Object.prototype
  )
    return value;
  const out = {};
  for (const [key, v] of Object.entries(value)) {
    if (key.endsWith("_en")) continue;
    if (lang !== "en") out[key] = localize(v, lang);
    else if (filled(value[`${key}_en`])) out[key] = value[`${key}_en`];
    else if (key === "title" && typeof v === "string")
      out[key] = englishTitle(v);
    else if (key.startsWith("seo_")) out[key] = null; // український заголовок англійській сторінці не підходить
    else if (TEXTS.has(key)) out[key] = fromDictionary(v);
    else out[key] = localize(v, lang);
  }
  if (
    lang === "en" &&
    typeof value.title === "string" &&
    out.title !== value.title
  )
    out.title_uk = value.title;
  return out;
}
