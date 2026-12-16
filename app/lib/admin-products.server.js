import { getDb } from "./db.server.js";
import { isPlusSize } from "./pricing.js";
import { colorsOf, htmlToText, sizesOf, slugify, STATUSES } from "./product-form.js";

export const PER_PAGE = 30;

// collection — id колекції: каталог у вікні вибору товарів показує лише її речі.
export async function listProducts({ search = "", status = "", page = 1, collection = null }) {
  const db = await getDb();
  const known = Object.hasOwn(STATUSES, status) ? status : null;
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  const inCollection = Number.isSafeInteger(collection) && collection > 0
    ? `and exists(select 1 from collection_products cp where cp.product_id=p.id and cp.collection_id=${collection})` : "";
  const match = `not exists(select 1 from unnest($1::text[]) t where strpos(lower(p.title || ' ' || p.handle || ' ' ||
    coalesce((select string_agg(v.sku, ' ') from variants v where v.product_id=p.id), '')), t) = 0) ${inCollection}`;
  const [rows, counts] = await Promise.all([
    db.query(`select p.id, p.handle, p.title, p.status,
        (select url from product_images i where i.product_id=p.id order by position, id limit 1) as image,
        min(v.price_uah) as price, max(v.price_uah) as price_max,
        coalesce(sum(greatest(v.stock, 0)), 0)::int as stock, coalesce(bool_or(v.allow_backorder), false) as backorder
      from products p left join variants v on v.product_id=p.id
      where ${match} and ($2::text is null or p.status=$2)
      group by p.id order by p.id desc limit ${PER_PAGE} offset $3::int`, [terms, known, (page - 1) * PER_PAGE]),
    db.query(`select p.status, count(*)::int as n from products p where ${match} group by 1`, [terms]),
  ]);
  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c.n]));
  const all = counts.reduce((n, c) => n + c.n, 0);
  return { rows, counts: { "": all, ...byStatus }, total: known ? byStatus[known] ?? 0 : all };
}

const hryvnia = (minor) => (minor === null || minor === undefined ? "" : String(minor / 100));

// Форма працює з рядками, тому одразу віддаємо її початковий стан.
export async function getProductForm(id) {
  const db = await getDb();
  const collections = await db.query("select id::int, title, kind from collections order by kind, position, id");
  if (id === null) {
    return { collections, form: {
      title: "", status: "draft", description: "", compareAt: "", seoTitle: "", seoDescription: "", english: { title: "", description: "", notes: "", seoTitle: "", seoDescription: "" }, images: [], collections: [],
      variants: [{ id: null, color: null, size: null, price: "", stock: "0", stockWas: null, backorder: false, sku: "" }],
      details: { composition: [], facts: [], notes: "", model: {}, care: "" },
    } };
  }
  const [p] = await db.query("select *, updated_at::text as version from products where id=$1", [id]);
  if (!p) return null;
  const [variants, images, member] = await Promise.all([
    db.query("select * from variants where product_id=$1 order by position, id", [id]),
    db.query("select url, alt from product_images where product_id=$1 order by position, id", [id]),
    db.query("select collection_id::int as id from collection_products where product_id=$1", [id]),
  ]);
  const at = (v, name) => v.option_values[p.options.indexOf(name)] ?? null;
  const d = p.details ?? {};
  return { collections, handle: p.handle, version: p.version, form: {
    title: p.title, status: p.status, description: htmlToText(p.description),
    // Стара ціна з менших розмірів: у XL+ вона вже з надбавкою, і від неї рахувати вдруге не можна.
    compareAt: hryvnia((() => {
      const small = variants.filter((v) => !isPlusSize(at(v, "Розмір")));
      return (small.length ? small : variants).reduce((max, v) => (v.compare_at_uah > (max ?? 0) ? v.compare_at_uah : max), null);
    })()),
    seoTitle: p.seo_title ?? "", seoDescription: p.seo_description ?? "",
    english: {
      title: p.title_en ?? "", description: htmlToText(p.description_en ?? ""), notes: (d.notes_en ?? []).join("\n"),
      seoTitle: p.seo_title_en ?? "", seoDescription: p.seo_description_en ?? "",
    },
    collections: member.map((m) => m.id),
    images: images.map((i) => ({ ...i, color: at(variants.find((v) => v.image_url === i.url) ?? { option_values: [] }, "Колір") })),
    variants: variants.map((v) => ({
      id: Number(v.id), color: at(v, "Колір"), size: at(v, "Розмір"), price: hryvnia(v.price_uah),
      stock: String(v.stock), stockWas: String(v.stock), backorder: v.allow_backorder, sku: v.sku ?? "",
    })),
    details: {
      composition: (d.composition ?? []).map((c) => ({ part: c.part ?? "", text: c.text })),
      facts: (d.facts ?? []).map(([name, value]) => ({ name, value })),
      notes: (d.notes ?? []).join("\n"), model: d.model ?? {}, care: d.care ?? "",
    },
  } };
}

