import { parsePoint } from "./map.js";
import { isPhoto } from "./product-form.js";

// Головна — це список блоків у pages.sections. Тут спільне для сайту й адмінки.
// Усі блоки редагуються в адмінці.

export const MAX_SLIDES = 6;
export const X = { left: "ліворуч", center: "по центру", right: "праворуч" };
export const Y = { top: "Вгорі", center: "По центру", bottom: "Внизу" };
export const ALIGNS = Object.keys(Y).flatMap((y) => Object.keys(X).map((x) => `${y}-${x}`));
// tone — яке саме фото: на темному текст білий, на світлому темний.
export const TONES = { light: "Темний текст", dark: "Білий текст" };
export const LAYOUTS = { split: "Фото ліворуч", "split-reverse": "Фото праворуч", wide: "На всю ширину" };
export const SECTION_NAMES = {
  hero: "Слайдер на першому екрані", bestsellers: "Добірка товарів", collection: "Банер колекції",
  look: "Образ", collections: "Категорії", story: "Про бренд", showroom: "Шоурум", press: "Медіа про нас",
};
export const MAX_PRESS = 12;
// Логотип видання: завантажений в адмінці або один із тих, що лежать у public/press.
export const isLogo = (v) => isPhoto(v) || /^\/press\/[\w.-]+\.(jpg|jpeg|png|webp|svg)$/.test(v);
export const pressItemOf = (x = {}) => ({ logo: "", name: "", title: "", title_en: "", url: "", ...x });

export const alignName = (align) => {
  const [y, x] = align.split("-");
  return y === "center" && x === "center" ? "По центру" : `${Y[y]} ${X[x]}`;
};

export const slideOf = (s = {}) => ({
  image: "", image_mobile: "", video: "", text: "", title: "", button: "Переглянути колекцію", link: "/collections/all",
  tone: "light", align: "center-left", tone_mobile: "dark", align_mobile: "bottom",
  text_en: "", title_en: "", button_en: "", ...s,
});

// Старі банери не мали цих полів: на всю ширину текст був білим унизу, у половинці по центру ліворуч.
// Одне відео на банер; video_desk / video_phone — на яких екранах його показувати (галочки в адмінці).
// Відео без галочок (старі записи) показуємо скрізь.
export const bannerOf = (s = {}) => ({
  type: "collection", layout: "split", collection: "", image: "", image_mobile: "", video: "", text: "", title: "",
  align: s.layout === "wide" ? "bottom-left" : "center-left", tone: "dark", align_mobile: "bottom",
  text_en: "", title_en: "", ...s,
  video_desk: s.video_desk ?? true,
  video_phone: s.video_phone ?? true,
});

// Шоурум у «Магнусі», вул. Шпитальна, 1. Старі блоки шоуруму не мали карти, тепер показуємо її одразу.
export const SHOWROOM_POINT = "49.84428, 24.02405";

// Hero до міграції 0007 був одним слайдом без slides: показуємо його так, як він виглядав.
const legacyHero = ({ type, ...s }) => [{ align: "top-left", ...s }];
export const normalizeSection = (s) =>
  s.type === "hero" ? { type: "hero", slides: (s.slides ?? legacyHero(s)).map(slideOf) } : s.type === "collection" ? bannerOf(s)
    : s.type === "showroom" && s.map === undefined ? { ...s, map: SHOWROOM_POINT } : s;

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
// Свої сторінки (/collections/…) або повна https-адреса. javascript: та інше відкидаємо.
export const isLink = (v) => /^\/(?!\/)[^\s"'<>\\]*$/.test(v) || /^https:\/\/[^\s"'<>\\]+$/.test(v);
const lines = (v, count, max) => (Array.isArray(v) ? v : []).map((x) => text(x, max)).filter(Boolean).slice(0, count);
// Своє відео з адмінки (/uploads/<id>.mp4) або повна https-адреса.
const isVideo = (v) => /^\/uploads\/[0-9a-f-]{36}\.mp4$/.test(v) || /^https:\/\/[^\s"'<>\\]+$/.test(v);

// Однаковий запис для однакових об'єктів, хоч би в якому порядку йшли ключі.
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));

function media(s, name, errors) {
  const out = { image: text(s.image, 1000), image_mobile: text(s.image_mobile, 1000), video: text(s.video, 1000) };
  if (!out.image) errors.push(`${name}: додайте фото`);
  else if (!isPhoto(out.image)) errors.push(`${name}: неправильна адреса фото`);
  if (out.image_mobile && !isPhoto(out.image_mobile)) errors.push(`${name}: неправильна адреса фото для телефона`);
  if (out.video && !isVideo(out.video)) errors.push(`${name}: неправильна адреса відео`);
  return out;
}

