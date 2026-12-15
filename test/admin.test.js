import assert from "node:assert/strict";
import test from "node:test";
import { addOption, addVariant, htmlToText, removeOption, slugify, textToHtml, validateProduct } from "../app/lib/product-form.js";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
const { getDb } = await import("../app/lib/db.server.js");
const { getProductForm, listProducts, saveProduct } = await import("../app/lib/admin-products.server.js");
const auth = await import("../app/lib/admin-auth.server.js");
const { imageType } = await import("../app/lib/uploads.server.js");
const { getHomeForm, saveHome } = await import("../app/lib/admin-pages.server.js");
const { normalizeSection, slideOf, validateHome } = await import("../app/lib/home.js");
const { importProducts } = await import("../scripts/import-shopify.js");

const v = (color, size, more) => ({ id: null, color, size, price: "100", stock: "1", stockWas: null, backorder: false, sku: "", ...more });

test("опис: текст ↔ HTML без втрат і без чужих тегів", () => {
  const html = "<p>А &amp; Б<br>другий</p><p>3 &lt; 5</p>";
  assert.equal(textToHtml(htmlToText(html)), html);
  assert.equal(textToHtml("<script>x</script>"), "<p>&lt;script&gt;x&lt;/script&gt;</p>");
  assert.equal(slugify("Сукня «Їжачок» Dust Bloom"), "suknia-izhachok-dust-bloom");
});

test("варіанти: додавання й прибирання кольорів і розмірів", () => {
  let list = addOption([v(null, null)], "size", "S");
  assert.deepEqual(list.map((x) => [x.color, x.size]), [[null, "S"]]);
  list = addOption(addOption(list, "size", "M"), "color", "Чорний");
  assert.deepEqual(list.map((x) => [x.color, x.size]), [["Чорний", "S"], ["Чорний", "M"]]);
  list = addOption(list, "color", "Білий");
  assert.equal(list.length, 4);
  assert.equal(list[3].price, "100");
  assert.equal(list[3].stock, "0");
  assert.equal(removeOption(list, "color", "Білий").length, 2);
  assert.deepEqual(removeOption(list.slice(0, 2), "color", "Чорний").map((x) => x.color), [null, null]);
  assert.equal(addVariant(list, "Білий", "M").length, 4);
});

test("перевірка форми товару", () => {
  const form = { title: "Топ", status: "active", variants: [v(null, "S", { price: "12 500,50" })], images: [{ url: "javascript:alert(1)" }] };
  assert.equal(validateProduct(form).value.variants[0].price, 1250050);
  assert.deepEqual(validateProduct(form).errors, ["Одне з фото має неправильну адресу"]);
  const bad = validateProduct({ title: "", status: "x", variants: [v(null, "S", { price: "" }), v(null, "S", { stock: "-1" })] }).errors;
  assert.equal(bad.length, 5);
});

test("збереження: створення, правка, залишок, конфлікт, імпорт", async () => {
  const db = await getDb();
  const save = (id, form, version) => saveProduct(id, validateProduct(form).value, version);
  const { id } = await save(null, { title: "Топ Тест", status: "active", variants: [v("Білий", "S"), v("Чорний", "S")],
    images: [{ url: "/uploads/a.jpg", color: "Чорний" }, { url: "/uploads/b.jpg" }] });
  let data = await getProductForm(id);
  assert.equal(data.handle, "top-test");
  assert.equal(data.form.images[0].color, "Чорний");
  const ids = data.form.variants.map((x) => x.id);

  // Міняємо кольори місцями, а тим часом одну річ купили.
  await db.query("update variants set stock=0 where id=$1", [ids[0]]);
  data.form.variants[0].color = "Чорний";
  data.form.variants[1].color = "Білий";
  data.form.variants[1].stock = "7";
  assert.deepEqual(await save(id, data.form, data.version), { id });
  const rows = await db.query("select id::int, option_values, stock from variants order by id");
  assert.deepEqual(rows, [{ id: ids[0], option_values: ["Чорний", "S"], stock: 0 }, { id: ids[1], option_values: ["Білий", "S"], stock: 7 }]);

  assert.match((await save(id, data.form, data.version)).error, /іншій вкладці/);
  const second = await save(null, { title: "Топ Тест", status: "draft", variants: [v(null, null)] });
  assert.equal((await getProductForm(second.id)).handle, "top-test-2");

  const product = { handle: "top-test", title: "З файлу", description: "", type: "", tags: [], status: "active", options: [], variants: [], images: [] };
  assert.deepEqual(await importProducts(db, [product]), { imported: 0, skipped: 1 });
  const list = await listProducts({ search: "ТОП", status: "draft" });
  assert.deepEqual([list.rows.length, list.total, list.counts[""]], [1, 1, 2]);
});

