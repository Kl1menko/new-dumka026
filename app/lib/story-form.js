// Історія колекції (/pages/<адреса>): перший екран (intro) і блоки під ним. Спільне для браузера, сервера й тестів.
import { isPhoto } from "./product-form.js";

export const STORY_BLOCKS = { chapter: "Розділ", products: "Речі з колекції", closing: "Фінал" };
export const MAX_CHAPTER_IMAGES = 4;
// Адреси, які вже зайняті іншими сторінками.
export const RESERVED_SLUGS = new Set(["home", "stories"]);

export const introOf = () => ({ type: "intro", name: "", season: "", collection: "", image: "", summary: "", text: "" });
export const blockOf = (type) => (type === "chapter" ? { type, title: "", paragraphs: [], images: [] }
  : type === "closing" ? { type, image: "", lines: [] } : { type: "products" });

// Старі записи можуть не мати якихось полів: доповнюємо, щоб форма не падала.
export function normalizeStory(sections) {
  const [first, ...rest] = Array.isArray(sections) ? sections : [];
  const intro = { ...introOf(), ...(first?.type === "intro" ? first : {}) };
  const blocks = (first?.type === "intro" ? rest : sections ?? []).filter((s) => Object.hasOwn(STORY_BLOCKS, s?.type))
    .map((s) => ({ ...blockOf(s.type), ...s }));
  return { intro, blocks };
}

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const list = (v, max, each) => (Array.isArray(v) ? v : []).map((x) => text(x, each)).filter(Boolean).slice(0, max);

// collections — handle наявних колекцій. Повертає { value: sections для бази, title, published, errors }.
export function validateStory(input, collections) {
  const errors = [];
  const title = text(input?.title, 200);
  if (!title) errors.push("Вкажіть заголовок сторінки");
  const i = input?.intro ?? {};
  const intro = {
    type: "intro", name: text(i.name, 120), season: text(i.season, 80), collection: text(i.collection, 200),
    image: text(i.image, 1000), summary: text(i.summary, 600), text: text(i.text, 3000),
  };
  if (!intro.name) errors.push("Перший екран: вкажіть назву колекції");
  if (!intro.image) errors.push("Перший екран: додайте фото");
  if (intro.collection && !collections.includes(intro.collection)) errors.push("Перший екран: такої колекції в каталозі немає");

  const blocks = [];
  for (const [n, b] of (Array.isArray(input?.blocks) ? input.blocks : []).slice(0, 30).entries()) {
    const where = `Блок ${n + 1}`;
    if (b?.type === "chapter") {
      const chapter = { type: "chapter", title: text(b.title, 200), paragraphs: list(b.paragraphs, 20, 3000), images: list(b.images, MAX_CHAPTER_IMAGES, 1000) };
      if (!chapter.title && !chapter.paragraphs.length) errors.push(`${where}: розділ порожній`);
      blocks.push(chapter);
    } else if (b?.type === "closing") {
      const closing = { type: "closing", image: text(b.image, 1000), lines: list(b.lines, 30, 500) };
      if (!closing.lines.length) errors.push(`${where}: у фіналі немає тексту`);
      blocks.push(closing);
    } else if (b?.type === "products") {
      if (blocks.some((x) => x.type === "products")) errors.push("Блок «Речі з колекції» може бути лише один");
      else blocks.push({ type: "products" });
    }
  }
  if (blocks.some((b) => b.type === "products") && !intro.collection) errors.push("«Речі з колекції»: на першому екрані оберіть колекцію");

  const images = [intro.image, ...blocks.flatMap((b) => b.images ?? [b.image])].filter(Boolean);
  if (images.some((url) => !isPhoto(url))) errors.push("Одне з фото має неправильну адресу");
  return { title, published: Boolean(input?.published), sections: [intro, ...blocks], errors: [...new Set(errors)] };
}
