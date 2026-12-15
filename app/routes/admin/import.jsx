import { data, Form, useNavigation } from "react-router";
import { importProducts, parseShopifyCsv } from "../../../scripts/import-shopify.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { getDb } from "../../lib/db.server.js";

export async function loader({ request }) {
  await requireAdmin(request);
  return null;
}

export async function action({ request }) {
  await requireAdmin(request);
  const form = await request.formData();
  const file = form.get("file");
  if (!file?.size) return data({ error: "Оберіть файл CSV" }, { status: 400 });
  // Vercel не приймає запит понад 4,5 МБ.
  if (file.size > 4 * 1024 * 1024) return data({ error: "Файл завеликий, максимум 4 МБ. Експортуйте товари в Shopify частинами (наприклад, за колекціями)." }, { status: 400 });
  let products;
  try {
    products = parseShopifyCsv(await file.text());
  } catch (error) {
    return data({ error: `Не вдалося прочитати файл: ${error.message}` }, { status: 400 });
  }
  if (!products.length) return data({ error: "У файлі немає товарів" }, { status: 400 });
  return importProducts(await getDb(), products);
}

export const meta = () => [{ title: "Імпорт | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

export default function Import({ actionData: r }) {
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <div className="adm-head"><h1>Імпорт із Shopify</h1></div>
      <div className="adm-card">
        <p>У Shopify відкрийте Products → Export, оберіть усі товари й формат CSV. Отриманий файл завантажте сюди.</p>
        <p className="hint">Наявні товари оновляться, нові додадуться. Товари, які ви вже змінювали в цій адмінці, імпорт не зачепить.</p>
        <Form method="post" encType="multipart/form-data" className="adm-fields">
          <label>Файл CSV<input type="file" name="file" accept=".csv,text/csv" required
            onChange={(e) => { const f = e.target.files[0]; e.target.setCustomValidity(f && f.size > 4 * 1024 * 1024 ? "Файл завеликий, максимум 4 МБ. Експортуйте товари частинами." : ""); }} /></label>
          <button className="button button-solid" disabled={busy}>{busy ? "Імпортуємо…" : "Імпортувати"}</button>
        </Form>
        <div role="status">
          {r?.error && <p className="adm-error">{r.error}</p>}
          {r?.imported !== undefined && <p>Готово. Імпортовано товарів: {r.imported}.{r.skipped > 0 && ` Пропущено змінених вами: ${r.skipped}.`}</p>}
        </div>
      </div>
    </>
  );
}