test("вхід: перший акаунт, пароль, сесія, вихід, ліміт спроб", async () => {
  assert.equal(await auth.canSetUp(), true);
  const id = await auth.createFirstAdmin(" Me@Dumka.ua ", "dovhyi-parol");
  assert.equal(await auth.createFirstAdmin("other@dumka.ua", "dovhyi-parol"), null);
  assert.equal(await auth.canSetUp(), false);
  assert.equal((await auth.login("me@dumka.ua", "dovhyi-parol")).id, id);
  const request = (cookie) => new Request("http://x/admin/products", { headers: { Cookie: cookie } });
  const session = (await auth.startSession(id)).split(";")[0];
  assert.equal((await auth.requireAdmin(request(session))).email, "me@dumka.ua");
  await auth.endSession(request(session));
  await assert.rejects(auth.requireAdmin(request(session)), (r) => r.status === 302 && r.headers.get("Location").startsWith("/admin/login"));
  for (let i = 0; i < 5; i++) assert.match((await auth.login("me@dumka.ua", "ні")).error, /Неправильна/);
  assert.match((await auth.login("me@dumka.ua", "dovhyi-parol")).error, /Забагато/);
});

test("тип фото визначається за вмістом", () => {
  assert.equal(imageType(Buffer.from("ffd8ffe000104a46", "hex")), "jpg");
  assert.equal(imageType(Buffer.from("<svg onload=x>")), null);
});

test("головна: перевірка слайдів і банерів", () => {
  const story = { type: "promo", title: "Блок без редактора", items: [1, 2] };
  const hero = { type: "hero", slides: [slideOf({ image: "/uploads/a.jpg", title: "Маки", align: "bottom-right", align_mobile: "top" })] };
  const banner = { type: "collection", layout: "wide", collection: "suits", image: "https://cdn.x/b.jpg", title: "Костюми", align: "nowhere" };
  const { value, errors } = validateHome([hero, banner, story], [story], ["suits"]);
  assert.deepEqual(errors, []);
  assert.equal(value[0].slides[0].align, "bottom-right");
  assert.equal(value[1].align, "center-left"); // невідоме місце стає типовим
  assert.deepEqual(value[2], story);

  const bad = validateHome([
    story,
    { type: "hero", slides: [{ image: "javascript:alert(1)", title: "", button: "Купити", link: "javascript:alert(1)" }] },
    { ...story, title: "Підмінений" },
  ], [story], []).errors;
  assert.deepEqual(bad, [
    "Слайдер має стояти першим", "Слайд 1: неправильна адреса фото", "Слайд 1: вкажіть заголовок",
    "Слайд 1: кнопка веде на неправильну адресу", "Блок 3 не вдалося розпізнати. Оновіть сторінку.",
  ]);
  assert.deepEqual(validateHome([{ type: "hero", slides: [] }], [], []).errors, ["У слайдері має бути хоча б один слайд"]);
});

test("головна: добірка, категорії, образ, про бренд і шоурум", () => {
  const input = [
    { type: "bestsellers", title: " Бестселери ", collection: "bestsellers", extra: "x" },
    { type: "collections", title: "Категорії", handles: ["suits", "suits", "nope", "dresses"] },
    { type: "look", title: "Образ", look: "velour" },
    { type: "story", title: "Про бренд", image: "/uploads/s.jpg", paragraphs: ["Перший", " ", "Другий"], paragraphs_en: [] },
    { type: "showroom", title: "Шоурум", image: "/uploads/r.jpg", lines: ["вул. Шпитальна, 1"], button: "Записатися", link: "/fitting" },
  ];
  const { value, errors } = validateHome(input, [], ["bestsellers", "suits", "dresses"], ["velour"]);
  assert.deepEqual(errors, []);
  assert.deepEqual(value[0], { type: "bestsellers", title: "Бестселери", title_en: "", collection: "bestsellers" });
  assert.deepEqual(value[1].handles, ["suits", "dresses"]);
  assert.deepEqual(value[3].paragraphs, ["Перший", "Другий"]);

  const bad = validateHome([
    { type: "bestsellers", title: "Нове", collection: "nope" },
    { type: "showroom", title: "Шоурум", image: "", button: "Йти", link: "javascript:alert(1)" },
    { type: "look", title: "Образ", look: "gone" },
  ], [], ["suits"], ["velour"]).errors;
  assert.deepEqual(bad, ["Добірка «Нове»: оберіть, звідки брати товари", "Шоурум: додайте фото",
    "Шоурум: кнопка веде на неправильну адресу", "Образ: оберіть образ"]);
});