// current — те, що зараз у базі: блоки без редактора приймаємо лише такими, як там.
// looks — handle активних образів; null, коли перевіряти нема з чим.
export function validateHome(input, current, handles, looks = null) {
  const errors = [];
  const list = Array.isArray(input) ? input.slice(0, 40) : [];
  const known = new Set((current ?? []).map(canon));
  const value = list.map((s, i) => {
    if (s?.type === "hero") {
      if (i !== 0) errors.push("Слайдер має стояти першим");
      const slides = (Array.isArray(s.slides) ? s.slides : []).slice(0, MAX_SLIDES).map((x, j) => {
        const name = `Слайд ${j + 1}`;
        const slide = {
          ...media(x, name, errors),
          text: text(x.text, 200), title: text(x.title, 120), button: text(x.button, 40), link: text(x.link, 500),
          tone: pick(x.tone, Object.keys(TONES), "light"), align: pick(x.align, ALIGNS, "center-left"),
          tone_mobile: pick(x.tone_mobile, Object.keys(TONES), "dark"), align_mobile: pick(x.align_mobile, Object.keys(Y), "bottom"),
          text_en: text(x.text_en, 200), title_en: text(x.title_en, 120), button_en: text(x.button_en, 40),
        };
        if (!slide.title) errors.push(`${name}: вкажіть заголовок`);
        if (slide.button && !isLink(slide.link)) errors.push(`${name}: кнопка веде на неправильну адресу`);
        return slide;
      });
      if (!slides.length) errors.push("У слайдері має бути хоча б один слайд");
      return { type: "hero", slides };
    }
    if (s?.type === "collection") {
      const name = `Банер ${text(s.title, 40) || i + 1}`;
      const banner = {
        type: "collection", layout: pick(s.layout, Object.keys(LAYOUTS), "split"), collection: text(s.collection, 200),
        ...media(s, name, errors), video_desk: s.video_desk !== false, video_phone: s.video_phone !== false,
        text: text(s.text, 200), title: text(s.title, 120),
        align: pick(s.align, ALIGNS, "center-left"), tone: pick(s.tone, Object.keys(TONES), "dark"),
        align_mobile: pick(s.align_mobile, Object.keys(Y), "bottom"),
        text_en: text(s.text_en, 200), title_en: text(s.title_en, 120),
      };
      if (!banner.title) errors.push(`${name}: вкажіть заголовок`);
      if (!handles.includes(banner.collection)) errors.push(`${name}: оберіть колекцію`);
      return banner;
    }
    if (s?.type === "bestsellers") {
      const block = { type: "bestsellers", title: text(s.title, 120), title_en: text(s.title_en, 120), collection: text(s.collection, 200) };
      if (!block.title) errors.push("Добірка товарів: вкажіть заголовок");
      if (!handles.includes(block.collection)) errors.push(`Добірка «${block.title}»: оберіть, звідки брати товари`);
      return block;
    }
    if (s?.type === "look") {
      const block = { type: "look", title: text(s.title, 120), title_en: text(s.title_en, 120), look: text(s.look, 200) };
      if (!block.title) errors.push("Образ: вкажіть заголовок");
      if (looks && !looks.includes(block.look)) errors.push("Образ: оберіть образ");
      return block;
    }
    if (s?.type === "collections") {
      const block = { type: "collections", title: text(s.title, 120), title_en: text(s.title_en, 120),
        handles: [...new Set(lines(s.handles, 24, 200))].filter((h) => handles.includes(h)) };
      if (!block.title) errors.push("Категорії: вкажіть заголовок");
      if (!block.handles.length) errors.push("Категорії: оберіть хоча б одну");
      return block;
    }
    if (s?.type === "story") {
      const block = { type: "story", title: text(s.title, 120), title_en: text(s.title_en, 120), image: text(s.image, 1000),
        paragraphs: lines(s.paragraphs, 12, 2000), paragraphs_en: lines(s.paragraphs_en, 12, 2000) };
      if (!block.title) errors.push("Про бренд: вкажіть заголовок");
      if (!block.image || !isPhoto(block.image)) errors.push("Про бренд: додайте фото");
      return block;
    }
    if (s?.type === "showroom") {
      const block = { type: "showroom", title: text(s.title, 120), title_en: text(s.title_en, 120), image: text(s.image, 1000),
        lines: lines(s.lines, 8, 200), lines_en: lines(s.lines_en, 8, 200),
        button: text(s.button, 40), button_en: text(s.button_en, 40), link: text(s.link, 500), map: text(s.map, 60) };
      if (block.map && !parsePoint(block.map)) errors.push("Шоурум: координати мають бути як «49.84428, 24.02405»");
      if (!block.title) errors.push("Шоурум: вкажіть заголовок");
      if (!block.image || !isPhoto(block.image)) errors.push("Шоурум: додайте фото");
      if (block.button && !isLink(block.link)) errors.push("Шоурум: кнопка веде на неправильну адресу");
      return block;
    }
    if (s?.type === "press") {
      const items = (Array.isArray(s.items) ? s.items : []).slice(0, MAX_PRESS).map((x, j) => {
        const item = { logo: text(x?.logo, 1000), name: text(x?.name, 80), title: text(x?.title, 200), title_en: text(x?.title_en, 200), url: text(x?.url, 1000) };
        const label = `Медіа «${item.name || j + 1}»`;
        if (!item.logo || !isLogo(item.logo)) errors.push(`${label}: додайте логотип`);
        if (!item.name) errors.push(`${label}: вкажіть назву видання`);
        if (!item.title) errors.push(`${label}: вкажіть заголовок статті`);
        // Деякі видання досі без https (fashionweek.ua), тож приймаємо й http.
        if (!/^https?:\/\/[^\s"'<>\\]+$/.test(item.url)) errors.push(`${label}: посилання на статтю має починатися з https:// або http://`);
        return item;
      });
      const block = { type: "press", title: text(s.title, 120), title_en: text(s.title_en, 120), items };
      if (!block.title) errors.push("Медіа про нас: вкажіть заголовок");
      if (!items.length) errors.push("Медіа про нас: додайте хоча б одну статтю");
      return block;
    }
    if (!s || !known.has(canon(s))) errors.push(`Блок ${i + 1} не вдалося розпізнати. Оновіть сторінку.`);
    return s;
  });
  return { value, errors: [...new Set(errors)] };
}
