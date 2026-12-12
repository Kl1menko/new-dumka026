// Приводить дані Shopify до ладу: назви опцій, розміри, кольори, опис і структуровані деталі.
import { SIZES } from "../app/lib/format.js";

const OPTION_NAMES = { size: "Розмір", sizes: "Розмір", color: "Колір", colour: "Колір", розмір: "Розмір", колір: "Колір" };
const COLORS = {
  black: "Чорний", white: "Білий", gray: "Сірий", grey: "Сірий", red: "Червоний", blue: "Синій", milky: "Молочний",
  burgundy: "Бордовий", bordo: "Бордовий", "midnight blue": "Темно-синій", olive: "Оливковий", ivory: "Айворі",
  pink: "Рожевий", beige: "Бежевий", "ash blue": "Попелясто-блакитний", "ash gray": "Попелясто-сірий",
  yellow: "Жовтий", crimson: "Малиновий", brown: "Коричневий", striped: "У смужку", green: "Зелений",
  "fog blue": "Сіро-блакитний", "haze blue": "Сіро-блакитний", dusk: "Сіро-блакитний",
};

// «Flame Сode» з кириличною С не знаходить пошук, тож літери-двійники зводимо до абетки слова.
const LAT = "ABCEHIKMOPTXaceiopxy", CYR = "АВСЕНІКМОРТХасеіорху";
export const fixLetters = (text) => text.replace(/\p{L}+/gu, (word) => {
  const latin = word.match(/[a-z]/gi)?.length ?? 0, cyrillic = word.match(/[а-яіїєґ]/gi)?.length ?? 0;
  if (!latin || !cyrillic) return word;
  const [from, to] = latin > cyrillic ? [CYR, LAT] : [LAT, CYR];
  return [...word].map((c) => to[from.indexOf(c)] ?? c).join("");
});

export const cleanTitle = (title) => fixLetters(title).replace(/\s+/g, " ").trim();
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function cleanValue(option, value) {
  if (option === "Розмір") return value.toUpperCase().replace(/^(2XL|XXXL)$/, (s) => (s === "2XL" ? "XXL" : "3XL"));
  if (option !== "Колір") return value;
  let color = value;
  try { color = decodeURIComponent(value); } catch { /* звичайний текст зі знаком % */ }
  color = color.replace(/[-_]/g, (c) => (/[а-яіїєґ]/i.test(color) ? c : " ")).trim().toLowerCase();
  return COLORS[color] ?? capitalize(color);
}

// Колір завжди перед розміром, розміри від найменшого. Порядок кольорів лишається як у Shopify.
export function cleanOptions(options, variants) {
  const names = options.map((n) => OPTION_NAMES[n.toLowerCase()] ?? n);
  const order = names.map((_, i) => i).sort((a, b) => (names[a] === "Розмір") - (names[b] === "Розмір"));
  const size = names.indexOf("Розмір");
  const cleaned = variants.map((v) => ({ ...v, values: v.values.map((x, i) => cleanValue(names[i], x)) }));
  const groups = [...new Set(cleaned.map((v) => v.values.filter((_, i) => i !== size).join("|")))];
  const group = (v) => groups.indexOf(v.values.filter((_, i) => i !== size).join("|"));
  const rank = (v) => (size < 0 ? 0 : SIZES.indexOf(v.values[size]) + 1 || 99);
  return {
    options: order.map((i) => names[i]),
    variants: cleaned.sort((a, b) => group(a) - group(b) || rank(a) - rank(b)).map((v) => ({ ...v, values: order.map((i) => v.values[i]) })),
  };
}

const escape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", ndash: "–", mdash: "—", laquo: "«", raquo: "»", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
  const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
});

// Абзаци з рядками. Жирний шрифт та обгортки з ChatGPT і WooCommerce відкидаємо.
// Результат — звичайний текст (React показує його як текст), тож досить прибрати теги, а блоки перетворити на абзаци.
const toParagraphs = (html) => decode(String(html)
  .replace(/<(script|style|template|textarea|noscript)\b[\s\S]*?<\/\1\s*>/gi, " ")
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/\s+/g, " ")
  .replace(/<br\b[^>]*>/gi, "\n").replace(/<\/?(p|div|section|ul|ol|li|h\d)\b[^>]*>/gi, "\n\n")
  .replace(/<[^>]*>/g, ""))
  .split(/\n[ \n]*\n/)
  .map((p) => p.split("\n").map((l) => fixLetters(l.replace(/[\s ​]+/g, " ").replace(/ ([.,;:!])/g, "$1").trim())).filter(Boolean))
  .filter((p) => p.length);

