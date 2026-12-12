import { useState } from "react";
import { data, Link, redirect, useFetcher } from "react-router";
import { PhotoEditor } from "../../components/admin/photos.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { VariantEditor } from "../../components/admin/variants.jsx";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { getProductForm, saveProduct } from "../../lib/admin-products.server.js";
import { productPath } from "../../lib/format.js";
import { englishTitle, localPath, translator } from "../../lib/i18n.js";
import { colorsOf, STATUSES, validateProduct } from "../../lib/product-form.js";

const readId = (value) => {
  if (value === "new") return null;
  if (!/^\d{1,15}$/.test(value)) throw data(null, { status: 404 });
  return Number(value);
};

export async function loader({ params, request }) {
  await requireAdmin(request);
  const result = await getProductForm(readId(params.id));
  if (!result) throw data(null, { status: 404 });
  return { ...result, id: params.id };
}

export async function action({ params, request }) {
  await requireAdmin(request);
  const id = readId(params.id);
  const body = await request.json();
  const { value, errors } = validateProduct(body.form ?? {});
  if (errors.length) return data({ errors }, { status: 400 });
  const result = await saveProduct(id, value, body.version);
  if (result.error) return data({ errors: [result.error] }, { status: 409 });
  return id === null ? redirect(`/admin/products/${result.id}`) : { saved: true };
}

export const meta = ({ loaderData }) => [{ title: `${loaderData?.form.title || "Новий товар"} | Адмінка DUMKA` }, { name: "robots", content: "noindex" }];

const inEnglish = translator("en");

const Card = ({ title, children }) => <section className="adm-card"><h2>{title}</h2>{children}</section>;