test("головна: старий hero стає слайдом, збереження й конфлікт", async () => {
  const db = await getDb();
  await db.query("insert into collections (handle, title) values ('maky', 'Маки') on conflict do nothing");
  await db.query(`insert into pages (slug, title, sections) values ('home', 'Головна', $1::jsonb)
    on conflict (slug) do update set sections=excluded.sections`, [JSON.stringify([{ type: "hero", image: "/uploads/h.jpg", title: "Старий" }])]);
  // Те саме робить міграція 0007 з даними, що вже лежать у базі.
  await db.exec((await import("node:fs")).readFileSync("db/migrations/0007_hero_slides.sql", "utf8"));
  let form = await getHomeForm();
  assert.equal(form.sections[0].slides[0].title, "Старий");
  assert.equal(form.sections[0].slides[0].align, "top-left");
  assert.equal(form.sections[0].slides[0].tone_mobile, "dark");

  const sections = [{ ...form.sections[0], slides: [...form.sections[0].slides, slideOf({ image: "/uploads/b.jpg", title: "Другий" })] },
    normalizeSection({ type: "collection", layout: "split", collection: "maky", image: "/uploads/c.jpg", title: "Маки" })];
  assert.ok((await saveHome(sections, form.version)).version);
  assert.match((await saveHome(sections, form.version)).errors[0], /іншій вкладці/);
  form = await getHomeForm();
  assert.deepEqual(form.sections[0].slides.map((x) => x.title), ["Старий", "Другий"]);
  assert.equal(form.sections[1].collection, "maky");

  // Товари добірки зберігаються разом зі сторінкою, у вибраному порядку.
  await db.query("insert into collections (handle, title, kind) values ('bestsellers', 'Бестселери', 'hidden') on conflict do nothing");
  const ids = (await db.query(`insert into products (handle, title) values ('pick-a', 'А'), ('pick-b', 'Б')
    on conflict (handle) do update set title=excluded.title returning id::int`)).map((r) => r.id);
  const withBest = [...form.sections, { type: "bestsellers", title: "Бестселери", collection: "bestsellers" }];
  assert.ok((await saveHome(withBest, form.version, { bestsellers: [ids[1], ids[0], ids[1], -1] })).version);
  form = await getHomeForm();
  assert.deepEqual(form.picks.bestsellers.map((p) => p.id), [ids[1], ids[0]]);
});

test("історії: перевірка, створення, правка, конфлікт, порядок", async () => {
  const { validateStory, normalizeStory } = await import("../app/lib/story-form.js");
  const stories = await import("../app/lib/admin-stories.server.js");
  const db = await getDb();
  await db.query("insert into collections (handle, title, kind) values ('grono', 'Гроно', 'season') on conflict do nothing");

  const bad = validateStory({ title: "", intro: { name: "", image: "javascript:x", collection: "nope" },
    blocks: [{ type: "products" }, { type: "products" }, { type: "chapter" }, { type: "closing", lines: [] }] }, ["grono"]).errors;
  assert.deepEqual(bad, ["Вкажіть заголовок сторінки", "Перший екран: вкажіть назву колекції", "Перший екран: такої колекції в каталозі немає",
    "Блок «Речі з колекції» може бути лише один", "Блок 3: розділ порожній", "Блок 4: у фіналі немає тексту", "Одне з фото має неправильну адресу"]);
  assert.deepEqual(normalizeStory([{ type: "chapter", title: "Без intro" }]).blocks[0].images, []);

  const form = {
    title: "Колекція «Гроно»", published: true,
    intro: { name: "Гроно", season: "Осінь-зима", collection: "grono", image: "/uploads/g.jpg", summary: "Коротко", text: "Довго" },
    blocks: [{ type: "chapter", title: "Розділ", paragraphs: ["Абзац", " "], images: ["/uploads/1.jpg"] }, { type: "products" }, { type: "closing", lines: ["Кінець"], image: "" }],
  };
  const { id } = await stories.saveStory(null, form, null);
  let data = await stories.getStoryForm(id);
  assert.equal(data.slug, "kolektsiia-hrono");
  assert.deepEqual(data.form.blocks[0].paragraphs, ["Абзац"]);
  const { getStory, getStories } = await import("../app/lib/stories.server.js");
  assert.equal((await getStory("kolektsiia-hrono")).sections[0].name, "Гроно");

  assert.deepEqual(await stories.saveStory(id, { ...data.form, published: false }, data.version), { id });
  assert.match((await stories.saveStory(id, data.form, data.version)).errors[0], /іншій вкладці/);
  assert.equal(await getStory("kolektsiia-hrono"), null); // чернетку на сайті не видно

  const second = await stories.saveStory(null, { ...form, title: "Колекція «Гроно»" }, null);
  assert.equal((await stories.getStoryForm(second.id)).slug, "kolektsiia-hrono-2");
  assert.deepEqual((await stories.listStories()).map((s) => s.id), [second.id, id]); // нова — перша
  await stories.moveStory(id, -1);
  assert.deepEqual((await getStories()).map((s) => s.slug), ["kolektsiia-hrono-2"]);
  assert.deepEqual((await stories.listStories()).map((s) => s.id), [id, second.id]);
  await stories.deleteStory(second.id);
  assert.equal((await stories.listStories()).length, 1);
});

