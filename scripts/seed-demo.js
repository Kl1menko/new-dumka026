// Демо-дані для локальної розробки: назви, ціни й фото з головної nadiyadumka.com.
// Розміри та залишки умовні. Після імпорту CSV ці товари оновляться за handle.
import { getDb } from "../app/lib/db.server.js";
import { migrate } from "../app/lib/migrate.server.js";
import { importProducts } from "./import-shopify.js";

if (process.env.DATABASE_URL && !process.argv.includes("--force")) {
  console.error("DATABASE_URL задано. Демо-дані лише для локальної бази (або додайте --force).");
  process.exit(1);
}

const CDN = "https://www.nadiyadumka.com/cdn/shop/files/";
const MAKY = "колекція-maku-весна-літо-2026";
const GRONO = "fall-winter-2025-26-grono";
const KALYNA = "kolekcziya-kalyna-vesna-lito-2023";
const WINGS = "kolekcziya-vesna-lito-2022-okrylena-ukrayinoyu";
// Добірка умовна: даних про продажі ще немає.
const BEST = ["сукня-skarlet", "sculpture-chantelle", "блуза-field-of-memory", "grono", "noir-chantelle", "сукня-allure", "eternal-sharp-grace", "crimson-grapevine"];
const demo = [
  ["сукня-skarlet", "Сукня Skarlet", 33600, ["85023818-876E-43AF-8C06-CBEAB58DF66E.jpg", "97421C7D-84D1-413A-89D6-DFDB6F6D90BC.jpg", "6678E5E3-6A71-41BA-A10F-25AF8C69CCBF.jpg"], ["dresses", "evening-wears"]],
  ["корсет-poppy-elegance", "Корсет Linea", 11000, ["0D65702D-15F6-4A14-B45E-06F6995D31BB.jpg", "D8B49944-A4DE-4CFE-BF78-C9AE1A20B999.jpg", "C9814965-EE61-4CEB-B82E-EEEB9F951ACA.jpg"], ["корсети"]],
  ["спідниця-velour-poetry", "Спідниця Velour Poetry", 12600, ["06957D28-C2DA-4729-A5F1-9237C1B0434F.jpg", "0AD0A8D5-D6FB-45A9-9403-EE30AFF071D8.jpg", "EF862625-938D-41EB-ADC1-CFEA2331FA5B.jpg"], ["спідниці"]],
  ["noir-chantelle", "Noir Chantelle", 30000, ["7EEFD707-D12B-434A-BEC1-D38AEF0CE217.jpg", "9283A722-AB54-45F0-AA80-0715A24653FD.png"], ["suits", "evening-wears"]],
  ["sculpture-chantelle", "Sculpture Chantelle", 35000, ["0B1D2304-7727-4175-93FF-7CFAE947DE82.png", "247C0FD7-879A-4637-A68A-70B944285964.png", "A6EC451C-FA49-4E4B-A0AB-7EF93F1230F5.png"], ["suits", "evening-wears"]],
  ["eternal-sharp-grace", "Eternal Sharp Grace", 33000, ["DDDD33AA-5BB7-4474-945C-5682D8391CC4.png", "93AD6366-AA4D-4E6E-9A5A-9C507DD1007A.png", "A751EAF4-D8D3-4677-965E-FAD0B7DFB495.png"], ["suits"]],
  ["poppy-flow", "Poppy Flow", 23500, ["590177CD-CC1E-4FF8-9019-5C4CA03CA5BF.png", "04A3750A-7F07-445B-BDB1-11943596C317.png", "46B20D2C-23AD-432E-8B75-A0FB2257CF45.png"], ["suits"]],
  ["сукня-allure", "Сукня Allure", 20000, ["80D6B260-548A-4C0D-A9D5-9C1A24E98A3D.jpg", "04D67DA7-8FCE-49FE-81ED-D221F6456FFD.jpg", "F2753A51-36E8-4E53-9618-A83941D25C2E.jpg"], ["dresses", "evening-wears"], ["Чорний", "Білий"]],
  ["топ-poppy", "Топ Poppy", 9000, ["C5D78B67-34CF-4849-9D4E-60F6B44E6E10.jpg", "6E2C0582-DEF8-4145-BB23-570A865DDC7C.jpg"], ["топи"]],
  ["спідниця-eternal", "Спідниця Eternal", 15000, ["2ED57B80-AEF7-4CE1-A856-BDE5CC68E746.jpg", "6975F847-E24C-4163-9E31-F68C2198D6DD.jpg"], ["спідниці"]],
  ["блуза-field-of-memory", "Корсет Velour Poetry", 18000, ["0A20FC52-3581-40D5-AF2D-66A262ACD726.jpg", "C5D3A82F-1071-4A2C-A7FF-616B51CE9FB2.jpg", "2823AF16-DADA-4A60-93EF-884CDF4158F5.jpg"], ["корсети"]],
  ["спідниця-fiora", "Спідниця Fiora", 14000, ["3B50889F-CE27-4426-BB96-03DA52981C1F.jpg", "05348BAF-6900-4B23-8AE0-A5448676A46D.jpg"], ["спідниці"]],
  ["спідниця-flow", "Спідниця Flow", 14500, ["C6884838-14F6-4172-A300-245BF01D80FD.jpg", "12099B7A-2CA9-4B34-9C59-A27C522D8FAB.jpg"], ["спідниці"]],
];
const grono = [
  ["grono", "GRONO", 50000, ["IMG_1326-scaled_f56aec26-7877-4061-9f10-fba4a5382ac9.jpg", "IMG_4646-scaled.jpg", "IMG_2609-scaled.jpg"], ["suits"]],
  ["red-symphony", "RED SYMPHONY", 15000, ["Hp-56-of-562-scaled.jpg", "Hp-77-of-562-scaled.jpg"], []],
  ["silky-vine", "SILKY VINE", 16500, ["Hp-236-of-562-scaled.jpg", "Hp-216-of-562-scaled.jpg"], []],
  ["ivory-vineyard", "IVORY VINEYARD", 29000, ["img_2542-scaled.jpg", "img_3374-scaled.jpg"], []],
  ["crimson-grapevine", "CRIMSON GRAPEVINE", 34000, ["IMG_2541-scaled.jpg", "IMG_2536-scaled.jpg"], []],
  ["midnight-grapes", "MIDNIGHT GRAPES", 25000, ["IMG_2411-scaled.jpg", "IMG_3148-scaled.jpg"], []],
];
const kalyna = [
  ["noir-elegance", "NOIR ELEGANCE", 15000, ["D0CF3D41-B847-4E60-93EC-14D9F466E99D.jpg", "IMG_5343-scaled_618df48a-257f-40f7-9072-c37c5d490495.jpg"], ["suits"]],
  ["жилет-agnes", "Жилет AGNES", 20000, ["IMG_3935-scaled.jpg", "IMG_3938-scaled.jpg"], ["жилеті"]],
  ["layla", "LAYLA", 15000, ["B0CA7DCC-410D-46C5-A930-B61C1E93B1A5-scaled.jpg", "71757D95-5DC4-4A33-98BD-DE18EB91746C-scaled.jpg"], []],
  ["zhadana", "ZHADANA", 14000, ["12DE64D3-794F-448E-83AB-EB84BBA6FDFB-scaled.jpg", "834A0502-851B-49A1-91D5-F0E212130112-scaled.jpg"], []],
];
const wings = [
  ["luxury-blue", "LUXURY Blue", 19000, ["6N9A8458.jpg", "6N9A8482.jpg"], []],
  ["victoria-white", "VICTORIA White", 22000, ["6113F880-2630-4718-B208-A9EF75385A55-scaled.jpg", "7436FFDF-2512-499F-9DC3-A2BCCFEBB855-scaled.jpg"], ["suits"]],
  ["venecia", "VENECIA", 13500, ["7933A2C2-D0F6-4225-B97D-70F2572D0898-scaled.jpg", "EAA9668C-C26C-4B01-80E1-FE5088B64AC8-scaled.jpg"], []],
  ["sun", "SUN", 15500, ["IMG_5776-scaled.jpg", "IMG_5779-scaled.jpg"], ["suits"]],
  ["verona-white", "VERONA White", 14000, ["3B358F66-3198-413F-9121-A6380E840368-scaled.jpg", "92099AE7-898B-424F-8358-B66CED43EC6E-scaled.jpg"], []],
  ["azure-yellow", "AZURE Yellow", 15500, ["06746226-6353-4DCB-B43A-1C6BCAB39E6D-scaled.jpg", "8128516E-4124-4E6E-9D2A-E3961708EF45-scaled.jpg"], []],
];
const collections = [
  ["bestsellers", "Бестселери"],
  ["suits", "Костюми", "IMG_3283.jpg"], ["dresses", "Сукні", "d_lb_i-132.jpg"],
  ["evening-wears", "Вечірній одяг", "IMG_3246.jpg"], ["спідниці", "Спідниці", "0AD0A8D5-D6FB-45A9-9403-EE30AFF071D8.jpg"],
  ["корсети", "Корсети", "D8B49944-A4DE-4CFE-BF78-C9AE1A20B999.jpg"], ["жилеті", "Жилети", "IMG_3935-scaled.jpg"],
  ["топи", "Топи", "6E2C0582-DEF8-4145-BB23-570A865DDC7C.jpg"],
  [MAKY, "Колекція «Маки» весна-літо 2026", "IMG_4114.jpg"],
  [GRONO, "Колекція «Гроно» осінь-зима 2025/26", "fall-winter-2025.jpg"],
  [KALYNA, "Колекція «Калина» весна-літо 2023"],
  [WINGS, "Колекція «Окрилена Україною» весна-літо 2022", "dumka-spring-summer-2022.webp"],
];
// Щоб замість фото грало відео, додайте слайду поле video: "https://…/file.mp4".
// align — де текст на комп'ютері, align_mobile — на телефоні. tone "dark": фото темне, текст білий.
const slide = (fields) => ({ image_mobile: "", video: "", button: "Переглянути колекцію", tone: "light", align: "center-left",
  tone_mobile: "dark", align_mobile: "bottom", text_en: "", title_en: "", button_en: "", ...fields });
