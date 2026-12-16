import { useState } from "react";
import { useFetcher } from "react-router";
import { ProductPicker } from "../../components/admin/product-picker.jsx";
import { Card, SaveBar } from "../../components/admin/ui.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { MAX_POPULAR } from "../../lib/admin-labels.js";
import { getSearchForm, saveSearch } from "../../lib/admin-search.server.js";

export async function loader({ request }) {
  await requireAdmin(request);
  return getSearchForm();
}

export async function action({ request }) {
  await requireAdmin(request);
  await saveSearch((await request.json()).form);
  return { saved: true };
}

export const meta = () => [{ title: "Пошук | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

function Editor({ loaderData: { form: initial, products }, fetcher }) {
  const [form, setForm] = useState(initial);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useUnsavedGuard(dirty && fetcher.state === "idle");
  const hidden = products.filter((p) => form.products.includes(p.id) && p.status === "active" && !p.available);
  return (
    <form className="adm-editor" onSubmit={(e) => { e.preventDefault(); fetcher.submit({ form }, { method: "post", encType: "application/json" }); }}>
      <div className="adm-head"><div><h1>Пошук</h1></div></div>
      <Card title={`Популярне · ${form.products.length}`}>
        <p className="hint adm-intro">
          Товари, які покупець бачить, коли відкриває пошук, ще до того, як щось набере. До {MAX_POPULAR} штук, у порядку, як на сайті.
          У віконці пошуку видно перші шість, на сторінці пошуку — усі. Товар, який закінчився або знятий з продажу, сховається сам.
          Якщо список порожній, показуємо перші чотири бестселери.
        </p>
        {hidden.length > 0 && <p className="hint adm-intro">Зараз не видно, бо немає в наявності: {hidden.map((p) => p.title).join(", ")}.</p>}
        <ProductPicker ids={form.products} known={products} max={MAX_POPULAR} onChange={(list) => setForm({ products: list })} />
      </Card>
      <SaveBar fetcher={fetcher} dirty={dirty} />
    </form>
  );
}

export default function Search({ loaderData }) {
  const fetcher = useFetcher({ key: "search-popular" });
  return <Editor key={JSON.stringify(loaderData.form)} loaderData={loaderData} fetcher={fetcher} />;
}