test("образи: перевірка, збереження, захист від видалення з головної", async () => {
  const looks = await import("../app/lib/admin-looks.server.js");
  const db = await getDb();
  const ids = (await db.query(`insert into products (handle, title) values ('look-a', 'Жакет'), ('look-b', 'Спідниця'), ('look-c', 'Блуза')
    on conflict (handle) do update set title=excluded.title returning id::int`)).map((r) => r.id);
  assert.deepEqual(looks.validateLook({ title: "", image: "", products: [ids[0]] }).errors,
    ["Вкажіть назву образу", "Додайте фото образу", "Додайте щонайменше дві речі: образ купують разом"]);

  const { value } = looks.validateLook({ title: "Velour Poetry", image: "/uploads/l.jpg", active: true, products: [ids[0], ids[1]] });
  const { id } = await looks.saveLook(null, value);
  await db.query("update look_items set image_url='/uploads/own.jpg' where product_id=$1", [ids[1]]);
  await looks.saveLook(id, { ...value, products: [ids[1], ids[2]] });
  const items = await db.query("select product_id::int as id, image_url from look_items where look_id=$1 order by position", [id]);
  assert.deepEqual(items, [{ id: ids[1], image_url: "/uploads/own.jpg" }, { id: ids[2], image_url: null }]);

  const [{ handle }] = await db.query("select handle from looks where id=$1", [id]);
  const [page] = await db.query("select sections from pages where slug='home'");
  await db.query("update pages set sections=$1::jsonb where slug='home'", [JSON.stringify([...page.sections, { type: "look", title: "Образ", look: handle }])]);
  assert.equal((await looks.listLooks()).find((l) => l.id === id).onHome, true);
  assert.match((await looks.deleteLook(id)).error, /на головній/);
  await db.query("update pages set sections=$1::jsonb where slug='home'", [JSON.stringify(page.sections)]);
  assert.deepEqual(await looks.deleteLook(id), {});
});

test("акаунт: новий адмін, зміна пароля виходить з інших пристроїв, видалення", async () => {
  const db = await getDb();
  await db.query("delete from admin_login_failures");
  assert.deepEqual(await auth.addAdmin("Two@Dumka.ua", "druhyi-parol"), {});
  assert.match((await auth.addAdmin("two@dumka.ua", "druhyi-parol")).error, /вже є/);
  assert.match((await auth.addAdmin("two", "x")).error, /пошту/);
  const { id } = await auth.login("two@dumka.ua", "druhyi-parol");
  const request = (cookie) => new Request("http://x/admin/account", { headers: { Cookie: cookie } });
  const here = (await auth.startSession(id)).split(";")[0];
  const there = (await auth.startSession(id)).split(";")[0];

  assert.match((await auth.changePassword(id, "ні", "novyi-parol-1", request(here))).error, /Поточний/);
  assert.match((await auth.changePassword(id, "druhyi-parol", "short", request(here))).error, /8 символів/);
  assert.deepEqual(await auth.changePassword(id, "druhyi-parol", "novyi-parol-1", request(here)), {});
  assert.ok(await auth.getAdmin(request(here)));
  assert.equal(await auth.getAdmin(request(there)), null);
  assert.equal((await auth.login("two@dumka.ua", "novyi-parol-1")).id, id);

  assert.match((await auth.removeAdmin(Number(id), Number(id))).error, /Себе/);
  const [me] = (await auth.listAdmins()).filter((a) => a.email === "me@dumka.ua");
  assert.deepEqual(await auth.removeAdmin(Number(id), me.id), {});
  assert.equal(await auth.getAdmin(request(here)), null);
});