const PARTS = { екошкіри: "Екошкіра", блузи: "Блуза" };
const FIBRE = /([а-яіїєґ'’ʼ ]+?)\s*[-–—]\s*(\d+)\s*%/gi;

function fibres(line, part) {
  const list = [...line.matchAll(FIBRE)].map(([, name, share]) => `${name.trim().toLowerCase().replace("котон", "бавовна")} ${share}%`);
  if (!list.length) return null;
  const own = line.match(/^([^:%\d]+):/)?.[1].trim();
  return { part: own && !/^склад/i.test(own) ? capitalize(own.toLowerCase()) : part, text: list.join(", ") };
}

// «ВАРТІСТЬ ЖАКЕТУ ВКАЗАНО…» → «Вартість жакету вказано…», назви категорій у лапках лишаються з великої.
const calm = (line) => (line === line.toUpperCase()
  ? capitalize(line.toLowerCase()).replace(/[«“"]([^»”"]+)[»”"]/g, (_, name) => `«${capitalize(name.trim())}»`) : line)
  .replace(/[.!]*$/, ".");

// details: { composition: [{ part, text }], model: { height, bust, waist, hips, size }, care, notes: [], facts: [[назва, значення]] }
export function parseDescription(html) {
  const details = { composition: [], model: {}, notes: [], facts: [] };
  let mode = null, part = null;
  const take = (line) => {
    const composition = line.match(/^СКЛАД(?:\s+([А-ЯІЇЄҐ]+))?\s*(?::|$)/);
    if (composition) {
      mode = "composition";
      part = PARTS[composition[1]?.toLowerCase()] ?? null;
      const found = fibres(line, part);
      if (found) details.composition.push(found);
      return true;
    }
    if (/^ПАРАМЕТРИ МОДЕЛІ/i.test(line)) { mode = "model"; return true; }
    if (/СУХА ХІМЧИСТКА/i.test(line)) { details.care = "Лише суха хімчистка"; return true; }
    if (/^ВАРТІСТЬ .*БЕЗ ВАРТОСТІ|МОЖНА ПРИДБАТИ [ВУ] КАТЕГОРІЇ/.test(line) || /^в примітках до замовлення/i.test(line)) {
      details.notes.push(calm(line));
      return true;
    }
    const length = line.match(/^(Довжина [^–—:-]+?)\s*[-–—:]\s*(\d+\s*см)\.?$/i);
    if (length) { details.facts.push([length[1], length[2]]); return true; }
    if (mode === "composition") {
      const found = fibres(line, part);
      if (found) details.composition.push(found);
      return Boolean(found);
    }
    if (mode === "model") {
      const before = JSON.stringify(details.model);
      for (const [key, name] of [["height", "Зріст"], ["bust", "ОГ"], ["waist", "ОТ"], ["hips", "ОБ"]]) {
        const value = line.match(new RegExp(`${name}\\s*[-–—:]?\\s*(\\d+)`, "i"));
        if (value) details.model[key] = Number(value[1]);
      }
      const size = line.match(/\(([a-z]+)\)/i);
      if (size) details.model.size = size[1].toUpperCase();
      return JSON.stringify(details.model) !== before;
    }
    return false;
  };
  const description = toParagraphs(html).map((p) => p.filter((l) => !take(l))).filter((p) => p.length)
    .map((p) => `<p>${p.map(escape).join("<br>")}</p>`).join("");
  return { description, details };
}

// Довідник Shopify → підпис українською. Шкіру й «синтетику» пропускаємо: у складі всюди екошкіра.
const FACTS = {
  Fabric: ["Тканина", { cotton: "бавовна", satin: "сатин", velvet: "оксамит", mesh: "сітка", tweed: "твід", lace: "мереживо", polyester: "поліестер", viscose: "віскоза", velour: "велюр", organza: "органза", wool: "вовна", "faux-leather": "екошкіра" }],
  Fit: ["Силует", { slim: "приталений", wide: "вільний" }],
  "Dress style": ["Крій", { gown: "вечірня сукня", "a-line": "А-силует", skater: "напівсонце" }],
  "Skirt style": ["Крій", { sheath: "футляр", tailored: "класичний", pleated: "зі складками", pencil: "олівець" }],
  Neckline: ["Виріз", { "v-neck": "V-подібний", square: "квадратний", boat: "човник", round: "круглий", sweetheart: "серце", bardot: "відкриті плечі" }],
  "Sleeve length type": ["Рукав", { long: "довгий", short: "короткий", strapless: "без бретелей", sleeveless: "без рукавів", "spaghetti-strap": "тонкі бретелі" }],
  "Waist rise": ["Посадка", { mid: "середня", high: "висока" }],
  "Skirt/Dress length type": ["Довжина", { maxi: "максі", midi: "міді", mini: "міні", short: "коротка" }],
  "Pants length type": ["Довжина штанів", { long: "повна" }],
  "Top length type": ["Довжина верху", { medium: "середня", long: "подовжена", "crop-top": "укорочена" }],
};

export function parseFacts(row) {
  return Object.entries(FACTS).flatMap(([name, [label, words]]) => {
    const column = Object.keys(row).find((c) => c.startsWith(`${name} (product.metafields`));
    const values = (column ? row[column] : "").split(";").map((v) => words[v.trim()]).filter(Boolean);
    return values.length ? [[label, capitalize(values.join(", "))]] : [];
  });
}
