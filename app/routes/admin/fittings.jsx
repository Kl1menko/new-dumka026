import { data, Link, useFetcher, useSearchParams } from "react-router";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { listFittings, setFittingStatus } from "../../lib/admin-fittings.server.js";
import { FITTING_STATUSES } from "../../lib/admin-labels.js";
import { todayInKyiv } from "../../lib/fitting.js";

export async function loader({ request }) {
  await requireAdmin(request);
  const status = new URL(request.url).searchParams.get("status") ?? "new";
  return { status, today: todayInKyiv(), ...(await listFittings(status === "all" ? null : status)) };
}

export async function action({ request }) {
  await requireAdmin(request);
  const form = await request.formData();
  const ok = await setFittingStatus(Number(form.get("id")), form.get("status"));
  return ok ? { ok } : data({ ok }, { status: 400 });
}

const ACTIONS = { new: "Нова", confirmed: "Підтверджено", done: "Відбулася", cancelled: "Скасовано" };

export const meta = () => [{ title: "Заявки на примірку | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const dateText = (date, today) => {
  const days = Math.round((new Date(date) - new Date(today)) / 86400000);
  const text = new Date(`${date}T12:00:00`).toLocaleDateString("uk-UA", { weekday: "short", day: "numeric", month: "long" });
  return days === 0 ? `Сьогодні, ${text}` : days === 1 ? `Завтра, ${text}` : text;
};

function Request({ r, today }) {
  const fetcher = useFetcher();
  const status = fetcher.formData?.get("status") ?? r.status;
  const past = r.date < today && (status === "new" || status === "confirmed");
  return (
    <li className="adm-fitting">
      <div className="adm-fitting-head">
        <strong>{r.name}</strong>
        <span className={past ? "adm-error" : undefined}>{dateText(r.date, today)}{past && " · дата минула"}</span>
      </div>
      <a href={`tel:${r.phone}`} className="adm-phone">{r.phone}</a>
      {r.note && <p className="adm-note">{r.note}</p>}
      <p className="hint">Заявка від {new Date(r.created).toLocaleString("uk-UA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</p>
      <fetcher.Form method="post" className="adm-status">
        <input type="hidden" name="id" value={r.id} />
        {Object.keys(FITTING_STATUSES).map((key) => (
          <button key={key} name="status" value={key} aria-pressed={status === key} disabled={fetcher.state !== "idle"}>{ACTIONS[key]}</button>
        ))}
      </fetcher.Form>
    </li>
  );
}

export default function Fittings({ loaderData: d }) {
  const [params] = useSearchParams();
  const tabs = { ...FITTING_STATUSES, all: "Усі" };
  const total = Object.values(d.counts).reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="adm-head"><h1>Заявки на примірку</h1></div>
      <nav className="adm-tabs" aria-label="Статус">
        {Object.entries(tabs).map(([key, name]) => (
          <Link key={key} to={key === "new" ? "?" : `?status=${key}`} aria-current={(params.get("status") ?? "new") === key ? "page" : undefined}>
            {name} <span>{key === "all" ? total : d.counts[key] ?? 0}</span>
          </Link>
        ))}
      </nav>
      {d.rows.length ? (
        <ul className="adm-fittings">{d.rows.map((r) => <Request key={r.id} r={r} today={d.today} />)}</ul>
      ) : (
        <p className="adm-empty">{d.status === "new" ? "Нових заявок немає." : "Тут порожньо."} Заявки приходять з форми «Запис на примірку» на сайті.</p>
      )}
    </>
  );
}
