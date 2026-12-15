import { useState } from "react";
import { data, Link, redirect, useFetcher } from "react-router";
import { PhotoButton } from "../../components/admin/photos.jsx";
import { Card, fromLines, ImageField, ListArea, move, SaveBar, Segment, toLines } from "../../components/admin/ui.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { deleteStory, getStoryForm, saveStory } from "../../lib/admin-stories.server.js";
import { imageUrl } from "../../lib/format.js";
import { blockOf, MAX_CHAPTER_IMAGES, STORY_BLOCKS } from "../../lib/story-form.js";

const readId = (value) => {
  if (value === "new") return null;
  if (!/^\d{1,15}$/.test(value)) throw data(null, { status: 404 });
  return Number(value);
};

export async function loader({ params, request }) {
  await requireAdmin(request);
  const result = await getStoryForm(readId(params.id));
  if (!result) throw data(null, { status: 404 });
  return { ...result, id: params.id };
}

export async function action({ params, request }) {
  await requireAdmin(request);
  const id = readId(params.id);
  const body = await request.json();
  if (body.delete && id !== null) {
    await deleteStory(id);
    return redirect("/admin/stories");
  }
  const result = await saveStory(id, body.form ?? {}, body.version ?? null);
  if (result.errors) return data({ errors: result.errors }, { status: 400 });
  return id === null ? redirect(`/admin/stories/${result.id}`) : { saved: true };
}

export const meta = ({ loaderData }) => [{ title: `${loaderData?.form.title || "Нова історія"} | Адмінка DUMKA` }, { name: "robots", content: "noindex" }];

const PUBLISHED = { yes: "Опубліковано", no: "Чернетка" };

// Ключі потрібні лише для списку блоків у формі, у базу вони не йдуть.
let lastKey = 0;
const key = () => `s${++lastKey}`;
const strip = (form) => ({ ...form, blocks: form.blocks.map(({ _key, _new, ...b }) => b) });

// Фото розділу: до чотирьох, у потрібному порядку.
function ChapterImages({ images, onChange, upload }) {
  return (
    <div>
      <p className="adm-label">Фото</p>
      <ul className="adm-photos">
        {images.map((src, i) => (
          <li key={src}>
            <div className="adm-photo"><img src={imageUrl(src, 360)} alt={`Фото ${i + 1}`} /></div>
            <div className="adm-photo-tools">
              <button type="button" onClick={() => onChange(move(images, i, i - 1))} disabled={i === 0} aria-label={`Фото ${i + 1}: ближче до початку`}>←</button>
              <button type="button" onClick={() => onChange(move(images, i, i + 1))} disabled={i === images.length - 1} aria-label={`Фото ${i + 1}: далі`}>→</button>
              <button type="button" onClick={() => onChange(images.filter((x) => x !== src))} aria-label={`Прибрати фото ${i + 1}`}>×</button>
            </div>
          </li>
        ))}
        {images.length < MAX_CHAPTER_IMAGES && (
          <li><PhotoButton {...upload} className="adm-add-photo" onPick={(url) => onChange([...images, url])}>Додати фото</PhotoButton></li>
        )}
      </ul>
      <p className="hint">Без фото розділ буде лише текстом посередині. Одне фото стоїть поруч із текстом, два і більше — сіткою.</p>
    </div>
  );
}

function BlockBody({ block: b, set, upload }) {
  if (b.type === "chapter") {
    return (
      <div className="adm-fields">
        <label>Заголовок<input value={b.title} onChange={(e) => set({ title: e.target.value })} maxLength="200" /></label>
        <label>Текст<ListArea value={b.paragraphs} onChange={(paragraphs) => set({ paragraphs })} rows="6" /></label>
        <p className="hint">Порожній рядок починає новий абзац.</p>
        <ChapterImages images={b.images} onChange={(images) => set({ images })} upload={upload} />
      </div>
    );
  }
  if (b.type === "closing") {
    return (
      <div className="adm-text-block">
        <ImageField label="Фото" hint="Необов'язково." value={b.image} onChange={(image) => set({ image })} upload={upload} />
        <div className="adm-fields">
          <label>Рядки<ListArea value={b.lines} onChange={(lines) => set({ lines })} split={toLines} join={fromLines} rows="8" /></label>
          <p className="hint">Кожен рядок окремо, як вірш.</p>
        </div>
      </div>
    );
  }
  return <p className="hint">Тут з'являться перші вісім речей колекції, обраної на першому екрані, і кнопка «Переглянути всю колекцію».</p>;
}

