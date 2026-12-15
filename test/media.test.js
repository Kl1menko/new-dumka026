import assert from "node:assert/strict";
import { mkdtemp, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { absoluteUrl, imageSrcSet, imageUrl } from "../app/lib/format.js";

process.env.UPLOADS_DIR = await mkdtemp(join(tmpdir(), "dumka-uploads-"));
delete process.env.SUPABASE_URL;
const { saveUpload, readUpload } = await import("../app/lib/uploads.server.js");
const { default: sharp } = await import("sharp");

const ID = "0b1c2d3e-4f50-6172-8394-a5b6c7d8e9f0";

test("адреси фото: наші копії, Shopify, повні адреси", () => {
  assert.equal(imageUrl(`/uploads/${ID}.jpg`, 300), `/uploads/${ID}-480.webp`);
  assert.equal(imageUrl(`/uploads/${ID}.jpg`, 961), `/uploads/${ID}-1600.webp`);
  assert.equal(imageUrl(`/uploads/${ID}.jpg`, 2200), `/uploads/${ID}.jpg`);
  assert.equal(imageUrl(`/uploads/${ID}.jpg`), `/uploads/${ID}.jpg`);
  assert.match(imageSrcSet(`/uploads/${ID}.jpg`), /-480\.webp 480w, .*-960\.webp 960w, .*-1600\.webp 1600w, .*\.jpg 2000w$/);
  const shop = "https://cdn.shopify.com/s/files/1/a.jpg?v=1";
  assert.equal(imageUrl(shop, 720), "https://cdn.shopify.com/s/files/1/a.jpg?v=1&width=720");
  assert.equal(imageUrl(shop), shop);
  assert.equal(imageSrcSet("https://example.com/a.jpg"), undefined);
  assert.equal(absoluteUrl("/uploads/a.jpg", "https://www.nadiyadumka.com"), "https://www.nadiyadumka.com/uploads/a.jpg");
  assert.equal(absoluteUrl(shop, "https://x"), shop);
});

test("завантаження: основне фото й три розміри, поворот з EXIF, не-фото відхиляємо", async () => {
  // Широке PNG з прозорістю: основне стане JPEG на білому, копії не ширші за оригінал.
  const png = await sharp({ create: { width: 1200, height: 800, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();
  const url = await saveUpload(png);
  const id = url.match(/^\/uploads\/([0-9a-f-]{36})\.jpg$/)[1];
  const files = (await readdir(process.env.UPLOADS_DIR)).filter((f) => f.startsWith(id)).sort();
  assert.deepEqual(files, [`${id}-1600.webp`, `${id}-480.webp`, `${id}-960.webp`, `${id}.jpg`]);
  const master = await sharp((await readUpload(`${id}.jpg`)).bytes).metadata();
  assert.deepEqual([master.format, master.width, master.height, master.hasAlpha], ["jpeg", 1200, 800, false]);
  assert.equal((await sharp((await readUpload(`${id}-480.webp`)).bytes).metadata()).width, 480);
  assert.equal((await sharp((await readUpload(`${id}-1600.webp`)).bytes).metadata()).width, 1200);

  // Фото з телефона, збережене боком (EXIF orientation 6), має стати вертикальним.
  const sideways = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#888" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const turned = (await saveUpload(sideways)).match(/([0-9a-f-]{36})/)[1];
  const meta = await sharp((await readUpload(`${turned}.jpg`)).bytes).metadata();
  assert.deepEqual([meta.width, meta.height], [200, 300]);

  assert.equal(await saveUpload(Buffer.from("<svg onload=alert(1)>")), null);
  assert.equal(await saveUpload(Buffer.concat([Buffer.from("ffd8ffe0", "hex"), Buffer.alloc(100)])), null); // заголовок JPEG, а далі сміття
  assert.equal(await readUpload("../../etc/passwd"), null);
});

test("відео: адреса, лише MP4, банер приймає своє відео", async () => {
  const { videoUrl } = await import("../app/lib/format.js");
  const { saveVideo, prepareVideoUpload } = await import("../app/lib/uploads.server.js");
  const { validateHome } = await import("../app/lib/home.js");
  assert.equal(videoUrl(`/uploads/${ID}.mp4`), `/uploads/${ID}.mp4`);
  assert.equal(videoUrl("https://x.test/a.mp4"), "https://x.test/a.mp4");

  const target = await prepareVideoUpload(); // без Supabase — наш же сервер
  assert.equal(target.direct, false);
  const mp4 = Buffer.concat([Buffer.from("00000020", "hex"), Buffer.from("ftypisom"), Buffer.alloc(32)]);
  assert.equal(await saveVideo(target.id, mp4), `/uploads/${target.id}.mp4`);
  assert.equal(await saveVideo(target.id, Buffer.from("<html>")), null);
  assert.equal(await saveVideo("../x", mp4), null);
  assert.equal((await readUpload(`${target.id}.mp4`)).type, "video/mp4");

  const banner = { type: "collection", layout: "split", collection: "maky", image: `/uploads/${ID}.jpg`, title: "Маки" };
  assert.deepEqual(validateHome([{ ...banner, video: `/uploads/${target.id}.mp4` }], [], ["maky"]).errors, []);
  assert.deepEqual(validateHome([{ ...banner, video: "javascript:alert(1)" }], [], ["maky"]).errors, ["Банер Маки: неправильна адреса відео"]);
  // Галочки «Комп'ютер» і «Телефон»: старий запис без них показує відео скрізь.
  const { bannerOf } = await import("../app/lib/home.js");
  assert.deepEqual([bannerOf({ video: "/x" }).video_desk, bannerOf({ video: "/x" }).video_phone], [true, true]);
  const phoneOnly = validateHome([{ ...banner, layout: "wide", video: `/uploads/${target.id}.mp4`, video_desk: false, video_phone: true }], [], ["maky"]);
  assert.deepEqual([phoneOnly.errors, phoneOnly.value[0].video_desk, phoneOnly.value[0].video_phone], [[], false, true]);
});
