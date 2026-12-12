import { useRef, useState } from "react";
import { Image } from "../ui.jsx";

// Фото з телефона важить 5–10 МБ. Зменшуємо в браузері, щоб вантажилося швидко.
async function shrink(file) {
  const MAX = 2400;
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Не вдалося відкрити «${file.name}». Підходять JPG, PNG та WebP.`);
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
    onBusy((n) => n + list.length);
    for (const file of list) {
      try {
        const url = await upload(file);
        onChange((current) => [...current, { url, alt: "", color: null }]);
      } catch (e) {
        setError(e.message);
      }
      onBusy((n) => n - 1);
    }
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
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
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
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
    </>
  );
}