// Рядки з двох полів: «Підклада: віскоза 100%», «Рукав: довгий».
function Pairs({ rows, keys: [a, b], labels, onChange }) {
  const set = (i, key, value) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  return (
    <div className="adm-pairs">
      {rows.map((r, i) => (
        <div key={i}>
          <input value={r[a]} onChange={(e) => set(i, a, e.target.value)} placeholder={labels[0]} aria-label={labels[0]} />
          <input value={r[b]} onChange={(e) => set(i, b, e.target.value)} placeholder={labels[1]} aria-label={labels[1]} />
          <button type="button" className="adm-x" aria-label="Прибрати рядок" onClick={() => onChange(rows.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" className="adm-link" onClick={() => onChange([...rows, { [a]: "", [b]: "" }])}>Додати рядок</button>
    </div>
  );
}

function Editor({ loaderData: { id, form: initial, collections, handle, version }, fetcher }) {
  const [form, setForm] = useState(initial);
  const [uploading, setUploading] = useState(0);
  const set = (changes) => setForm((f) => ({ ...f, ...(typeof changes === "function" ? changes(f) : changes) }));
  const details = (changes) => set((f) => ({ details: { ...f.details, ...changes } }));
  const field = (name) => ({ value: form[name], onChange: (e) => set({ [name]: e.target.value }) });
  const english = (name) => ({ value: form.english[name], lang: "en", onChange: (e) => set((f) => ({ english: { ...f.english, [name]: e.target.value } })) });
  const saving = fetcher.state !== "idle";
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  useUnsavedGuard(dirty && !saving);

  const save = (e) => {
    e.preventDefault();
    fetcher.submit({ form, version: version ?? null }, { method: "post", encType: "application/json" });
  };
  const errors = fetcher.data?.errors;
  const groups = [["season", "Сезонні колекції"], ["category", "Категорії"], ["hidden", "Добірки на головній"]];

  return (
    <form onSubmit={save} className="adm-editor">
      <div className="adm-head">
        <div><Link to="/admin/products" className="adm-link">← Усі товари</Link><h1>{form.title || "Новий товар"}</h1></div>
        {initial.status === "active" && handle && <a className="adm-link" href={productPath(handle)} target="_blank" rel="noreferrer">Подивитися на сайті</a>}
      </div>

      <Card title="Основне">
        <div className="adm-fields">
          <label>Назва<input {...field("title")} maxLength="200" required /></label>
          <fieldset><legend>Статус</legend><div className="adm-segment">
            {Object.entries(STATUSES).map(([key, name]) => (
              <label key={key}><input type="radio" name="status" checked={form.status === key} onChange={() => set({ status: key })} /><span>{name}</span></label>
            ))}
          </div></fieldset>
          <label>Опис<textarea {...field("description")} rows="9" placeholder="Порожній рядок починає новий абзац" /></label>
        </div>
      </Card>

      <details className="adm-card" open={initial.english.description ? true : undefined}>
        <summary>Англійська версія <small>{form.english.description.trim() ? "опис є" : "опису ще немає"}</small></summary>
        <div className="adm-fields">
          <label>Назва<input {...english("title")} maxLength="200" placeholder={englishTitle(form.title) || "Skarlet Dress"} /></label>
          <label>Опис<textarea {...english("description")} rows="9" placeholder="Поки порожньо, на англійській сторінці буде український опис" /></label>
          {(form.details.notes.trim() || form.english.notes) && <label>Примітка біля ціни<textarea {...english("notes")} rows="2" placeholder={form.details.notes.split("\n").map((n) => inEnglish(n.trim())).join(" ")} /></label>}
          <label>Заголовок для пошуковиків<input {...english("seoTitle")} maxLength="200" placeholder={`${form.english.title || englishTitle(form.title)} | DUMKA`} /></label>
          <label>Опис для пошуковиків<textarea {...english("seoDescription")} rows="3" maxLength="500" placeholder="Якщо порожньо, візьмемо початок англійського опису" /></label>
          <p className="hint">Сірий текст у полях підставиться сам. Кольори, склад, догляд і характеристики сайт теж перекладає сам.
            {initial.status === "active" && handle && <> <a href={localPath(productPath(handle), "en")} target="_blank" rel="noreferrer">Подивитися англійською</a></>}</p>
        </div>
      </details>

      <Card title="Фото"><PhotoEditor images={form.images} colors={colorsOf(form.variants)} onChange={(update) => set((f) => ({ images: update(f.images) }))} onBusy={setUploading} /></Card>

      <Card title="Кольори, розміри, ціни">
        <VariantEditor variants={form.variants} onChange={(variants) => set({ variants })} />
        <div className="adm-fields adm-half"><label>Стара ціна, ₴ (буде закреслена)<input {...field("compareAt")} inputMode="decimal" placeholder="Без знижки" /></label></div>
      </Card>

      <Card title="Колекції">
        {groups.map(([kind, name]) => {
          const list = collections.filter((c) => c.kind === kind);
          return list.length > 0 && (
            <fieldset key={kind} className="adm-checks"><legend>{name}</legend>
              {list.map((c) => (
                <label key={c.id}><input type="checkbox" checked={form.collections.includes(c.id)}
                  onChange={(e) => set({ collections: e.target.checked ? [...form.collections, c.id] : form.collections.filter((x) => x !== c.id) })} />{c.title}</label>
              ))}
            </fieldset>
          );
        })}
      </Card>

      <Card title="Склад, догляд, модель">
        <div className="adm-fields">
          <div><p className="adm-label">Склад</p>
            <Pairs rows={form.details.composition} keys={["part", "text"]} labels={["Частина, напр. Підклада", "віскоза 100%"]} onChange={(composition) => details({ composition })} /></div>
          <label>Догляд<input value={form.details.care} onChange={(e) => details({ care: e.target.value })} placeholder="Лише суха хімчистка" /></label>
          <div><p className="adm-label">Параметри моделі на фото, см</p>
            <div className="adm-model">
              {[["height", "Зріст"], ["bust", "Груди"], ["waist", "Талія"], ["hips", "Стегна"], ["size", "Розмір"]].map(([key, name]) => (
                <label key={key}>{name}<input value={form.details.model[key] ?? ""} inputMode={key === "size" ? undefined : "numeric"}
                  onChange={(e) => details({ model: { ...form.details.model, [key]: e.target.value } })} /></label>
              ))}
            </div></div>
          <div><p className="adm-label">Характеристики</p>
            <Pairs rows={form.details.facts} keys={["name", "value"]} labels={["Назва, напр. Рукав", "Довгий"]} onChange={(facts) => details({ facts })} /></div>
          <label>Примітка біля ціни<textarea rows="2" value={form.details.notes} onChange={(e) => details({ notes: e.target.value })} placeholder="Вартість костюму вказано без вартості коміра." /></label>
        </div>
      </Card>

      <details className="adm-card"><summary>Для пошуковиків</summary>
        <div className="adm-fields">
          <label>Заголовок<input {...field("seoTitle")} maxLength="200" placeholder={`${form.title || "Назва"} | DUMKA`} /></label>
          <label>Опис<textarea {...field("seoDescription")} rows="3" maxLength="500" placeholder="Якщо порожньо, візьмемо початок опису товару" /></label>
        </div>
      </details>

      <div className="adm-save">
        <div role="status">
          {errors ? <ul className="adm-error">{errors.slice(0, 4).map((e) => <li key={e}>{e}</li>)}{errors.length > 4 && <li>І ще {errors.length - 4}</li>}</ul>
            : uploading > 0 ? "Завантажуємо фото…" : dirty ? "Є незбережені зміни" : fetcher.data?.saved && "Збережено"}
        </div>
        <button className="button button-solid" disabled={saving || uploading > 0 || (!dirty && id !== "new")}>{saving ? "Зберігаємо…" : "Зберегти"}</button>
      </div>
    </form>
  );
}

export default function Product({ loaderData }) {
  const fetcher = useFetcher({ key: `product-${loaderData.id}` });
  // Після збереження версія змінюється, і форма починає з того, що справді записано в базу.
  return <Editor key={`${loaderData.id}-${loaderData.version}`} loaderData={loaderData} fetcher={fetcher} />;
}