async function freeHandle(tx, title) {
  const base = slugify(title) || "tovar";
  const taken = new Set((await tx.query("select handle from products where handle like $1 || '%'", [base])).map((r) => r.handle));
  let handle = base;
  for (let i = 2; taken.has(handle); i++) handle = `${base}-${i}`;
  return handle;
}

// value приходить із validateProduct. Повертає { id } або { error }.
export async function saveProduct(id, value, version) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const colors = colorsOf(value.variants), sizes = sizesOf(value.variants);
    const options = [colors.length && "Колір", sizes.length && "Розмір"].filter(Boolean);
    const { english } = value;
    const fields = [value.title, value.description, value.status, options, value.seoTitle, value.seoDescription, JSON.stringify(value.details),
      english.title, english.description, english.seoTitle, english.seoDescription];
    if (id === null) {
      [{ id }] = await tx.query(`insert into products (title,description,status,options,seo_title,seo_description,details,
          title_en,description_en,seo_title_en,seo_description_en,handle,edited_at)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now()) returning id`, [...fields, await freeHandle(tx, value.title)]);
    } else {
      const saved = await tx.query(`update products set title=$1, description=$2, status=$3, options=$4, seo_title=$5, seo_description=$6,
          details=$7, title_en=$8, description_en=$9, seo_title_en=$10, seo_description_en=$11,
          updated_at=now(), edited_at=now() where id=$12 and updated_at::text=$13 returning id`, [...fields, id, version]);
      if (!saved.length) return { error: "Товар щойно змінили в іншій вкладці. Оновіть сторінку, щоб не затерти ті зміни." };
    }

    const own = new Set((await tx.query("select id from variants where product_id=$1", [id])).map((v) => Number(v.id)));
    const keep = value.variants.map((v) => v.id).filter((v) => own.has(v));
    await tx.query("delete from variants where product_id=$1 and id <> all($2::bigint[])", [id, keep]);
    // Тимчасові значення, щоб обмін «чорний ↔ білий» не впирався в унікальність.
    await tx.query("update variants set option_values=array['~' || id] where product_id=$1", [id]);
    const photo = (color) => (color && value.images.find((i) => i.color === color)?.url) || null;
    const order = [...value.variants].sort((a, b) => colors.indexOf(a.color) - colors.indexOf(b.color) || sizes.indexOf(a.size) - sizes.indexOf(b.size));
    for (const [i, v] of order.entries()) {
      const row = [[colors.length && v.color, sizes.length && v.size].filter(Boolean), v.sku, v.price, v.compareAt, v.backorder, photo(v.color), i + 1];
      if (own.has(v.id)) {
        // stock = null означає, що його не чіпали: за цей час товар могли купити.
        await tx.query(`update variants set option_values=$1, sku=$2, price_uah=$3, compare_at_uah=$4, allow_backorder=$5, image_url=$6, position=$7,
          stock=coalesce($8::int, stock) where id=$9 and product_id=$10`, [...row, v.stock, v.id, id]);
      } else {
        await tx.query(`insert into variants (option_values,sku,price_uah,compare_at_uah,allow_backorder,image_url,position,stock,product_id)
          values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [...row, v.stock ?? 0, id]);
      }
    }

    await tx.query("delete from product_images where product_id=$1 and url <> all($2::text[])", [id, value.images.map((i) => i.url)]);
    for (const [i, img] of value.images.entries()) {
      await tx.query(`insert into product_images (product_id,url,alt,position) values ($1,$2,$3,$4)
        on conflict (product_id,url) do update set alt=excluded.alt, position=excluded.position`, [id, img.url, img.alt, i + 1]);
    }
    await tx.query("delete from collection_products where product_id=$1 and collection_id <> all($2::bigint[])", [id, value.collections]);
    // Новий товар стає першим у колекції.
    await tx.query(`insert into collection_products (collection_id, product_id, position)
      select c.id, $1, coalesce((select min(position) from collection_products x where x.collection_id=c.id), 0) - 1
      from collections c where c.id = any($2::bigint[]) on conflict do nothing`, [id, value.collections]);
    return { id: Number(id) };
  });
}
