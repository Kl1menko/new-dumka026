import assert from "node:assert/strict";
import test from "node:test";
import { deliveryText, phoneText, ukrainianPhone, validateCheckout } from "../app/lib/checkout.js";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
delete process.env.TELEGRAM_BOT_TOKEN;
delete process.env.HUTKO_MERCHANT_ID;
delete process.env.VERCEL_ENV;
const { getDb } = await import("../app/lib/db.server.js");
const { getVariantsForCart } = await import("../app/lib/catalog.server.js");
const { hutkoConfig, sign, verify } = await import("../app/lib/hutko.server.js");
const orders = await import("../app/lib/orders.server.js");

const REF = "e71abb60-4b33-11e4-ab6d-005056801329";
const base = { first_name: " Олена ", last_name: "Коваль", phone: "067 123-45-67", email: "", delivery: "branch",
  city: "м. Львів", city_ref: REF, warehouse: "Відділення №1: вул. Городоцька, 359", warehouse_ref: REF };

test("телефон для Нової пошти", () => {
  for (const raw of ["0671234567", "+38 (067) 123-45-67", "380671234567", "80671234567"]) assert.equal(ukrainianPhone(raw), "380671234567");
  for (const raw of ["", "12345", "+48600123456"]) assert.equal(ukrainianPhone(raw), null);
  assert.equal(phoneText("380671234567"), "+38 067 123 45 67");
});

test("форма оформлення: відділення, кур'єр, за кордон", () => {
  const ok = validateCheckout(base);
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.contact.firstName, "Олена");
  assert.equal(ok.value.contact.phone, "380671234567");
  assert.equal(deliveryText(ok.value.delivery), "Відділення Нової пошти: м. Львів, Відділення №1: вул. Городоцька, 359");

  // Назву вписали руками, але зі списку не обрали: без ref Нова пошта посилку не прийме.
  assert.equal(validateCheckout({ ...base, warehouse_ref: "" }).errors.warehouse, "Оберіть відділення зі списку");
  assert.equal(validateCheckout({ ...base, city_ref: "" }).errors.city, "Оберіть місто зі списку");
  assert.equal(validateCheckout({ ...base, city_ref: "" }).errors.warehouse, undefined);
  assert.ok(validateCheckout({ ...base, phone: "+48 600 123 456" }).errors.phone);
  assert.ok(validateCheckout({ ...base, delivery: "drone" }).errors.delivery);
  assert.ok(validateCheckout({ ...base, email: "olena@" }).errors.email);

  const courier = validateCheckout({ ...base, delivery: "courier", settlement_ref: REF, street: "вул. Шпитальна", street_ref: REF, house: "1", flat: "" });
  assert.deepEqual(courier.errors, {});
  assert.equal(deliveryText(courier.value.delivery), "Кур'єр Нової пошти: м. Львів, вул. Шпитальна, 1");
  assert.ok(validateCheckout({ ...base, delivery: "courier", street: "вул. Шпитальна", street_ref: REF }).errors.house);

  const abroad = validateCheckout({ ...base, delivery: "abroad", phone: "+48 600 123 456", email: "a@b.pl", country: "Польща", abroad_city: "Варшава", address: "ul. Marszałkowska 1", postcode: "00-001" });
  assert.deepEqual(abroad.errors, {});
  assert.equal(abroad.value.delivery.cityRef, undefined);
  assert.ok(validateCheckout({ ...base, delivery: "abroad", phone: "+48600123456" }).errors.email);

  assert.deepEqual(validateCheckout({ ...base, delivery: "pickup", city_ref: "" }).errors, {});
});

test("підпис Hutko: приклад із документації", () => {
  const params = { order_id: "test123456", order_desc: "test order", currency: "USD", amount: 125, merchant_id: 1396424 };
  // sha1("test|125|USD|1396424|test order|test123456"); що Hutko приймає такий підпис, перевірено на тестовому магазині.
  assert.equal(sign(params, "test"), "df38818facfbfd79953fa847667dac73a1291127");
  // Порожні поля не беруть участі, нуль — бере.
  assert.equal(sign({ ...params, response_url: "", signature: "x" }, "test"), sign(params, "test"));
  assert.notEqual(sign({ ...params, fee: 0 }, "test"), sign(params, "test"));

  const config = hutkoConfig();
  assert.equal(config.merchantId, "1700002");
  const callback = { order_id: "dumka-1-x", merchant_id: "1700002", order_status: "approved", amount: "100" };
  assert.ok(verify({ ...callback, signature: sign(callback, "test") }, config));
  assert.ok(!verify({ ...callback, amount: "1", signature: sign(callback, "test") }, config));
  assert.ok(!verify({ ...callback, merchant_id: "1", signature: sign({ ...callback, merchant_id: "1" }, "test") }, config));
});