const sections = [
  { type: "hero", slides: [
    slide({ image: `${CDN}IMG_4114.jpg`, image_mobile: `${CDN}4BDD1143-9A08-4839-AF57-1532C70C76A9.jpg`, title: "Весна-літо 2026",
      text: "Нова колекція «Маки»", link: `/collections/${encodeURIComponent(MAKY)}`, align: "top-left" }),
    slide({ image: `${CDN}fall-winter-2025.jpg`, title: "Осінь-зима 2025/26", text: "Колекція «Гроно»",
      link: `/collections/${GRONO}`, tone: "dark", align: "bottom-center" }),
    slide({ image: `${CDN}dumka-spring-summer-2022.webp`, title: "Вечірній одяг", text: "Сукні й костюми з ручною вишивкою",
      button: "Переглянути", link: "/collections/evening-wears", tone: "dark", align: "center-left" }),
  ] },
  { type: "bestsellers", title: "Наші бестселери", collection: "bestsellers" },
  { type: "collection", layout: "split", collection: MAKY, image: `${CDN}4BDD1143-9A08-4839-AF57-1532C70C76A9.jpg`, title: "Маки", text: "Весна-літо 2026" },
  { type: "look", title: "Зберіть образ", look: "velour-poetry" },
  { type: "collection", layout: "wide", collection: GRONO, image: `${CDN}fall-winter-2025.jpg`, title: "Гроно", text: "Осінь-зима 2025/26" },
  { type: "collection", layout: "split-reverse", collection: KALYNA, image: `${CDN}IMG_5343-scaled_618df48a-257f-40f7-9072-c37c5d490495.jpg`, title: "Калина", text: "Весна-літо 2023" },
  { type: "collection", layout: "split", collection: WINGS, image: `${CDN}dumka-spring-summer-2022.webp`, title: "Окрилена Україною", text: "Весна-літо 2022" },
  { type: "collections", title: "Категорії", handles: ["dresses", "suits", "evening-wears", "спідниці", "корсети", "жилеті"] },
  { type: "story", image: `${CDN}photo_2026-04-20_18.44.53.jpg`, title: "Вишивка, що має значення", paragraphs: [
    "DUMKA by Nadiya Dumka — модний бренд, заснований дизайнеркою Надією Думкою у 2020 році у Львові. Вироби оздоблені ручною вишивкою, натхненною українськими орнаментами.",
    "Колекції бренду показують на Ukrainian Fashion Week.",
  ] },
  { type: "showroom", title: "Шоурум у Львові", lines: ["вул. Шпитальна, 1", "«Магнус», 3-й поверх"], button: "Записатися на примірку", link: "/fitting", image: `${CDN}IMG_3380.jpg` },
];

