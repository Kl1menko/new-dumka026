import { useRef, useState } from "react";
import { Image } from "../ui.jsx";

// Що можна вибрати у вікні файлів. HEIC теж: Safari його відкриває, а для інших браузерів покажемо, що робити.
export const PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

// HEIC — формат фото iPhone. Упізнаємо за назвою, типом або вмістом (файл могли перейменувати).
async function isHeic(file) {
  if (/\.hei[cf]$/i.test(file.name) || /hei[cf]/.test(file.type)) return true;
  const head = await file.slice(4, 12).text();
  return head.startsWith("ftyp") && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(head.slice(4));
}

// names — одна чи кілька назв файлів.
const HEIC_HELP = (names) => `${names.length > 1 ? `${names.length} фото (${names.map((n) => `«${n}»`).join(", ")}) у форматі HEIC`
  : `«${names[0]}» — фото у форматі HEIC`} (так знімає iPhone). Цей браузер його не відкриває, а Safari — так. `
  + "Що можна зробити: відкрийте адмінку в Safari; або завантажте фото прямо з iPhone (він сам перетворить їх у JPG); "
  + "або на Mac відкрийте фото в «Перегляді» → Файл → Експортувати → формат JPEG і завантажте отриманий файл.";

class HeicError extends Error {}

// Фото з телефона важить 5–10 МБ. Зменшуємо в браузері, щоб вантажилося швидко.
async function shrink(file) {
  const MAX = 2000; // більше сервер однаково не зберігає
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (await isHeic(file)) throw new HeicError(HEIC_HELP([file.name]));
    throw new Error(`Не вдалося відкрити «${file.name}». Підходять фото JPG, PNG, WebP, а в Safari ще й HEIC з iPhone. Можливо, файл пошкоджений.`);
  }
  const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 1.5 * 1024 * 1024 && /jpeg|png|webp/.test(file.type)) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // прозорий PNG інакше стане чорним у JPEG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(`Не вдалося зменшити «${file.name}»`))), "image/jpeg", 0.9);
  });
}

export async function upload(file) {
  const body = await shrink(file);
  const response = await fetch("/admin/upload", { method: "POST", body, headers: { "Content-Type": body.type } });
  if (response.status === 413) throw new Error(`«${file.name}» завелике навіть після зменшення. Збережіть його як JPG і спробуйте ще раз.`);
  if (!response.headers.get("Content-Type")?.includes("json")) throw new Error("Сесія завершилася. Увійдіть в адмінку в новій вкладці й повторіть.");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result.url;
}

