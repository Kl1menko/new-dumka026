import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { UPLOAD_WIDTHS } from "./format.js";

// Локально фото лежать у папці, на Vercel — у Supabase Storage (диск там не зберігає файлів).
// Адреса в базі однакова: /uploads/<назва>.jpg. Сайт бере готові розміри прямо з CDN сховища (imageUrl у format.js).
const DIR = process.env.UPLOADS_DIR || ".data/uploads";
const SUPABASE = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.UPLOADS_BUCKET || "uploads";
const remote = Boolean(SUPABASE && KEY);
// Нові ключі (sb_secret_…) йдуть лише в apikey, старий service_role (JWT) — ще й у Authorization.
export const storageHeaders = (key) => (key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` });
// Vercel не приймає запит, більший за 4,5 МБ. Браузер зменшує фото заздалегідь, тож це із запасом.
export const MAX_UPLOAD = 4 * 1024 * 1024;
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4" };
const MASTER = 2000;

// Тип визначаємо за вмістом, а не за назвою чи словом браузера.
export function imageType(bytes) {
  const hex = bytes.subarray(0, 12).toString("hex");
  if (hex.startsWith("ffd8ff")) return "jpg";
  if (hex.startsWith("89504e470d0a1a0a")) return "png";
  if (hex.startsWith("52494646") && hex.slice(16) === "57454250") return "webp";
  return null;
}

async function put(name, bytes) {
  const type = TYPES[name.split(".").pop()];
  if (remote) {
    const res = await fetch(`${SUPABASE}/storage/v1/object/${BUCKET}/${name}`, {
      method: "POST", body: bytes,
      headers: { ...storageHeaders(KEY), "Content-Type": type, "Cache-Control": "max-age=31536000", "x-upsert": "true" },
    });
    if (!res.ok) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
    return;
  }
  if (process.env.VERCEL) throw new Error("На Vercel фото зберігаються в Supabase: задайте SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY");
  await mkdir(DIR, { recursive: true });
  await writeFile(join(DIR, name), bytes);
}

// Основне фото (JPEG до 2000 px: для соцмереж і великих екранів) і зменшені копії WebP для сторінок.
export async function makeSizes(bytes) {
  const { default: sharp } = await import("sharp");
  const source = sharp(bytes, { failOn: "error" }).rotate(); // rotate() бере поворот з EXIF телефона
  const fit = (w) => source.clone().resize({ width: w, height: w * 1.5, fit: "inside", withoutEnlargement: true });
  const [master, ...sizes] = await Promise.all([
    fit(MASTER).flatten({ background: "#fff" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer(),
    ...UPLOAD_WIDTHS.map((w) => fit(w).webp({ quality: 76 }).toBuffer()),
  ]);
  return { master, sizes: UPLOAD_WIDTHS.map((w, i) => [w, sizes[i]]) };
}

// Зберігає фото з усіма розмірами. id — щоб перенести фото з тією самою назвою.
export async function saveUpload(bytes, id = randomUUID()) {
  if (!imageType(bytes)) return null;
  let made;
  try {
    made = await makeSizes(bytes);
  } catch {
    return null; // файл пошкоджений або це не фото
  }
  // Спершу копії, наостанок основне: якщо щось упаде, у базу не потрапить адреса без копій.
  await Promise.all(made.sizes.map(([w, b]) => put(`${id}-${w}.webp`, b)));
  await put(`${id}.jpg`, made.master);
  return `/uploads/${id}.jpg`;
}

const NAME = /^[0-9a-f-]{36}(?:-\d{3,4})?\.(jpg|png|webp|mp4)$/;

// Публічна адреса файлу на CDN Supabase, якщо фото зберігаються там.
export const publicUploadUrl = (name) => (remote && NAME.test(name) ? `${SUPABASE}/storage/v1/object/public/${BUCKET}/${name}` : null);

// Відео більші за ліміт Vercel (4,5 МБ), тому браузер вантажить їх прямо в Supabase за одноразовим посиланням.
// Локально, без Supabase, — нашому ж серверу (там ліміту немає). Повертає { id, url, direct }.
export const MAX_VIDEO = 30 * 1024 * 1024;
export async function prepareVideoUpload() {
  const id = randomUUID();
  if (!remote) {
    if (process.env.VERCEL) throw new Error("На Vercel відео зберігаються в Supabase: задайте SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY");
    return { id, url: `/admin/video?id=${id}`, direct: false };
  }
  const res = await fetch(`${SUPABASE}/storage/v1/object/upload/sign/${BUCKET}/${id}.mp4`, {
    method: "POST", headers: { ...storageHeaders(KEY), "Content-Type": "application/json" }, body: "{}",
  });
  if (!res.ok) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
  return { id, url: `${SUPABASE}/storage/v1${(await res.json()).url}`, direct: true };
}

// MP4 упізнаємо за «ftyp» на п'ятому байті.
export const isMp4 = (bytes) => bytes.subarray(4, 8).toString("latin1") === "ftyp";

export async function saveVideo(id, bytes) {
  if (!/^[0-9a-f-]{36}$/.test(id) || !isMp4(bytes)) return null;
  await put(`${id}.mp4`, bytes);
  return `/uploads/${id}.mp4`;
}

// Чи є файл у сховищі, не скачуючи його.
export async function uploadExists(name) {
  if (!NAME.test(name)) return false;
  if (remote) return (await fetch(`${SUPABASE}/storage/v1/object/public/${BUCKET}/${name}`, { method: "HEAD" })).ok;
  return readFile(join(DIR, name)).then(() => true, () => false);
}

// Запасний шлях /uploads/<назва>: старі посилання й локальна розробка без Supabase.
export async function readUpload(name) {
  const type = name.match(NAME)?.[1];
  if (!type) return null;
  if (remote) {
    const res = await fetch(`${SUPABASE}/storage/v1/object/public/${BUCKET}/${name}`);
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw new Error(`Supabase Storage: ${res.status}`);
    return { bytes: Buffer.from(await res.arrayBuffer()), type: TYPES[type] };
  }
  try {
    return { bytes: await readFile(join(DIR, name)), type: TYPES[type] };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
