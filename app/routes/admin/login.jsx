import { data, Form, redirect, useNavigation } from "react-router";
import "../../admin.css";
import { canSetUp, createFirstAdmin, getAdmin, login, startSession, validateAccount } from "../../lib/admin-auth.server.js";

// Лише адреси нашої адмінки: інакше посилання на вхід могло б відправити на чужий сайт.
const target = (request) => {
  const to = new URL(request.url).searchParams.get("to") ?? "";
  return /^\/admin(\/(?!login|logout)[^\\]*)?$/.test(to) ? to : "/admin/products";
};

export async function loader({ request }) {
  if (await getAdmin(request)) throw redirect(target(request));
  return { first: await canSetUp() };
}

export async function action({ request }) {
  const { email, password } = Object.fromEntries(await request.formData());
  let id;
  if (await canSetUp()) {
    const error = validateAccount(email, password);
    if (error) return data({ error }, { status: 400 });
    id = await createFirstAdmin(email, password);
  }
  if (!id) {
    const result = await login(email, password);
    if (result.error) return data({ error: result.error }, { status: 401 });
    id = result.id;
  }
  return redirect(target(request), { headers: { "Set-Cookie": await startSession(id) } });
}

export const meta = () => [{ title: "Вхід | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

export default function Login({ loaderData: { first }, actionData }) {
  const busy = useNavigation().state !== "idle";
  return (
    <section className="adm-login">
      <img src="/DUMKA_logo.svg" alt="DUMKA" width="160" height="36" />
      <h1>{first ? "Створіть свій вхід" : "Вхід в адмінку"}</h1>
      {first && <p className="hint">Ця пошта й пароль стануть доступом до адмінки. Пароль щонайменше 8 символів.</p>}
      <Form method="post" className="adm-fields">
        <label>Пошта<input name="email" type="email" autoComplete="username" required /></label>
        <label>Пароль<input name="password" type="password" autoComplete={first ? "new-password" : "current-password"} minLength={first ? 8 : undefined} required /></label>
        {actionData?.error && <p className="adm-error" role="alert">{actionData.error}</p>}
        <button className="button button-solid" disabled={busy}>{first ? "Створити і увійти" : "Увійти"}</button>
      </Form>
    </section>
  );
}
