import { useId, useState } from "react";
import { imageUrl } from "../../lib/format.js";
import { PhotoButton } from "./photos.jsx";

// Спільні цеглинки адмінки: однаковий вигляд і поведінка на всіх сторінках.

export const Card = ({ title, children, className = "" }) => (
  <section className={`adm-card ${className}`}>{title && <h2>{title}</h2>}{children}</section>
);

export function Segment({ label, options, value, onChange }) {
  const group = useId();
  return (
    <fieldset><legend className="adm-label">{label}</legend>
      <div className="adm-segment">
        {Object.entries(options).map(([k, name]) => (
          <label key={k}><input type="radio" name={group} checked={value === k} onChange={() => onChange(k)} /><span>{name}</span></label>
        ))}
      </div>
    </fieldset>
  );
}

// Одне фото з кнопками «Змінити» і «Прибрати». upload — { onBusy, onError } від сторінки.
export function ImageField({ label, hint, value, onChange, upload, ratio = "4/5", optional = true }) {
  return (
    <div className="adm-image">
      {label && <p className="adm-label">{label}</p>}
      <div className="adm-image-box" style={{ aspectRatio: ratio }}>
        {value ? <img src={imageUrl(value, 480)} alt="" /> : <span>Немає фото</span>}
      </div>
      <div className="adm-screen-tools">
        <PhotoButton {...upload} onPick={onChange}>{value ? "Змінити фото" : "Додати фото"}</PhotoButton>
        {value && optional && <button type="button" className="adm-link" onClick={() => onChange("")}>Прибрати</button>}
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

// Текст абзацами: порожній рядок починає новий абзац. У базі зберігаємо масив рядків.
export const toParagraphs = (text) => text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
export const fromParagraphs = (list) => (list ?? []).join("\n\n");
export const toLines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);
export const fromLines = (list) => (list ?? []).join("\n");

// Поле, де користувач пише текст, а у форму йде масив. Зберігає власний текст, щоб не губити порожні рядки під час набору.
export function ListArea({ value, onChange, split = toParagraphs, join = fromParagraphs, ...props }) {
  const [text, setText] = useState(() => join(value));
  return <textarea {...props} value={text} onChange={(e) => { setText(e.target.value); onChange(split(e.target.value)); }} />;
}

export function SaveBar({ fetcher, dirty, uploading = 0, extraError = "", disabled = false }) {
  const saving = fetcher.state !== "idle";
  const errors = fetcher.data?.errors;
  return (
    <div className="adm-save">
      <div role="status">
        {errors ? <ul className="adm-error">{errors.slice(0, 4).map((e) => <li key={e}>{e}</li>)}{errors.length > 4 && <li>І ще {errors.length - 4}</li>}</ul>
          : extraError ? <span className="adm-error">{extraError}</span>
          : uploading > 0 ? "Завантажуємо фото…" : dirty ? "Є незбережені зміни" : fetcher.data?.saved && "Збережено"}
      </div>
      <button className="button button-solid" disabled={saving || uploading > 0 || !dirty || disabled}>{saving ? "Зберігаємо…" : "Зберегти"}</button>
    </div>
  );
}

export const move = (list, from, to) => {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};