function Editor({ loaderData: { id, form: start, slug, version, collections }, fetcher }) {
  const [initial] = useState(() => ({ ...start, blocks: start.blocks.map((b) => ({ ...b, _key: key() })) }));
  const [form, setForm] = useState(initial);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [adding, setAdding] = useState("");
  const upload = { onBusy: setUploading, onError: setUploadError };
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const intro = (changes) => setForm((f) => ({ ...f, intro: { ...f.intro, ...changes } }));
  const setBlocks = (fn) => setForm((f) => ({ ...f, blocks: fn(f.blocks) }));
  const dirty = JSON.stringify(strip(form)) !== JSON.stringify(strip(initial));
  useUnsavedGuard(dirty && fetcher.state === "idle");
  const submit = (body) => fetcher.submit(body, { method: "post", encType: "application/json" });
  const hasProducts = form.blocks.some((b) => b.type === "products");
  const addable = Object.keys(STORY_BLOCKS).filter((t) => t !== "products" || !hasProducts);
  const field = (name) => ({ value: form.intro[name], onChange: (e) => intro({ [name]: e.target.value }) });

  return (
    <form className="adm-editor" onSubmit={(e) => { e.preventDefault(); submit({ form: strip(form), version }); }}>
      <div className="adm-head">
        <div><Link to="/admin/stories" className="adm-link">← Усі історії</Link><h1>{form.title || "Нова історія"}</h1></div>
        {slug && initial.published && <a className="adm-link" href={`/pages/${slug}`} target="_blank" rel="noreferrer">Подивитися на сайті</a>}
      </div>

      <Card title="Основне">
        <div className="adm-fields">
          <label>Заголовок сторінки<input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength="200" required placeholder="Колекція «Маки» весна-літо 2026" /></label>
          <Segment label="Статус" options={PUBLISHED} value={form.published ? "yes" : "no"} onChange={(v) => set({ published: v === "yes" })} />
          {slug ? <p className="hint">Адреса на сайті: /pages/{decodeURIComponent(slug)}. Її не змінюємо, щоб не зламати старі посилання.</p>
            : <p className="hint">Адресу сторінки складемо із заголовка. Поки статус «Чернетка», на сайті історію не видно.</p>}
        </div>
      </Card>

      <Card title="Перший екран">
        <div className="adm-text-block">
          <ImageField label="Фото" hint="Вертикальне 4:5. Воно ж на картці в списку колекцій." value={form.intro.image} onChange={(image) => intro({ image })} upload={upload} optional={false} />
          <div className="adm-fields">
            <label>Назва колекції<input {...field("name")} maxLength="120" required placeholder="Маки" /></label>
            <label>Сезон<input {...field("season")} maxLength="80" placeholder="Весна-літо 2026" /></label>
            <label>Колекція в каталозі
              <select {...field("collection")}>
                <option value="">Без кнопки «Переглянути колекцію»</option>
                {collections.map((c) => <option key={c.handle} value={c.handle}>{c.title}</option>)}
              </select>
            </label>
            <label>Текст<textarea {...field("text")} rows="5" maxLength="3000" /></label>
            <label>Коротко для картки<textarea {...field("summary")} rows="3" maxLength="600" placeholder="Два-три речення. Їх видно в списку колекцій і в пошуку Google." /></label>
          </div>
        </div>
      </Card>

      {form.blocks.map((b, i) => {
        const name = STORY_BLOCKS[b.type];
        const note = b.type === "chapter" ? b.title || "Без заголовка" : b.type === "closing" ? b.lines[0] ?? "" : "";
        const image = b.type === "chapter" ? b.images[0] : b.image;
        return (
          <details key={b._key} className="adm-card adm-block" open={b._new || undefined}>
            <summary>
              {image ? <img src={imageUrl(image, 180)} alt="" /> : <span className="adm-slide-empty" />}
              <span>{name}{note && <small>{note}</small>}</span>
              <span className="adm-move">
                <button type="button" className="adm-x" onClick={(e) => { e.preventDefault(); setBlocks((list) => move(list, i, i - 1)); }} disabled={i === 0} aria-label={`${name}: вище`}>↑</button>
                <button type="button" className="adm-x" onClick={(e) => { e.preventDefault(); setBlocks((list) => move(list, i, i + 1)); }} disabled={i === form.blocks.length - 1} aria-label={`${name}: нижче`}>↓</button>
              </span>
            </summary>
            <BlockBody block={b} upload={upload} set={(changes) => setBlocks((list) => list.map((x) => (x._key === b._key ? { ...x, ...changes } : x)))} />
            <div className="adm-row-tools">
              <button type="button" className="adm-link adm-danger" onClick={() => window.confirm(`Прибрати блок «${name}»?`) && setBlocks((list) => list.filter((x) => x._key !== b._key))}>Прибрати блок</button>
            </div>
          </details>
        );
      })}

      <div className="adm-inline adm-add">
        <select value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Який блок додати">
          <option value="">Додати блок…</option>
          {addable.map((t) => <option key={t} value={t}>{STORY_BLOCKS[t]}</option>)}
        </select>
        <button type="button" className="button" disabled={!adding} onClick={() => { setBlocks((list) => [...list, { ...blockOf(adding), _key: key(), _new: true }]); setAdding(""); }}>Додати</button>
      </div>
      <p className="hint">Під першим екраном блоки йдуть у цьому порядку. Розділи з фото чергуються: фото то праворуч, то ліворуч.</p>

      {id !== "new" && (
        <p><button type="button" className="adm-link adm-danger" onClick={() => window.confirm(`Видалити історію «${initial.title}»? Сторінка зникне з сайту, колекція й товари лишаться.`) && submit({ delete: true })}>Видалити історію</button></p>
      )}
      <SaveBar fetcher={fetcher} dirty={dirty || id === "new"} uploading={uploading} extraError={uploadError} />
    </form>
  );
}

export default function Story({ loaderData }) {
  const fetcher = useFetcher({ key: `story-${loaderData.id}` });
  // Після збереження версія змінюється, і форма починає з того, що справді записано в базу.
  return <Editor key={`${loaderData.id}-${loaderData.version}`} loaderData={loaderData} fetcher={fetcher} />;
}
