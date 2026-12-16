import { useState } from "react";
import { data, Link, redirect, useFetcher } from "react-router";
import { ProductPicker } from "../../components/admin/product-picker.jsx";
import { Card, ImageField, SaveBar, Segment } from "../../components/admin/ui.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { deleteCollection, getCollectionForm, saveCollection, validateCollection } from "../../lib/admin-collections.server.js";
import { KINDS } from "../../lib/admin-labels.js";
import { collectionPath } from "../../lib/format.js";
import { translator } from "../../lib/i18n.js";

const readId = (value) => {
  if (value === "new") return null;
  if (!/^\d{1,15}$/.test(value)) throw data(null, { status: 404 });
  return Number(value);
};

export async function loader({ params, request }) {
  await requireAdmin(request);
  const result = await getCollectionForm(readId(params.id));
  if (!result) throw data(null, { status: 404 });
  return { ...result, id: params.id };
}

export async function action({ params, request }) {
  await requireAdmin(request);
  const id = readId(params.id);
  const body = await request.json();
  if (body.delete && id !== null) {
    await deleteCollection(id);
    return redirect("/admin/collections");
  }
  const { value, errors } = validateCollection(body.form ?? {});
  if (errors.length) return data({ errors }, { status: 400 });
  const result = await saveCollection(id, value);
  if (result.error) return data({ errors: [result.error] }, { status: 404 });
  return id === null ? redirect(`/admin/collections/${result.id}`) : { saved: true };
}

export const meta = ({ loaderData }) => [{ title: `${loaderData?.form.title || "Нова колекція"} | Адмінка DUMKA` }, { name: "robots", content: "noindex" }];

const inEnglish = translator("en");

function Editor({ loaderData: { id, form: initial, handle, products }, fetcher }) {
  const [form, setForm] = useState(initial);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useUnsavedGuard(dirty && fetcher.state === "idle");
  const submit = (body) => fetcher.submit(body, { method: "post", encType: "application/json" });
  return (
    <form className="adm-editor" onSubmit={(e) => { e.preventDefault(); submit({ form }); }}>
      <div className="adm-head">
        <div><Link to="/admin/collections" className="adm-link">← Усі колекції</Link><h1>{form.title || "Нова колекція"}</h1></div>
        {handle && <a className="adm-link" href={collectionPath(handle)} target="_blank" rel="noreferrer">Подивитися на сайті</a>}
      </div>
      <Card title="Основне">
        <div className="adm-fields">
          <label>Назва<input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength="120" required /></label>
          <label>Назва англійською<input lang="en" value={form.title_en} onChange={(e) => set({ title_en: e.target.value })} maxLength="120" placeholder={inEnglish(form.title) || ""} /></label>
          <Segment label="Де показувати" options={KINDS} value={form.kind} onChange={(kind) => set({ kind })} />
          {handle && <p className="hint">Адреса на сайті: {decodeURIComponent(collectionPath(handle))}. Її не змінюємо, щоб не зламати старі посилання.</p>}
        </div>
      </Card>
      <Card title="Фото">
        <ImageField value={form.image} onChange={(image) => set({ image })} upload={{ onBusy: setUploading, onError: setUploadError }}
          hint="Для меню й плиток категорій, вертикальне 4:5. Без фото візьмемо фото першого товару." />
      </Card>
      <Card title={`Товари · ${form.products.length}`}>
        <p className="hint adm-intro">Порядок тут — це порядок на сайті. Для «Бестселерів» на головній показуємо перші чотири.
          {id !== "new" && form.kind !== "hidden" && <> Зручніше розставляти фото: <Link to={`/admin/grid?c=${id}`} className="adm-link">сітка цієї колекції</Link>.</>}</p>
        <ProductPicker ids={form.products} known={products} onChange={(products) => set({ products })} />
      </Card>
      {id !== "new" && (
        <p><button type="button" className="adm-link adm-danger" onClick={() => window.confirm(`Видалити колекцію «${initial.title}»? Товари лишаться, зникне лише сама колекція.`) && submit({ delete: true })}>Видалити колекцію</button></p>
      )}
      <SaveBar fetcher={fetcher} dirty={dirty || id === "new"} uploading={uploading} extraError={uploadError} />
    </form>
  );
}

export default function Collection({ loaderData }) {
  const fetcher = useFetcher({ key: `collection-${loaderData.id}` });
  // Після збереження форма починає з того, що записано в базу.
  return <Editor key={`${loaderData.id}-${JSON.stringify(loaderData.form)}`} loaderData={loaderData} fetcher={fetcher} />;
}