test("картка в повідомленні менеджеру", () => {
  const info = JSON.stringify({ bank_name: "TBC BANK", bank_country: "GE" });
  assert.equal(orders.cardText({ card_type: "VISA", masked_card: "444455XXXXXX6666", payment_system: "card", additional_info: info }), "VISA 444455…6666, TBC BANK (GE)");
  assert.equal(orders.cardText({ card_type: "VISA", masked_card: "444455XXXXXX6666", additional_info: "{bad" }), "VISA 444455…6666");
  assert.equal(orders.cardText({}), "");
});

test("без ключів на робочому сайті оплата вимкнена", () => {
  process.env.VERCEL_ENV = "production";
  try {
    assert.equal(hutkoConfig(), null);
  } finally {
    delete process.env.VERCEL_ENV;
  }
});

test("замовлення: резерв, відмова, оплата", async () => {
  const db = await getDb();
  const [p] = await db.query("insert into products (handle, title, status) values ('co-dress', 'Сукня Тест', 'active') returning id::int");
  const [one, pre] = await db.query(`insert into variants (product_id, option_values, price_uah, stock, allow_backorder)
    values ($1, '{S}', 4200000, 1, false), ($1, '{M}', 100000, 0, true) returning id::int`, [p.id]);
  const stock = async (id) => (await db.query("select stock from variants where id=$1", [id]))[0].stock;
  const lines = async () => (await getVariantsForCart([one.id, pre.id])).map((v) => ({ ...v, quantity: 1 }));
  const { value } = validateCheckout(base);

  const first = await orders.createOrder({ lines: await lines(), ...value, lang: "uk" });
  assert.ok(first.id >= 1001);
  assert.equal(first.total, 4300000);
  assert.match(first.paymentRef, new RegExp(`^dumka-${first.id}-[0-9a-f]{8}$`));
  assert.equal(await stock(one.id), 0); // остання сукня зарезервована
  assert.equal(await stock(pre.id), 0); // передзамовлення залишок не чіпає

  // Друга покупниця на ту саму останню річ отримує відмову, і нічого не списується.
  await assert.rejects(orders.createOrder({ lines: await lines(), ...value, lang: "uk" }), orders.SoldOut);
  assert.equal((await db.query("select count(*)::int as n from orders"))[0].n, 1);

  // Банк відмовив: замовлення неоплачене, але річ лишається за покупцем (можна спробувати іншу картку).
  // Так Hutko описує замовлення після відмови: на його сторінці ще можна спробувати іншу картку.
  assert.equal(await orders.applyPayment({ order_id: first.paymentRef, order_status: "processing", response_code: "" }, "http://x"), "pending");
  const declined = { order_id: first.paymentRef, order_status: "processing", response_code: 1024, amount: "4300000", currency: "UAH" };
  assert.equal(await orders.applyPayment(declined, "http://x"), "failed");
  assert.equal(await stock(one.id), 0);
  // Ще одна спроба того самого замовлення: новий order_id для Hutko, оплата проходить без повторного списання.
  const retry = await orders.retryPayment(first.public_id);
  assert.notEqual(retry.paymentRef, first.paymentRef);
  assert.equal(await orders.applyPayment(declined, "http://x"), "pending"); // запізніла відмова старої спроби нічого не ламає
  const approvedFirst = { order_id: retry.paymentRef, order_status: "approved", amount: "4300000", currency: "UAH" };
  assert.equal(await orders.applyPayment(approvedFirst, "http://x"), "paid");
  assert.equal(await stock(one.id), 0);
  assert.equal(await orders.retryPayment(first.public_id), null); // оплачене вдруге не оплачують
  // Стара сторінка оплати теж прийняла гроші: замовлення не дублюється, менеджер отримає попередження.
  assert.equal(await orders.applyPayment({ ...approvedFirst, order_id: first.paymentRef }, "http://x"), "paid");
  await db.query("update variants set stock = 1 where id=$1", [one.id]);

  // Нове замовлення й успішна оплата: двічі те саме повідомлення не списує й не дублює.
  const second = await orders.createOrder({ lines: await lines(), ...value, lang: "uk" });
  const approved = { order_id: second.paymentRef, order_status: "approved", amount: "4300000", currency: "UAH" };
  assert.equal(await orders.applyPayment({ ...approved, amount: "100" }, "http://x"), "pending"); // чужа сума — не зараховуємо
  assert.equal(await orders.applyPayment(approved, "http://x"), "paid");
  assert.equal(await orders.applyPayment(approved, "http://x"), "paid");
  assert.equal(await stock(one.id), 0);
  const order = await orders.getOrder(second.public_id);
  assert.equal(order.payment_status, "paid");
  assert.equal(order.items.length, 2);
  assert.equal(await orders.countNewOrders(), 2);
  assert.ok(await orders.setOrderStatus(second.id, "shipped"));
  const third = await orders.createOrder({ lines: [(await lines())[1]], ...value, lang: "uk" });
  assert.ok(!(await orders.setOrderStatus(third.id, "shipped"))); // неоплачене не відправляємо
  const { counts } = await orders.listOrders("shipped");
  assert.equal(counts.shipped, 1);
  assert.equal(counts.unpaid, 1);

  // Чужий order_id або підроблений номер не чіпають нічого.
  assert.equal(await orders.applyPayment({ ...approved, order_id: "dumka-999999-deadbeef" }, "http://x"), null);
  assert.equal(await orders.applyPayment({ ...approved, order_id: "order-1" }, "http://x"), null);
  assert.equal(await orders.getOrder("not-a-uuid"), null);
});

