import assert from "node:assert/strict";
import test from "node:test";
import { pageNumbers, parseFilters, withFilter } from "../app/lib/filters.js";
import { fixLayout, searchTerms } from "../app/lib/search.js";
import { validateFitting } from "../app/lib/fitting.js";
import { findSeries } from "../app/lib/series.js";
import { findSize } from "../app/lib/sizes.js";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
const { getDb } = await import("../app/lib/db.server.js");
const { migrate } = await import("../app/lib/migrate.server.js");
const { parseShopifyCsv, importProducts } = await import("../scripts/import-shopify.js");
const { addAll, addItem, parseCart } = await import("../app/lib/cart.js");

const OLD = `Handle,Title,Body (HTML),Tags,Published,Option1 Name,Option1 Value,Variant Inventory Qty,Variant Inventory Policy,Variant Price,Variant Compare At Price,Image Src,Image Position,Status
сукня,Сукня,"<p>Опис<script>x()</script></p>","a, b",true,Розмір,XS,2,deny,20000.00,25000.00,https://x/1.jpg,1,active
сукня,,,,,,S,0,deny,20000.00,,https://x/2.jpg,2,
сукня,,,,,,,,,,,https://x/3.jpg,3,
брошка,Брошка,,,false,Title,Default Title,1,continue,99.99,,,,active`;

test("старий формат: варіанти, фото, статус", () => {
  const [dress, pin] = parseShopifyCsv(OLD);
  assert.deepEqual(dress.variants.map((v) => v.values), [["XS"], ["S"]]);
  assert.equal(dress.variants[0].price, 2000000);
  assert.equal(dress.images.length, 3);
  assert.equal(dress.description, "<p>Опис</p>");
  assert.deepEqual(pin.options, []);
  assert.equal(pin.status, "draft");
  assert.equal(pin.variants[0].price, 9999);
  assert.equal(pin.variants[0].backorder, true);
});

test("новий формат заголовків", () => {
  const [p] = parseShopifyCsv(`Title,URL handle,Status,Option1 name,Option1 value,Price,Inventory quantity,Product image URL
Топ,top,Active,Розмір,M,9000,3,https://x/t.jpg`);
  assert.equal(p.status, "active");
  assert.equal(p.variants[0].stock, 3);
  assert.equal(p.images.length, 1);
});

test("повторний імпорт не дублює дані", async () => {
  const db = await getDb();
  await migrate(db);
  await importProducts(db, parseShopifyCsv(OLD));
  await importProducts(db, parseShopifyCsv(OLD));
  const [n] = await db.query(`select (select count(*)::int from products) p,
    (select count(*)::int from variants) v, (select count(*)::int from product_images) i`);
  assert.deepEqual(n, { p: 2, v: 3, i: 3 });
  const { getProducts } = await import("../app/lib/catalog.server.js");
  const find = async (q) => (await getProducts({ search: searchTerms(q) })).products.map((p) => p.handle);
  await db.query("update variants set option_values=array['XS Чорний'] where option_values=array['XS']");
  assert.deepEqual(await find("СУКНІ чорна"), ["сукня"]);
  assert.deepEqual(await find("сукня зелена"), []);
  assert.deepEqual(await find("100%_"), []);

  await db.query("update products set options=array['Колір','Розмір'] where handle='сукня'");
  await db.query(`update variants set option_values=case when stock>0 then array['Чорний','XS'] else array['Білий','S'] end
    where product_id=(select id from products where handle='сукня')`);
  const { getFacets } = await import("../app/lib/catalog.server.js");
  assert.deepEqual(await getFacets(null), { sizes: ["XS"], colors: ["Чорний"], seasons: [] });
  const total = async (q) => (await getProducts(parseFilters(new URLSearchParams(q)))).total;
  assert.equal(await total(""), 1);
  assert.equal(await total("size=XS&size=S"), 1);
  assert.equal(await total("size=S"), 0); // S розпродано
  assert.equal(await total("size=XS&color=Білий"), 0); // такого поєднання немає
  assert.equal(await total("size=XS&color=Чорний&price=15000-25000"), 1);
  assert.equal(await total("price=25000-"), 0);
  await db.query("insert into collections (handle,title,kind) values ('maky','Маки','season'),('grono','Гроно','season')");
  await db.query("insert into collection_products (collection_id,product_id) select c.id, p.id from collections c, products p where c.handle='maky' and p.handle='сукня'");
  assert.deepEqual((await getFacets(null)).seasons, [{ handle: "maky", title: "Маки", title_en: null }]); // порожню не показуємо
  assert.equal(await total("season=maky&season=grono"), 1);
  assert.equal(await total("season=grono"), 0);
  await db.close();
});

test("кошик: додавання, обмеження залишком, сміття в cookie", () => {
  let cart = addItem([], 5, 1, 2);
  cart = addItem(cart, 5, 3, 2);
  assert.deepEqual(cart, [{ v: 5, q: 2 }]);
  assert.deepEqual(parseCart([{ v: "x", q: 1 }, { v: 1, q: -2 }, null, { v: 7, q: 1 }]), [{ v: 7, q: 1 }]);
  assert.deepEqual(parseCart("bad"), []);
});

test("образ додається повністю або ніяк", () => {
  const max = new Map([[1, 2], [2, 1]]);
  const cart = addAll([{ v: 1, q: 1 }], [1, 2], max);
  assert.deepEqual(cart, [{ v: 1, q: 2 }, { v: 2, q: 1 }]);
  assert.equal(addAll(cart, [1, 2], max), null);
  assert.equal(addAll([], [1, 99], max), null);
});