export function PhotoEditor({ images, colors, onChange, onBusy }) {
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(null);
  const input = useRef(null);

  const add = async (files) => {
    setError("");
    const list = [...files];
    const heic = [], other = [];
    onBusy((n) => n + list.length);
    for (const file of list) {
      try {
        const url = await upload(file);
        onChange((current) => [...current, { url, alt: "", color: null }]);
      } catch (e) {
        if (e instanceof HeicError) heic.push(file.name);
        else other.push(e.message);
      }
      onBusy((n) => n - 1);
    }
    // Одне зрозуміле повідомлення на всі невдалі файли, а не лише про останній.
    setError([heic.length && HEIC_HELP(heic), ...other].filter(Boolean).join(" "));
  };
  const move = (from, to) => onChange((current) => {
    if (to < 0 || to >= current.length) return current;
    const next = [...current];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  });
  // Один колір має одне головне фото, тому з інших фото його знімаємо.
  const setColor = (i, color) => onChange((current) => current.map((img, j) => (
    j === i ? { ...img, color } : img.color === color ? { ...img, color: null } : img
  )));

  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) add(e.dataTransfer.files); }}>
      <ul className="adm-photos">
        {images.map((img, i) => (
          <li key={img.url} draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)} className={drag === i ? "dragged" : undefined}
            onDrop={(e) => { if (drag !== null) { e.preventDefault(); e.stopPropagation(); move(drag, i); setDrag(null); } }}>
            <div className="adm-photo"><Image src={img.url} alt={`Фото ${i + 1}`} sizes="180px" draggable={false} />{i === 0 && <span className="badge">Головне</span>}</div>
            <div className="adm-photo-tools">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Фото ${i + 1}: ближче до початку`}>←</button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === images.length - 1} aria-label={`Фото ${i + 1}: далі`}>→</button>
              <button type="button" onClick={() => onChange((current) => current.filter((x) => x.url !== img.url))} aria-label={`Прибрати фото ${i + 1}`}>×</button>
            </div>
            {colors.length > 1 && (
              <select value={img.color ?? ""} onChange={(e) => setColor(i, e.target.value || null)} aria-label={`Колір на фото ${i + 1}`}>
                <option value="">Колір не вказано</option>{colors.map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
          </li>
        ))}
        <li><button type="button" className="adm-add-photo" onClick={() => input.current.click()}>Додати фото</button></li>
      </ul>
      <input ref={input} type="file" accept={PHOTO_TYPES} multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <p className="hint">Найкраще вертикальні фото 2:3.{colors.length > 1 && " Вкажіть колір на одному фото кожного кольору: воно відкриється, коли клієнтка його обере."}</p>
      {error && <p className="adm-error" role="alert">{error}</p>}
    </div>
  );
}

// Одне фото: відкриває вибір файлу, завантажує й віддає адресу.
export function PhotoButton({ children, onPick, onBusy, onError, className = "button" }) {
  const input = useRef(null);
  const pick = async (file) => {
    if (!file) return;
    onError("");
    onBusy((n) => n + 1);
    try {
      onPick(await upload(file));
    } catch (e) {
      onError(e.message);
    }
    onBusy((n) => n - 1);
  };
  return (
    <>
      <button type="button" className={className} onClick={() => input.current.click()}>{children}</button>
      <input ref={input} type="file" accept={PHOTO_TYPES} hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
    </>
  );
}

const MAX_VIDEO = 30 * 1024 * 1024;

// Відео йде прямо в сховище: сервер лише видає одноразове посилання (Vercel не пропускає файли понад 4,5 МБ).
export async function uploadVideo(file) {
  const head = await file.slice(4, 8).text();
  if (head !== "ftyp" || !/\.mp4$/i.test(file.name)) throw new Error(`«${file.name}» не MP4. Збережіть відео у форматі MP4 (H.264).`);
  if (file.size > MAX_VIDEO) throw new Error(`«${file.name}» важить ${Math.round(file.size / 1048576)} МБ, а можна до 30. Стисніть відео й спробуйте ще раз.`);
  const ask = await fetch("/admin/video", { method: "POST" });
  if (!ask.headers.get("Content-Type")?.includes("json")) throw new Error("Сесія завершилася. Увійдіть в адмінку в новій вкладці й повторіть.");
  const target = await ask.json();
  if (!ask.ok) throw new Error(target.error ?? "Не вдалося почати завантаження");
  const res = await fetch(target.url, {
    method: target.direct ? "PUT" : "POST", body: file,
    headers: { "Content-Type": "video/mp4", ...(target.direct && { "Cache-Control": "max-age=31536000", "x-upsert": "true" }) },
  });
  if (!res.ok) throw new Error("Не вдалося завантажити відео. Перевірте інтернет і спробуйте ще раз.");
  return target.direct ? `/uploads/${target.id}.mp4` : (await res.json()).url;
}

export function VideoButton({ children, onPick, onBusy, onError, className = "button" }) {
  const input = useRef(null);
  const pick = async (file) => {
    if (!file) return;
    onError("");
    onBusy((n) => n + 1);
    try {
      onPick(await uploadVideo(file));
    } catch (e) {
      onError(e.message);
    }
    onBusy((n) => n - 1);
  };
  return (
    <>
      <button type="button" className={className} onClick={() => input.current.click()}>{children}</button>
      <input ref={input} type="file" accept="video/mp4,.mp4" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
    </>
  );
}
