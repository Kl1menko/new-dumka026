import { useEffect, useRef } from "react";
import { data, useFetcher } from "react-router";
import { Card } from "../../components/admin/ui.jsx";
import { addAdmin, changePassword, listAdmins, removeAdmin, requireAdmin } from "../../lib/admin-auth.server.js";

export async function loader({ request }) {
  const me = await requireAdmin(request);
  return { me: Number(me.id), admins: await listAdmins() };
}

export async function action({ request }) {
  const me = await requireAdmin(request);
  const form = Object.fromEntries(await request.formData());
  const result = form.intent === "password" ? await changePassword(Number(me.id), form.current, form.password, request)
    : form.intent === "add" ? await addAdmin(form.email, form.password)
    : form.intent === "remove" ? await removeAdmin(Number(form.id), Number(me.id))
    : { error: "Невідома дія" };
  return result.error ? data({ intent: form.intent, error: result.error }, { status: 400 }) : { intent: form.intent, ok: true };
}

export const meta = () => [{ title: "Акаунт | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const when = (iso) => (iso ? new Date(iso).toLocaleString("uk-UA", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : null);

// Форма з власним fetcher: після успіху очищаємо поля й показуємо підтвердження.
function useForm() {
  const fetcher = useFetcher();
  const form = useRef(null);
  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) form.current?.reset();
  }, [fetcher.state, fetcher.data]);
  return { fetcher, form, busy: fetcher.state !== "idle", result: fetcher.state === "idle" ? fetcher.data : null };
}

function PasswordForm() {
  const { fetcher, form, busy, result } = useForm();
  return (
    <fetcher.Form method="post" ref={form} className="adm-fields adm-half">
      <input type="hidden" name="intent" value="password" />
      <label>Поточний пароль<input name="current" type="password" autoComplete="current-password" required /></label>
      <label>Новий пароль<input name="password" type="password" autoComplete="new-password" minLength="8" required /></label>
      <div role="status">{result?.error ? <p className="adm-error">{result.error}</p> : result?.ok && <p>Пароль змінено. На інших пристроях доведеться увійти знову.</p>}</div>
      <button className="button button-solid" disabled={busy}>{busy ? "Зберігаємо…" : "Змінити пароль"}</button>
    </fetcher.Form>
  );
}

function AddForm() {
  const { fetcher, form, busy, result } = useForm();
  return (
    <fetcher.Form method="post" ref={form} className="adm-fields adm-half">
      <input type="hidden" name="intent" value="add" />
      <label>Пошта<input name="email" type="email" autoComplete="off" required /></label>
      <label>Пароль<input name="password" type="text" autoComplete="new-password" minLength="8" required spellCheck="false" /></label>
      <p className="hint">Щонайменше 8 символів. Передайте пароль людині особисто, вона зможе змінити його тут же.</p>
      <div role="status">{result?.error ? <p className="adm-error">{result.error}</p> : result?.ok && <p>Адміна додано.</p>}</div>
      <button className="button" disabled={busy}>{busy ? "Додаємо…" : "Додати адміна"}</button>
    </fetcher.Form>
  );
}

function AdminRow({ a, me }) {
  const fetcher = useFetcher();
  return (
    <li>
      <span className="adm-name">{a.email}{a.id === me && " (ви)"}
        <small>{a.last_login ? `Останній вхід: ${when(a.last_login)}` : `Додано ${when(a.created)}`}</small>
      </span>
      {a.id !== me && (
        <fetcher.Form method="post" onSubmit={(e) => { if (!window.confirm(`Забрати доступ до адмінки в ${a.email}?`)) e.preventDefault(); }}>
          <input type="hidden" name="intent" value="remove" />
          <input type="hidden" name="id" value={a.id} />
          <button className="adm-link adm-danger" disabled={fetcher.state !== "idle"}>Забрати доступ</button>
        </fetcher.Form>
      )}
    </li>
  );
}

export default function Account({ loaderData: { me, admins } }) {
  return (
    <>
      <div className="adm-head"><h1>Акаунт</h1></div>
      <Card title="Пароль"><PasswordForm /></Card>
      <Card title="Хто має доступ">
        <ul className="adm-rows">{admins.map((a) => <AdminRow key={a.id} a={a} me={me} />)}</ul>
      </Card>
      <Card title="Новий адмін"><AddForm /></Card>
    </>
  );
}