const db = await getDb();
await migrate(db);
const all = [...demo.map((p) => [p, MAKY]), ...grono.map((p) => [p, GRONO]),
  ...kalyna.map((p) => [p, KALYNA]), ...wings.map((p) => [p, WINGS])];
await importProducts(db, all.map(([p]) => p).map(([handle, title, price, images, , colors]) => ({
  handle, title, description: "", type: "", tags: [], status: "active",
  options: colors ? ["Колір", "Розмір"] : ["Розмір"], seoTitle: null, seoDescription: null,
  images: images.map((f, i) => ({ url: CDN + f, alt: title, position: i + 1 })),
  variants: (colors ?? [null]).flatMap((c) => ["XS", "S", "M", "L", "XL"].map((size, i) => ({
    values: c ? [c, size] : [size], sku: null, price: price * 100, compareAt: null,
    stock: [3, 5, 2, 1, 0][i], backorder: false, image: null,
  }))),
})));
for (const [i, [handle, title, image]] of collections.entries()) {
  await db.query(`insert into collections (handle,title,image_url,position,kind) values ($1,$2,$3,$4,$5)
    on conflict (handle) do update set image_url=excluded.image_url, position=excluded.position, kind=excluded.kind`, [handle, title, image ? CDN + image : null, i,
    handle === "bestsellers" ? "hidden" : [MAKY, GRONO, KALYNA, WINGS].includes(handle) ? "season" : "category"]);
}
for (const [i, [[handle, , , , cols], season]] of all.entries()) {
  for (const c of [...cols, season]) {
    await db.query(`insert into collection_products (collection_id, product_id, position)
      select c.id, p.id, $3 from collections c, products p where c.handle=$1 and p.handle=$2
      on conflict do nothing`, [c, handle, i]);
  }
}
for (const [i, handle] of BEST.entries()) {
  await db.query(`insert into collection_products (collection_id, product_id, position)
    select c.id, p.id, $2 from collections c, products p where c.handle='bestsellers' and p.handle=$1
    on conflict do nothing`, [handle, i]);
}
await db.query(`insert into looks (handle,title,image_url) values ('velour-poetry','Velour Poetry',$1) on conflict (handle) do nothing`,
  [`${CDN}06957D28-C2DA-4729-A5F1-9237C1B0434F.jpg`]);
for (const [i, [handle, image]] of [["блуза-field-of-memory", "0A20FC52-3581-40D5-AF2D-66A262ACD726.jpg"], ["спідниця-velour-poetry", "0AD0A8D5-D6FB-45A9-9403-EE30AFF071D8.jpg"]].entries()) {
  await db.query(`insert into look_items (look_id,product_id,image_url,position)
    select l.id, p.id, $2, $3 from looks l, products p where l.handle='velour-poetry' and p.handle=$1
    on conflict do nothing`, [handle, CDN + image, i]);
}
await db.query(`insert into pages (slug,title,sections) values ('home','Головна',$1::jsonb)
  on conflict (slug) do update set sections=excluded.sections`, [JSON.stringify(sections)]);
await db.close();
console.log("Демо-дані готові");
