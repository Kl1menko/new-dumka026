import assert from "node:assert/strict";
import test from "node:test";
import { MAX_WISH, parseWish, toggleWish } from "../app/lib/wishlist.js";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
const { getDb } = await import("../app/lib/db.server.js");
const { getCards } = await import("../app/lib/catalog.server.js");

test("обране: розбір cookie й перемикання", () => {
  assert.deepEqual(parseWish("x"), []);
  assert.deepEqual(parseWish([3, 3, -1, 1.5, "7", 9]), [3, 9]);
  assert.equal(parseWish(Array.from({ length: 150 }, (_, i) => i + 1)).length, MAX_WISH);
  assert.deepEqual(toggleWish([1, 2], 3, true), [3, 1, 2]); // нове попереду
  assert.deepEqual(toggleWish([1, 2], 2, true), [2, 1]);
  assert.deepEqual(toggleWish([1, 2], 1, false), [2]);
});

test("картки йдуть у заданому порядку, без знятих з продажу", async () => {
  const db = await getDb();
  const ids = [];
  for (const [handle, status] of [["a", "active"], ["b", "active"], ["c", "draft"]]) {
    const [p] = await db.query("insert into products (handle, title, status) values ($1, $1, $2) returning id::int", [handle, status]);
    ids.push(p.id);
  }
  const cards = await getCards([ids[1], ids[2], ids[0], 999999]);
  assert.deepEqual(cards.map((c) => c.handle), ["b", "a"]);
  assert.deepEqual(await getCards([]), []);
});
