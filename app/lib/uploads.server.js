import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Локально фото лежать у папці, на Vercel — у Supabase Storage (диск там не зберігає файлів).
// Адреса в базі однакова: /uploads/<назва>, тож переїзд між сховищами нічого не ламає.
const DIR = process.env.UPLOADS_DIR || ".data/uploads";
const SUPABASE = process.env.SUPABASE_URL?.replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.UPLOADS_BUCKET || "uploads";
const remote = Boolean(SUPABASE && KEY);
// Нові ключі (sb_secret_…) йдуть лише в apikey, старий service_role (JWT) — ще й у Authorization.
export const storageHeaders = (key) => (key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` });
export const MAX_UPLOAD = 15 * 1024 * 1024;
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

// Тип визначаємо за вмістом, а не за назвою чи словом браузера.
export function imageType(bytes) {
  const hex = bytes.subarray(0, 12).toString("hex");
  if (hex.startsWith("ffd8ff")) return "jpg";
  if (hex.startsWith("89504e470d0a1a0a")) return "png";
  if (hex.startsWith("52494646") && hex.slice(16) === "57454250") return "webp";
  return null;
}

export async function saveUpload(bytes) {
  const type = imageType(bytes);
  if (!type) return null;
  const name = `${randomUUID()}.${type}`;
  if (remote) {
    const res = await fetch(`${SUPABASE}/storage/v1/object/${BUCKET}/${name}`, {
      method: "POST", body: bytes,
      headers: { ...storageHeaders(KEY), "Content-Type": TYPES[type], "Cache-Control": "31536000" },
    });
    if (!res.ok) throw new Error(`Supabase Storage: ${res.status} ${await res.text()}`);
    return `/uploads/${name}`;
  }
  if (process.env.VERCEL) throw new Error("На Vercel фото зберігаються в Supabase: задайте SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY");
  await mkdir(DIR, { recursive: true });
  await writeFile(join(DIR, name), bytes);
  return `/uploads/${name}`;
}

export async function readUpload(name) {
  const type = name.match(/^[0-9a-f-]{36}\.(jpg|png|webp)$/)?.[1];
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