test("покинута оплата: резерв знімається через 35 хвилин", async () => {
  const db = await getDb();
  const [p] = await db.query("insert into products (handle, title, status) values ('co-top', 'Топ', 'active') returning id::int");
  const [v] = await db.query("insert into variants (product_id, option_values, price_uah, stock) values ($1, '{S}', 100000, 1) returning id::int", [p.id]);
  const [line] = (await getVariantsForCart([v.id])).map((x) => ({ ...x, quantity: 1 }));
  const order = await orders.createOrder({ lines: [line], ...validateCheckout(base).value, lang: "en" });
  assert.equal(await orders.releaseExpired(), 0);
  await db.query("update orders set reserved_until = now() - interval '1 minute' where id=$1", [order.id]);
  assert.equal(await orders.releaseExpired(), 1);
  assert.equal((await db.query("select stock from variants where id=$1", [v.id]))[0].stock, 1);
  // Гроші все ж прийшли пізніше: замовлення оплачене, залишок списано знову.
  assert.equal(await orders.applyPayment({ order_id: order.paymentRef, order_status: "approved", amount: "100000", currency: "UAH" }, "http://x"), "paid");
  assert.equal((await db.query("select stock from variants where id=$1", [v.id]))[0].stock, 0);
});

test("повернулася з оплати й оформлює знову: її ж резерв не заважає", async () => {
  const db = await getDb();
  const [p] = await db.query("insert into products (handle, title, status) values ('co-last', 'Остання', 'active') returning id::int");
  const [v] = await db.query("insert into variants (product_id, option_values, price_uah, stock) values ($1, '{S}', 100000, 1) returning id::int", [p.id]);
  const line = async () => (await getVariantsForCart([v.id])).map((x) => ({ ...x, quantity: 1 }));
  const value = validateCheckout(base).value;
  const first = await orders.createOrder({ lines: await line(), ...value, lang: "uk" });
  assert.deepEqual((await getVariantsForCart([v.id]))[0].max, 0); // для інших — розпродано
  assert.ok(await orders.releaseOwn(first.public_id));
  assert.ok(!(await orders.releaseOwn(first.public_id)));
  const second = await orders.createOrder({ lines: await line(), ...value, lang: "uk" });
  assert.ok(second.id > first.id);
  // Оплатили все ж стару вкладку: замовлення оплачене, а менеджер отримає попередження перевірити наявність.
  assert.equal(await orders.applyPayment({ order_id: first.paymentRef, order_status: "approved", amount: "100000", currency: "UAH" }, "http://x"), "paid");
  assert.equal((await db.query("select stock from variants where id=$1", [v.id]))[0].stock, -1);
});