test("заявка на примірку: перевірка полів", () => {
  const ok = { name: " Оля ", phone: "+38 (067) 123-45-67", date: "2026-12-20", note: "" };
  assert.deepEqual(validateFitting(ok, "2026-12-11"), { errors: {}, value: { name: "Оля", phone: "+380671234567", date: "2026-12-20", note: "" } });
  const bad = validateFitting({ name: "", phone: "123", date: "2026-12-10" }, "2026-12-11");
  assert.deepEqual(Object.keys(bad.errors), ["name", "phone", "date"]);
  assert.ok(validateFitting({ ...ok, date: "2026-02-31" }, "2026-01-01").errors.date);
});

test("пошук: закінчення й розкладка", () => {
  assert.deepEqual(searchTerms("  Чорна СУКНЯ, poppy топ "), ["чорн", "сукн", "poppy", "топ"]);
  assert.deepEqual(searchTerms("«» ,"), []);
  assert.equal(fixLayout("ceryz"), "сукня");
});

test("фільтри: адреса сторінки", () => {
  let q = withFilter(new URLSearchParams("page=3&sort=new"), "size", "S", { multiple: true });
  q = withFilter(q, "size", "M", { multiple: true });
  assert.equal(q.toString(), "sort=new&size=S&size=M");
  assert.equal(withFilter(q, "size", "S", { multiple: true }).toString(), "sort=new&size=M");
  assert.equal(withFilter(q, "sort", "").has("sort"), false);
  const bad = parseFilters(new URLSearchParams("price=abc&sort=constructor&page=-5"));
  assert.deepEqual([bad.price, bad.sort, bad.page, bad.priceMin], ["", "", 1, null]);
});

test("реальні дані Shopify: опції, опис, склад, залишок без обліку", () => {
  const [p] = parseShopifyCsv(`Handle,Title,Body (HTML),Option1 Name,Option1 Value,Option2 Name,Option2 Value,Variant Inventory Tracker,Variant Inventory Qty,Variant Inventory Policy,Variant Price,Status,Gift Card,Neckline (product.metafields.shopify.neckline)
x,Жакет  Flame Сode,"<div><p>Жакет <strong>Твід</strong> &amp; шовк.</p><p></p><p>ВАРТІСТЬ ЖАКЕТУ ВКАЗАНО БЕЗ ВАРТОСТІ КОМІРА</p><p><strong>СКЛАД<br></strong><strong>Твід</strong>: бавовна-100%<br>котон – 95%; еластан – 5%</p><p>ПАРАМЕТРИ МОДЕЛІ<br>Зріст – 175 см<br>ОГ-88, ОТ-68, Об-94 (s)</p><p>ЛИШЕ СУХА ХІМЧИСТКА!</p></div>",Size,2xl,Color,Midnight Blue,,0,deny,100,active,false,v-neck
x,,,,xs,,Midnight Blue,shopify,0,deny,100,,,
g,Сертифікат,,Denominations,"1000",,,,0,deny,1000,active,true,
test,Test test,,Title,Default Title,,,shopify,1,deny,5,active,false,`);
  assert.equal(p.title, "Жакет Flame Code");
  assert.deepEqual(p.options, ["Колір", "Розмір"]);
  assert.deepEqual(p.variants.map((v) => [v.values, v.backorder]), [[["Темно-синій", "XS"], false], [["Темно-синій", "XXL"], true]]);
  assert.equal(p.description, "<p>Жакет Твід &amp; шовк.</p>");
  assert.deepEqual(p.details, {
    composition: [{ part: "Твід", text: "бавовна 100%" }, { part: null, text: "бавовна 95%, еластан 5%" }],
    model: { height: 175, bust: 88, waist: 68, hips: 94, size: "S" },
    notes: ["Вартість жакету вказано без вартості коміра."],
    facts: [["Виріз", "V-подібний"]],
    care: "Лише суха хімчистка",
  });
});

test("серія: комплект і його речі знаходяться за назвою", () => {
  const all = ["Dust Bloom", "Піджак Dust Bloom", "Штани Dust Bloom", "Royal Queen", "Топ Queen", "Спідниця Royal", "Спідниця Grace", "Vine Grace"]
    .map((title, id) => ({ id, title }));
  const series = (title) => findSeries(all.find((p) => p.title === title), all).map((p) => p.title);
  assert.deepEqual(series("Dust Bloom"), ["Піджак Dust Bloom", "Штани Dust Bloom"]);
  assert.deepEqual(series("Штани Dust Bloom"), ["Dust Bloom", "Піджак Dust Bloom"]);
  assert.deepEqual(series("Royal Queen"), ["Топ Queen", "Спідниця Royal"]);
  assert.deepEqual(series("Vine Grace"), []);
});

test("підбір розміру за мірками", () => {
  assert.equal(findSize({}), null);
  assert.deepEqual(findSize({ bust: "88", waist: "70", hips: "92" }), { size: "S", mixed: false });
  assert.deepEqual(findSize({ waist: "60" }), { size: "XS", mixed: false });
  assert.deepEqual(findSize({ bust: "88", hips: "99" }), { size: "L", mixed: true });
  assert.deepEqual(findSize({ bust: "120" }), { size: null, mixed: false });
});

test("номери сторінок", () => {
  assert.deepEqual(pageNumbers(1, 2), [1, 2]);
  assert.deepEqual(pageNumbers(1, 12), [1, 2, null, 12]);
  assert.deepEqual(pageNumbers(6, 12), [1, null, 5, 6, 7, null, 12]);
  assert.deepEqual(pageNumbers(4, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageNumbers(12, 12), [1, null, 11, 12]);
});
