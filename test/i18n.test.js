import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { EN } from "../app/lib/en.js";
import { PRICES, SORTS } from "../app/lib/filters.js";
import { englishTitle, langOf, localize, localPath, switchPath, translator } from "../app/lib/i18n.js";
import { MEASURES } from "../app/lib/sizes.js";
import { validateProduct } from "../app/lib/product-form.js";

test("кожна фраза магазину є в англійському словнику", () => {
  const files = ["app/root.jsx", "app/lib/fitting.js", "app/lib/checkout.js", ...["app/components", "app/routes"].flatMap((dir) => readdirSync(dir).filter((f) => f.endsWith(".jsx")).map((f) => `${dir}/${f}`))];
  const missing = new Set();
  for (const file of files) {
    // Коментарі прибираємо, решта кирилиці в лапках чи між тегами має бути ключем словника.
    const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    const found = [...code.matchAll(/"([^"\n]*)"/g), ...code.matchAll(/>([^<>{}=;"]+)</g)].map((m) => m[1]);
    for (const text of found) if (/[а-яіїєґ]/i.test(text) && !EN[text]) missing.add(`${file}: ${text}`);
  }
  for (const text of [...Object.values(SORTS), ...Object.values(PRICES), ...MEASURES.map(([, name]) => name)]) {
    if (/[а-яіїєґ]/i.test(text) && !EN[text]) missing.add(text);
  }
  const known = [/ui\.jsx: [а-яіїєґ -]+$/, /fitting\.jsx: Відкрити в адмінці/, /footer\.jsx: https/, /home\.jsx: Колекц/, /(header|filters)\.jsx: (Українська|UA)/, /search\.jsx: товар/];
  assert.deepEqual([...missing].filter((m) => !known.some((k) => k.test(m))), []);
});

test("переклад зберігає всі підстановки", () => {
  const slots = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [uk, en] of Object.entries(EN)) assert.equal(slots(en), slots(uk), uk);
});

test("адреси обох мов", () => {
  assert.equal(langOf("/en"), "en");
  assert.equal(langOf("/english-dress"), "uk");
  assert.equal(localPath("/", "en"), "/en");
  assert.equal(localPath("/#about", "en"), "/en#about");
  assert.equal(localPath("/search?q=a", "en"), "/en/search?q=a");
  for (const path of ["/en/cart", "/admin/products", "/uploads/a.jpg", "?page=2", "https://a.b/"]) assert.equal(localPath(path, "en"), path);
  assert.equal(localPath("/cart", "uk"), "/cart");
  for (const path of ["/", "/cart", "/collections/all"]) assert.equal(switchPath(switchPath(path)), path);
});

test("назви товарів англійською", () => {
  for (const [uk, en] of [
    ["Сукня Skarlet", "Skarlet Dress"], ["Жакет SEAM (Gray)", "SEAM Jacket (Gray)"], ["Штани палаццо Wide", "Wide Palazzo Trousers"],
    ["Маніжка з вишивкою Silent Bloom", "Silent Bloom Dickey with Embroidery"], ["Маніжка з вишивкою та мереживом", "Dickey with Embroidery and Lace"],
    ["Жилетка Solution / Блуза History", "Solution Vest / History Blouse"], ["Корсет Field of Memory / Velour Poetry", "Field of Memory / Velour Poetry Corset"],
    ["Піджак Oskar Шорти Beads", "Oskar Jacket & Beads Shorts"], ["Noir Chantelle", "Noir Chantelle"], ["", ""],
  ]) assert.equal(englishTitle(uk), en);
});

test("склад і характеристики", () => {
  const t = translator("en");
  assert.equal(t.words("бавовна 95%, еластан 5%"), "cotton 95%, elastane 5%");
  assert.equal(t.words("А-силует, напівсонце"), "A-line, half-circle");
  assert.equal(t.words("V-подібний, круглий"), "V-neck, round");
  assert.equal(t.words("80 см"), "80 cm");
  assert.equal(translator("uk").words("Довгий"), "Довгий");
});

test("localize бере англійські поля, а без них запасний варіант", () => {
  const product = { title: "Сукня Allure", title_en: null, description: "<p>Опис</p>", description_en: "<p>Text</p>", seo_title: "Купити", seo_title_en: null, created_at: new Date(0), details: { notes: ["Їх можна придбати у категорії «Аксесуари»."] } };
  const en = localize({ product }, "en").product;
  assert.deepEqual([en.title, en.title_uk, en.description, en.seo_title], ["Allure Dress", "Сукня Allure", "<p>Text</p>", null]);
  assert.deepEqual(en.details.notes, ["They are sold separately in Accessories."]);
  assert.ok(en.created_at instanceof Date);
  assert.equal(localize({ title: "Сукня", title_en: "Own name" }, "en").title, "Own name");
  assert.equal(localize({ lines: [{ title: "Сукня Allure", quantity: 1 }] }, "en").lines[0].title, "Allure Dress");
  const uk = localize(product, "uk");
  assert.equal(uk.title, "Сукня Allure");
  assert.ok(!("description_en" in uk));
});

test("англійські поля форми товару", () => {
  const form = { title: "Сукня", status: "draft", variants: [{ price: "100", stock: "0" }], details: {}, english: { title: " Dress ", description: "One\n\nTwo", notes: "", seoTitle: "" } };
  const { value, errors } = validateProduct(form);
  assert.deepEqual(errors, []);
  assert.deepEqual(value.english, { title: "Dress", description: "<p>One</p><p>Two</p>", seoTitle: null, seoDescription: null });
  assert.ok(!("notes_en" in value.details));
});
