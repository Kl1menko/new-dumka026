import { useState } from "react";
import { data, Link, redirect, useFetcher } from "react-router";
import { ProductPicker } from "../../components/admin/product-picker.jsx";
import { Card, ImageField, SaveBar, Segment } from "../../components/admin/ui.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { deleteLook, getLookForm, saveLook, validateLook } from "../../lib/admin-looks.server.js";
import { MAX_LOOK_ITEMS } from "../../lib/admin-labels.js";

const readId = (value) => {
  if (value === "new") return null;
  if (!/^\d{1,15}$/.test(value)) throw data(null, { status: 404 });
  return Number(value);
};

export async function loader({ params, request }) {
  await requireAdmin(request);
  const result = await getLookForm(readId(params.id));
  if (!result) throw data(null, { status: 404 });
  return { ...result, id: params.id };
}

export async function action({ params, request }) {
  await requireAdmin(request);
  const id = readId(params.id);
  const body = await request.json();
  if (body.delete && id !== null) {
    const result = await deleteLook(id);
    return result.error ? data({ errors: [result.error] }, { status: 409 }) : redirect("/admin/looks");
  }
  const { value, errors } = validateLook(body.form ?? {});
  if (errors.length) return data({ errors }, { status: 400 });
  const result = await saveLook(id, value);
  if (result.error) return data({ errors: [result.error] }, { status: 404 });
  return id === null ? redirect(`/admin/looks/${result.id}`) : { saved: true };
}

export const meta = ({ loaderData }) => [{ title: `${loaderData?.form.title || "Новий образ"} | Адмінка DUMKA` }, { name: "robots", content: "noindex" }];

const ACTIVE = { yes: "Показувати", no: "Вимкнено" };

function Editor({ loaderData: { id, form: initial, products, onHome }, fetcher }) {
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
        <div><Link to="/admin/looks" className="adm-link">← Усі образи</Link><h1>{form.title || "Новий образ"}</h1></div>
        {onHome && <a className="adm-link" href="/" target="_blank" rel="noreferrer">Подивитися на головній</a>}
      </div>
      <Card title="Основне">
        <div className="adm-text-block">
          <ImageField label="Фото образу" hint="Вертикальне 4:5, усі речі в кадрі." value={form.image} onChange={(image) => set({ image })}
            upload={{ onBusy: setUploading, onError: setUploadError }} optional={false} />
          <div className="adm-fields">
            <label>Назва<input value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength="120" required placeholder="Velour Poetry" /></label>
            <Segment label="На сайті" options={ACTIVE} value={form.active ? "yes" : "no"} onChange={(v) => set({ active: v === "yes" })} />
            <p className="hint">{onHome ? "Цей образ зараз стоїть на головній." : "Щоб показати образ, на сторінці «Головна» додайте блок «Образ» і оберіть його там."}</p>
          </div>
        </div>
      </Card>
      <Card title={`Речі · ${form.products.length}`}>
        <p className="hint adm-intro">Від двох до {MAX_LOOK_ITEMS} речей, у порядку, як на сайті. Якщо хоч одна закінчиться або буде знята з продажу, образ тимчасово сховається сам.</p>
        <ProductPicker ids={form.products} known={products} max={MAX_LOOK_ITEMS} onChange={(list) => set({ products: list })} />
      </Card>
      {id !== "new" && (
        <p><button type="button" className="adm-link adm-danger" onClick={() => window.confirm(`Видалити образ «${initial.title}»? Товари лишаться.`) && submit({ delete: true })}>Видалити образ</button></p>
      )}
      <SaveBar fetcher={fetcher} dirty={dirty || id === "new"} uploading={uploading} extraError={uploadError} />
    </form>
  );
}

export default function Look({ loaderData }) {
  const fetcher = useFetcher({ key: `look-${loaderData.id}` });
  // Після збереження форма починає з того, що записано в базу.
  return <Editor key={`${loaderData.id}-${JSON.stringify(loaderData.form)}`} loaderData={loaderData} fetcher={fetcher} />;
}
