import { FITTING_STATUSES } from "./admin-labels.js";
import { getDb } from "./db.server.js";

// Нові й підтверджені — за бажаною датою (найближчі вгорі), решта — найсвіжіші вгорі.
export async function listFittings(status) {
  const db = await getDb();
  const known = Object.hasOwn(FITTING_STATUSES, status) ? status : null;
  const [rows, counts] = await Promise.all([
    db.query(`select id::int, name, phone, preferred_date::text as date, note, status, created_at::text as created
      from fitting_requests where ($1::text is null or status=$1)
      order by case when status in ('new','confirmed') then 0 else 1 end,
        case when status in ('new','confirmed') then preferred_date end, created_at desc
      limit 300`, [known]),
    db.query("select status, count(*)::int as n from fitting_requests group by 1"),
  ]);
  return { rows, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) };
}

export async function setFittingStatus(id, status) {
  if (!Object.hasOwn(FITTING_STATUSES, status) || !Number.isSafeInteger(id)) return false;
  const db = await getDb();
  return (await db.query("update fitting_requests set status=$2 where id=$1 returning id", [id, status])).length > 0;
}

export async function countNewFittings() {
  const db = await getDb();
  return (await db.query("select count(*)::int as n from fitting_requests where status='new'"))[0].n;
}
