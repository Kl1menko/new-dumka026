import assert from "node:assert/strict";
import test from "node:test";
import { plusPrice, withPlusSizes } from "../app/lib/pricing.js";
import { validateProduct } from "../app/lib/product-form.js";

const uah = (n) => n * 100;

test("XL+ коштує на 15% більше, округлено до 50 ₴", () => {
  assert.equal(plusPrice(uah(33000)), uah(37950));
  assert.equal(plusPrice(uah(15000)), uah(17250));
  assert.equal(plusPrice(uah(10500)), uah(12100)); // 12 075 → 12 100
  assert.equal(plusPrice(uah(39500)), uah(45450)); // 45 425 → 45 450
});

test("рахуємо від менших розмірів того ж кольору, вже піднята ціна не росте вдруге", () => {
  const list = [
    { color: "Чорний", size: "M", price: uah(30000), compareAt: uah(40000) },
    { color: "Чорний", size: "XL", price: uah(34500), compareAt: uah(40000) },
    { color: "Білий", size: "S", price: uah(32000), compareAt: null },
    { color: "Білий", size: "3XL", price: uah(32000), compareAt: null },
  ];
  const out = withPlusSizes(list);
  assert.deepEqual(out.map((v) => [v.price, v.compareAt]), [[uah(30000), uah(40000)], [uah(34500), uah(46000)], [uah(32000), null], [uah(36800), null]]);
  assert.deepEqual(withPlusSizes(out), out, "повторне збереження нічого не змінює");
});

test("якщо менших розмірів немає, ціну XL+ не чіпаємо", () => {
  const only = [{ color: null, size: "XL", price: uah(20000), compareAt: null }];
  assert.deepEqual(withPlusSizes(only), only);
});

test("форма товару: ціна XL+ береться розрахована, навіть якщо поле порожнє", () => {
  const { errors, value } = validateProduct({
    title: "Сукня", status: "active", compareAt: "",
    variants: [{ size: "M", price: "20000", stock: "1" }, { size: "XXL", price: "", stock: "1" }],
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(value.variants.map((v) => v.price), [uah(20000), uah(23000)]);
});
