import { useId, useState } from "react";
import { ProductPicker } from "../../components/admin/product-picker.jsx";
import { ImageField, ListArea, move, SaveBar, Segment, toLines, fromLines } from "../../components/admin/ui.jsx";
import { data, Link, useFetcher } from "react-router";
import { PhotoButton, VideoButton } from "../../components/admin/photos.jsx";
import { useUnsavedGuard } from "../../components/admin/unsaved.js";
import { requireAdmin } from "../../lib/admin-auth.server.js";
import { getHomeForm, saveHome } from "../../lib/admin-pages.server.js";
import { collectionPath, imageUrl, videoUrl } from "../../lib/format.js";
import { ALIGNS, alignName, bannerOf, LAYOUTS, MAX_PRESS, MAX_SLIDES, pressItemOf, SECTION_NAMES, SHOWROOM_POINT, slideOf, TONES, Y } from "../../lib/home.js";
import { parsePoint } from "../../lib/map.js";
import { translator } from "../../lib/i18n.js";

export async function loader({ request }) {
  await requireAdmin(request);
  return getHomeForm();
}

export async function action({ request }) {
  await requireAdmin(request);
  const body = await request.json();
  const result = await saveHome(body.sections, body.version ?? null, body.picks);
  if (result.errors) return data({ errors: result.errors }, { status: 400 });
  return { saved: true };
}

export const meta = () => [{ title: "Головна сторінка | Адмінка DUMKA" }, { name: "robots", content: "noindex" }];

const inEnglish = translator("en");

// Ключі потрібні лише для списків у формі, у базу вони не йдуть.
let lastKey = 0;
const key = () => `k${++lastKey}`;
const withKeys = (sections) => sections.map((s) => ({ ...s, _key: key(), ...(s.slides && { slides: s.slides.map((x) => ({ ...x, _key: key() })) }) }));
const strip = (sections) => sections.map(({ _key, _new, ...s }) => (s.slides ? { ...s, slides: s.slides.map(({ _key: _, ...x }) => x) } : s));

// Дев'ять клітинок: де на фото стоїть текст.
function AlignGrid({ label, value, onChange }) {
  const name = useId();
  return (
    <fieldset><legend className="adm-label">{label} <span className="adm-muted">{alignName(value)}</span></legend>
      <div className="adm-align">
        {ALIGNS.map((a) => (
          <label key={a} title={alignName(a)}>
            <input type="radio" name={name} checked={value === a} onChange={() => onChange(a)} aria-label={alignName(a)} /><span />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Мініатюра того, як виглядатиме блок. Розміри тексту рахуються від ширини рамки.
// На телефоні align — лише висота, а вирівнювання по горизонталі те саме, що на комп'ютері (x).
function Preview({ device, layout = "hero", image, text, title, button, align, x: phoneX, tone }) {
  const [y, x] = device === "phone" ? [align, phoneX] : align.split("-");
  const split = layout !== "hero" && layout !== "wide";
  const words = (
    <div className="adm-frame-text">
      {text && <small>{text}</small>}
      <b>{title || "Заголовок"}</b>
      {button && <span>{button}</span>}
    </div>
  );
  const photo = image ? <img src={imageUrl(image, 720)} alt="" /> : <div className="adm-frame-empty">Немає фото</div>;
  if (split) {
    return (
      <div className={`adm-frame adm-frame-${device} adm-frame-split`} data-reverse={layout === "split-reverse" || undefined}
        data-x={x} data-y={device === "phone" ? "center" : y}>
        <div className="adm-frame-photo">{photo}</div>
        <div className="adm-frame-panel">{words}</div>
      </div>
    );
  }
  return (
    <div className={`adm-frame adm-frame-${device}${layout === "wide" ? " adm-frame-wide" : ""}`} data-x={x} data-y={y} data-tone={tone}>
      {photo}{words}
    </div>
  );
}

function LinkField({ value, onChange, collections }) {
  const options = [["/collections/all", "Весь каталог"], ...collections.map((c) => [collectionPath(c.handle), c.title]), ["/fitting", "Запис на примірку"]];
  const [custom, setCustom] = useState(() => !options.some(([v]) => v === value));
  return (
    <label>Куди веде кнопка
      <select value={custom ? "" : value} onChange={(e) => {
        setCustom(!e.target.value);
        if (e.target.value) onChange(e.target.value);
      }}>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
        <option value="">Інша адреса…</option>
      </select>
      {custom && <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="/products/… або https://…" aria-label="Адреса посилання" />}
    </label>
  );
}

// Фото й розташування для одного екрана: комп'ютера або телефона.
function Screen({ title, hint, preview, photo, onPhoto, fallback, upload, children }) {
  return (
    <div className="adm-screen">
      <p className="adm-label">{title}</p>
      {preview}
      <div className="adm-screen-tools">
        <PhotoButton {...upload} onPick={onPhoto}>{photo ? "Змінити фото" : "Додати фото"}</PhotoButton>
        {photo && fallback !== undefined && <button type="button" className="adm-link" onClick={() => onPhoto("")}>Прибрати</button>}
      </div>
      <p className="hint">{hint}</p>
      {children}
    </div>
  );
}

// fields: [ключ, підпис, тип]. Тип "paragraphs" чи "lines" — текст абзацами або рядками, у базі масив.
function English({ value, fields, onChange }) {
  const filled = fields.some(([k]) => (Array.isArray(value[`${k}_en`]) ? value[`${k}_en`].length : value[`${k}_en`]));
  return (
    <details className="adm-sub">
      <summary>Англійська версія <small>{filled ? "заповнено" : "сайт перекладе сам"}</small></summary>
      <div className="adm-fields">
        {fields.map(([k, label, list]) => (
          <label key={k}>{label}
            {list ? (
              <ListArea lang="en" rows={list === "lines" ? 3 : 6} value={value[`${k}_en`] ?? []} onChange={(v) => onChange({ [`${k}_en`]: v })}
                {...(list === "lines" && { split: toLines, join: fromLines })}
                placeholder={(value[k] ?? []).map((x) => inEnglish(x) === x ? "" : inEnglish(x)).filter(Boolean).join(list === "lines" ? "\n" : "\n\n")} />
            ) : (
              <input lang="en" value={value[`${k}_en`] ?? ""} onChange={(e) => onChange({ [`${k}_en`]: e.target.value })} placeholder={inEnglish(value[k]) || ""} />
            )}
          </label>
        ))}
      </div>
    </details>
  );
}

function SlideEditor({ slide: s, index, count, onChange, onMove, onRemove, collections, upload }) {
  const set = (changes) => onChange({ ...s, ...changes });
  const text = { text: s.text, title: s.title, button: s.button, x: s.align.split("-")[1] };
  return (
    <details className="adm-slide" open={!s.image || undefined}>
      <summary>
        {s.image ? <img src={imageUrl(s.image_mobile || s.image, 180)} alt="" /> : <span className="adm-slide-empty" />}
        <span>Слайд {index + 1}<small>{s.title || "Без заголовка"}</small></span>
      </summary>
      <div className="adm-screens">
        <Screen title="Комп'ютер" hint="Горизонтальне фото, від 2000 px завширшки." photo={s.image} onPhoto={(image) => set({ image })} upload={upload}
          preview={<Preview device="desk" image={s.image} {...text} align={s.align} tone={s.tone} />}>
          <AlignGrid label="Де текст" value={s.align} onChange={(align) => set({ align })} />
          <Segment label="Колір тексту" options={TONES} value={s.tone} onChange={(tone) => set({ tone })} />
        </Screen>
        <Screen title="Телефон" hint={s.image_mobile ? "Вертикальне фото 9:16 або 4:5." : "Поки обрізаємо фото для комп'ютера. Краще додати вертикальне 9:16 або 4:5."}
          photo={s.image_mobile} onPhoto={(image_mobile) => set({ image_mobile })} fallback="" upload={upload}
          preview={<Preview device="phone" image={s.image_mobile || s.image} {...text} align={s.align_mobile} tone={s.tone_mobile} />}>
          <Segment label="Де текст" options={Y} value={s.align_mobile} onChange={(align_mobile) => set({ align_mobile })} />
          <Segment label="Колір тексту" options={TONES} value={s.tone_mobile} onChange={(tone_mobile) => set({ tone_mobile })} />
        </Screen>
      </div>
      <div className="adm-fields adm-slide-fields">
        <label>Надпис над заголовком<input value={s.text} onChange={(e) => set({ text: e.target.value })} maxLength="200" placeholder="Нова колекція «Маки»" /></label>
        <label>Заголовок<input value={s.title} onChange={(e) => set({ title: e.target.value })} maxLength="120" required placeholder="Весна-літо 2026" /></label>
        <label>Текст кнопки<input value={s.button} onChange={(e) => set({ button: e.target.value })} maxLength="40" placeholder="Порожньо — без кнопки" /></label>
        {s.button && <LinkField value={s.link} onChange={(link) => set({ link })} collections={collections} />}
      </div>
      <English value={s} fields={[["text", "Надпис над заголовком"], ["title", "Заголовок"], ["button", "Текст кнопки"]]} onChange={set} />
      <div className="adm-row-tools">
        <button type="button" className="adm-link" onClick={() => onMove(-1)} disabled={index === 0}>Раніше</button>
        <button type="button" className="adm-link" onClick={() => onMove(1)} disabled={index === count - 1}>Пізніше</button>
        <button type="button" className="adm-link adm-danger" onClick={onRemove} disabled={count === 1}>Прибрати слайд</button>
      </div>
    </details>
  );
}

function BannerEditor({ banner: s, onChange, collections, upload }) {
  const set = (changes) => onChange({ ...s, ...changes });
  const wide = s.layout === "wide";
  const text = { text: s.text, title: s.title, button: "Переглянути колекцію", x: s.align.split("-")[1] };
  return (
    <>
      <Segment label="Вигляд" options={LAYOUTS} value={s.layout} onChange={(layout) => set({ layout })} />
      <div className="adm-screens">
        <Screen title="Комп'ютер" hint={wide ? "Горизонтальне фото, від 2000 px завширшки." : "Вертикальне фото 4:5 або 2:3."} photo={s.image} onPhoto={(image) => set({ image })} upload={upload}
          preview={<Preview device="desk" layout={s.layout} image={s.image} {...text} align={s.align} tone={s.tone} />}>
          <AlignGrid label="Де текст" value={s.align} onChange={(align) => set({ align })} />
          {wide && <Segment label="Колір тексту" options={TONES} value={s.tone} onChange={(tone) => set({ tone })} />}
        </Screen>
        <Screen title="Телефон" hint={s.image_mobile ? "Вертикальне фото 4:5." : "Поки показуємо фото для комп'ютера. Можна додати окреме вертикальне 4:5."}
          photo={s.image_mobile} onPhoto={(image_mobile) => set({ image_mobile })} fallback="" upload={upload}
          preview={<Preview device="phone" layout={s.layout} image={s.image_mobile || s.image} {...text} align={wide ? s.align_mobile : "center"} tone={s.tone} />}>
          {wide ? <Segment label="Де текст" options={Y} value={s.align_mobile} onChange={(align_mobile) => set({ align_mobile })} />
            : <p className="hint">На телефоні текст іде під фото.</p>}
        </Screen>
      </div>
      <VideoField banner={s} set={set} upload={upload} />
      <div className="adm-fields adm-slide-fields">
        <label>Колекція
          <select value={s.collection} onChange={(e) => set({ collection: e.target.value })} required>
            {!s.collection && <option value="">Оберіть колекцію</option>}
            {collections.map((c) => <option key={c.handle} value={c.handle}>{c.title}</option>)}
          </select>
        </label>
        <label>Надпис над заголовком<input value={s.text} onChange={(e) => set({ text: e.target.value })} maxLength="200" placeholder="Весна-літо 2026" /></label>
        <label>Заголовок<input value={s.title} onChange={(e) => set({ title: e.target.value })} maxLength="120" required placeholder="Маки" /></label>
      </div>
      <English value={s} fields={[["text", "Надпис над заголовком"], ["title", "Заголовок"]]} onChange={set} />
    </>
  );
}

// Одне відео на банер і галочки, де його показувати. Фото лишається обкладинкою: його видно, поки відео вантажиться,
// тим, у кого вимкнено анімації, і на екрані, де галочки немає.
function VideoField({ banner: s, set, upload }) {
  const nowhere = s.video && !s.video_desk && !s.video_phone;
  return (
    <div className="adm-video">
      <p className="adm-label">Відео</p>
      {s.video && <video src={videoUrl(s.video)} muted loop autoPlay playsInline />}
      <div className="adm-screen-tools">
        <VideoButton {...upload} onPick={(video) => set({ video })}>{s.video ? "Замінити відео" : "Додати відео"}</VideoButton>
        {s.video && <button type="button" className="adm-link" onClick={() => set({ video: "" })}>Прибрати</button>}
      </div>
      {s.video && (
        <fieldset className="adm-checks adm-video-on"><legend>Показувати на</legend>
          <label><input type="checkbox" checked={s.video_desk} onChange={(e) => set({ video_desk: e.target.checked })} />Комп'ютері</label>
          <label><input type="checkbox" checked={s.video_phone} onChange={(e) => set({ video_phone: e.target.checked })} />Телефоні</label>
        </fieldset>
      )}
      {nowhere && <p className="adm-error">Жодної галочки: відео ніде не видно, лишається фото.</p>}
      {s.video && s.video_desk && s.layout === "wide" && <p className="hint">У широкому банері на комп'ютері вертикальне відео сильно обріжеться: видно буде лише смугу з середини.</p>}
      <p className="hint">MP4 до 30 МБ, найкраще 10–20 секунд і до 2 МБ. Грає без звуку, по колу. Там, де галочки немає, лишається фото.</p>
    </div>
  );
}

const TitleField = ({ value, onChange, placeholder }) => (
  <label>Заголовок<input value={value} onChange={(e) => onChange(e.target.value)} maxLength="120" required placeholder={placeholder} /></label>
);

// Добірка товарів (бестселери тощо): товари беремо з колекції-добірки і вибираємо прямо тут.
function PicksEditor({ block: s, set, collections, picks, setPicks, known }) {
  const options = collections.filter((c) => c.kind === "hidden" || c.handle === s.collection);
  const current = collections.find((c) => c.handle === s.collection);
  const ids = picks[s.collection];
  return (
    <>
      <div className="adm-fields adm-slide-fields">
        <TitleField value={s.title} onChange={(title) => set({ title })} placeholder="Наші бестселери" />
        <label>Звідки товари
          <select value={s.collection} onChange={(e) => set({ collection: e.target.value })} required>
            {!s.collection && <option value="">Оберіть добірку</option>}
            {options.map((c) => <option key={c.handle} value={c.handle}>{c.title}</option>)}
          </select>
        </label>
      </div>
      <p className="hint">Добірку можна мати не одну: <Link to="/admin/collections/new" className="adm-link">створіть нову</Link> з типом «Добірка для головної», і вона з'явиться в цьому списку.</p>
      <English value={s} fields={[["title", "Заголовок"]]} onChange={set} />
      {ids ? (
        <div className="adm-sub">
          <p className="adm-label">Товари · {ids.length}</p>
          <p className="hint adm-intro">На головній показуємо перші чотири, решту — за посиланням «Переглянути всі». Порядок тут — це порядок на сайті.</p>
          <ProductPicker key={s.collection} ids={ids} known={known} onChange={(next) => setPicks({ ...picks, [s.collection]: next })} />
        </div>
      ) : current && <p className="hint">Товари цієї колекції змінюються <Link to={`/admin/collections/${current.id}`} className="adm-link">на її сторінці</Link>.</p>}
    </>
  );
}

// Плитки категорій: які саме й у якому порядку.
function TilesEditor({ block: s, set, collections }) {
  const items = s.handles.map((h) => collections.find((c) => c.handle === h)).filter(Boolean);
  const rest = collections.filter((c) => c.kind !== "hidden" && !s.handles.includes(c.handle));
  return (
    <>
      <div className="adm-fields"><TitleField value={s.title} onChange={(title) => set({ title })} placeholder="Категорії" /></div>
      <English value={s} fields={[["title", "Заголовок"]]} onChange={set} />
      <div className="adm-sub">
        <p className="adm-label">Плитки · {items.length}</p>
        <p className="hint adm-intro">Фото плитки — це фото колекції. Змінити його можна в розділі «Колекції».</p>
        <ol className="adm-picked">
          {items.map((c, i) => (
            <li key={c.handle}>
              <span className="adm-num">{i + 1}</span><span className="adm-name">{c.title}</span>
              <span className="adm-move">
                <button type="button" className="adm-x" onClick={() => set({ handles: move(s.handles, i, i - 1) })} disabled={i === 0} aria-label={`${c.title}: вище`}>↑</button>
                <button type="button" className="adm-x" onClick={() => set({ handles: move(s.handles, i, i + 1) })} disabled={i === items.length - 1} aria-label={`${c.title}: нижче`}>↓</button>
                <button type="button" className="adm-x" onClick={() => set({ handles: s.handles.filter((h) => h !== c.handle) })} aria-label={`Прибрати ${c.title}`}>×</button>
              </span>
            </li>
          ))}
        </ol>
        {rest.length > 0 && (
          <label className="adm-picker-search">Додати плитку
            <select value="" onChange={(e) => e.target.value && set({ handles: [...s.handles, e.target.value] })}>
              <option value="">Оберіть категорію чи колекцію</option>
              {rest.map((c) => <option key={c.handle} value={c.handle}>{c.title}</option>)}
            </select>
          </label>
        )}
      </div>
    </>
  );
}

function LookEditor({ block: s, set, looks }) {
  return (
    <>
      <div className="adm-fields adm-slide-fields">
        <TitleField value={s.title} onChange={(title) => set({ title })} placeholder="Зберіть образ" />
        <label>Образ
          <select value={s.look} onChange={(e) => set({ look: e.target.value })} required>
            {!looks.some((l) => l.handle === s.look) && <option value="">Оберіть образ</option>}
            {looks.map((l) => <option key={l.handle} value={l.handle}>{l.title}</option>)}
          </select>
        </label>
      </div>
      <English value={s} fields={[["title", "Заголовок"]]} onChange={set} />
    </>
  );
}

// «Про бренд» і «Шоурум»: фото збоку, заголовок і текст.
function TextEditor({ block: s, set, upload, collections }) {
  const showroom = s.type === "showroom";
  return (
    <>
      <div className="adm-text-block">
        <ImageField label="Фото" hint="Вертикальне 4:5." value={s.image} onChange={(image) => set({ image })} upload={upload} optional={false} />
        <div className="adm-fields">
          <TitleField value={s.title} onChange={(title) => set({ title })} placeholder={showroom ? "Шоурум у Львові" : "Вишивка, що має значення"} />
          {showroom ? (
            <>
              <label>Адреса й години<ListArea value={s.lines} onChange={(lines) => set({ lines })} split={toLines} join={fromLines} rows="4" placeholder={"вул. Шпитальна, 1\n«Магнус», 3-й поверх"} /></label>
              <p className="hint">Кожен рядок окремо.</p>
              <label>Текст кнопки<input value={s.button} onChange={(e) => set({ button: e.target.value })} maxLength="40" placeholder="Порожньо — без кнопки" /></label>
              {s.button && <LinkField value={s.link} onChange={(link) => set({ link })} collections={collections} />}
              <label>Точка на мапі<input value={s.map ?? ""} onChange={(e) => set({ map: e.target.value })} inputMode="decimal" placeholder={SHOWROOM_POINT} /></label>
              <p className="hint">
                Широта й довгота через кому. У Google Maps натисніть правою кнопкою на місце, і перший рядок меню — це координати.
                Порожньо — без мапи.{s.map && parsePoint(s.map) && <> <a className="adm-link" href={`https://www.google.com/maps?q=${encodeURIComponent(s.map)}`} target="_blank" rel="noreferrer">Перевірити точку</a></>}
              </p>
            </>
          ) : (
            <>
              <label>Текст<ListArea value={s.paragraphs} onChange={(paragraphs) => set({ paragraphs })} rows="8" /></label>
              <p className="hint">Порожній рядок починає новий абзац.</p>
            </>
          )}
        </div>
      </div>
      <English value={s} onChange={set} fields={showroom
        ? [["title", "Заголовок"], ["lines", "Адреса й години", "lines"], ["button", "Текст кнопки"]]
        : [["title", "Заголовок"], ["paragraphs", "Текст", "paragraphs"]]} />
    </>
  );
}

// «Медіа про нас»: статті про бренд. Логотип видання, назва, заголовок статті й посилання.
function PressEditor({ block: s, set, upload }) {
  const items = s.items ?? [];
  const setItem = (j, changes) => set({ items: items.map((x, k) => (k === j ? { ...x, ...changes } : x)) });
  return (
    <>
      <div className="adm-fields"><TitleField value={s.title} onChange={(title) => set({ title })} placeholder="Медіа про нас" /></div>
      <English value={s} fields={[["title", "Заголовок"]]} onChange={set} />
      <ol className="adm-press">
        {items.map((x, j) => {
          const name = x.name || `Стаття ${j + 1}`;
          return (
            <li key={j} className="adm-sub">
              <div className="adm-text-block">
                <ImageField label="Логотип" hint="Квадратний, темний на білому." ratio="1/1" value={x.logo} onChange={(logo) => setItem(j, { logo })} upload={upload} optional={false} />
                <div className="adm-fields">
                  <label>Видання<input value={x.name} onChange={(e) => setItem(j, { name: e.target.value })} maxLength="80" placeholder="Harper's Bazaar UA" required /></label>
                  <label>Заголовок статті<input value={x.title} onChange={(e) => setItem(j, { title: e.target.value })} maxLength="200" required /></label>
                  <label>Заголовок англійською<input lang="en" value={x.title_en} onChange={(e) => setItem(j, { title_en: e.target.value })} maxLength="200" placeholder="Порожньо — сайт перекладе сам" /></label>
                  <label>Посилання на статтю<input type="url" inputMode="url" value={x.url} onChange={(e) => setItem(j, { url: e.target.value.trim() })} maxLength="1000" placeholder="https://" required /></label>
                  {/^https?:\/\//.test(x.url) && <a className="adm-link" href={x.url} target="_blank" rel="noreferrer">Відкрити статтю</a>}
                </div>
              </div>
              <div className="adm-row-tools">
                <button type="button" className="adm-link" onClick={() => set({ items: move(items, j, j - 1) })} disabled={j === 0}>Раніше</button>
                <button type="button" className="adm-link" onClick={() => set({ items: move(items, j, j + 1) })} disabled={j === items.length - 1}>Пізніше</button>
                <button type="button" className="adm-link adm-danger" onClick={() => window.confirm(`Прибрати «${name}»?`) && set({ items: items.filter((_, k) => k !== j) })}>Прибрати</button>
              </div>
            </li>
          );
        })}
      </ol>
      {items.length < MAX_PRESS && <button type="button" className="button adm-add" onClick={() => set({ items: [...items, pressItemOf()] })}>Додати статтю</button>}
    </>
  );
}

const NEW_BLOCKS = {
  collection: () => bannerOf(),
  bestsellers: () => ({ type: "bestsellers", title: "", title_en: "", collection: "" }),
  look: () => ({ type: "look", title: "Зберіть образ", title_en: "", look: "" }),
  collections: () => ({ type: "collections", title: "Категорії", title_en: "", handles: [] }),
  story: () => ({ type: "story", title: "", title_en: "", image: "", paragraphs: [], paragraphs_en: [] }),
  showroom: () => ({ type: "showroom", title: "", title_en: "", image: "", lines: [], lines_en: [], button: "Записатися на примірку", button_en: "", link: "/fitting", map: SHOWROOM_POINT }),
  press: () => ({ type: "press", title: "Медіа про нас", title_en: "Press highlights", items: [pressItemOf()] }),
};
// Банерів і добірок може бути кілька, решта блоків — по одному.
const MANY = new Set(["collection", "bestsellers"]);

const summaryOf = (s, picks, known) => {
  if (s.type === "collection") return { image: s.image, note: `${s.title || "Без заголовка"} · ${LAYOUTS[s.layout].toLowerCase()}` };
  if (s.type === "bestsellers") {
    const ids = picks[s.collection] ?? [];
    return { image: known.find((p) => p.id === ids[0])?.image, note: `${s.title || "Без заголовка"}${picks[s.collection] ? ` · ${ids.length} товарів` : ""}` };
  }
  if (s.type === "collections") return { note: `${s.title} · ${s.handles.length} плиток` };
  if (s.type === "press") return { image: s.items?.[0]?.logo, note: `${s.title} · статей: ${s.items?.length ?? 0}` };
  return { image: s.image, note: s.title || "Без заголовка" };
};

function Editor({ loaderData: { sections: initial, collections, looks, picks: initialPicks, version }, fetcher }) {
  const [sections, setSections] = useState(() => withKeys(initial));
  const startPicks = Object.fromEntries(Object.entries(initialPicks).map(([h, list]) => [h, list.map((p) => p.id)]));
  const [picks, setPicks] = useState(startPicks);
  const known = Object.values(initialPicks).flat();
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [adding, setAdding] = useState("");
  const saving = fetcher.state !== "idle";
  const changedPicks = Object.fromEntries(Object.entries(picks).filter(([h, ids]) => JSON.stringify(ids) !== JSON.stringify(startPicks[h])));
  const dirty = JSON.stringify(strip(sections)) !== JSON.stringify(initial) || Object.keys(changedPicks).length > 0;
  useUnsavedGuard(dirty && !saving);

  const upload = { onBusy: setUploading, onError: setUploadError };
  const update = (k, next) => setSections((list) => list.map((s) => (s._key === k ? next : s)));
  const first = sections[0]?.type === "hero" ? 1 : 0;
  const present = new Set(sections.map((s) => s.type));
  const addable = Object.keys(NEW_BLOCKS).filter((t) => MANY.has(t) || !present.has(t));

  const save = (e) => {
    e.preventDefault();
    fetcher.submit({ sections: strip(sections), version, picks: changedPicks }, { method: "post", encType: "application/json" });
  };
  const add = (type) => {
    const block = NEW_BLOCKS[type]();
    if (type === "collection") block.collection = collections.find((c) => c.kind === "season")?.handle ?? "";
    if (type === "bestsellers") block.collection = collections.find((c) => c.kind === "hidden" && !sections.some((s) => s.collection === c.handle))?.handle ?? "";
    setSections((list) => [...list, { ...block, _key: key(), _new: true }]);
    setAdding("");
  };

  return (
    <form onSubmit={save} className="adm-editor adm-home">
      <div className="adm-head">
        <h1>Головна сторінка</h1>
        <a className="adm-link" href="/" target="_blank" rel="noreferrer">Подивитися на сайті</a>
      </div>

      {sections.map((s, i) => {
        if (s.type === "hero") {
          const setSlides = (slides) => update(s._key, { ...s, slides });
          return (
            <section key={s._key} className="adm-card">
              <h2>{SECTION_NAMES.hero}</h2>
              <p className="hint adm-intro">Слайди змінюються самі кожні 6 секунд, клієнтка може гортати їх пальцем. Перший слайд видно одразу, тому на нього найважливішу колекцію.</p>
              {s.slides.map((slide, j) => (
                <SlideEditor key={slide._key} slide={slide} index={j} count={s.slides.length} collections={collections} upload={upload}
                  onChange={(next) => setSlides(s.slides.map((x) => (x._key === slide._key ? next : x)))}
                  onMove={(step) => setSlides(move(s.slides, j, j + step))}
                  onRemove={() => window.confirm(`Прибрати слайд ${j + 1}?`) && setSlides(s.slides.filter((x) => x._key !== slide._key))} />
              ))}
              {s.slides.length < MAX_SLIDES && (
                <button type="button" className="button adm-add" onClick={() => setSlides([...s.slides, { ...slideOf(), _key: key() }])}>Додати слайд</button>
              )}
            </section>
          );
        }
        const name = SECTION_NAMES[s.type] ?? "Блок";
        const set = (changes) => update(s._key, { ...s, ...changes });
        const props = { block: s, set, collections, upload };
        const body = s.type === "collection" ? <BannerEditor banner={s} collections={collections} upload={upload} onChange={(next) => update(s._key, next)} />
          : s.type === "bestsellers" ? <PicksEditor {...props} picks={picks} setPicks={setPicks} known={known} />
          : s.type === "collections" ? <TilesEditor {...props} />
          : s.type === "look" ? <LookEditor {...props} looks={looks} />
          : s.type === "story" || s.type === "showroom" ? <TextEditor {...props} />
          : s.type === "press" ? <PressEditor {...props} />
          : null;
        const { image, note } = body ? summaryOf(s, picks, known) : { note: s.title };
        return (
          <details key={s._key} className="adm-card adm-block" open={s._new || undefined}>
            <summary>
              {image ? <img src={imageUrl(image, 180)} alt="" /> : <span className="adm-slide-empty" />}
              <span>{name}{note && <small>{note}</small>}</span>
              <span className="adm-move">
                <button type="button" className="adm-x" onClick={(e) => { e.preventDefault(); setSections((list) => move(list, i, i - 1)); }} disabled={i <= first} aria-label={`${name}: вище`}>↑</button>
                <button type="button" className="adm-x" onClick={(e) => { e.preventDefault(); setSections((list) => move(list, i, i + 1)); }} disabled={i === sections.length - 1} aria-label={`${name}: нижче`}>↓</button>
              </span>
            </summary>
            {body ?? <p className="hint">Цей блок поки змінюється лише через розробника. Тут можна змінити його місце на сторінці.</p>}
            <div className="adm-row-tools">
              <button type="button" className="adm-link adm-danger" onClick={() => window.confirm(`Прибрати блок «${name}» з головної?`) && setSections((list) => list.filter((x) => x._key !== s._key))}>Прибрати блок</button>
            </div>
          </details>
        );
      })}

      {addable.length > 0 && (
        <div className="adm-inline adm-add">
          <select value={adding} onChange={(e) => setAdding(e.target.value)} aria-label="Який блок додати">
            <option value="">Додати блок…</option>
            {addable.map((t) => <option key={t} value={t}>{SECTION_NAMES[t]}</option>)}
          </select>
          <button type="button" className="button" disabled={!adding} onClick={() => add(adding)}>Додати</button>
        </div>
      )}
      <p className="hint">Стрілками ↑ ↓ можна змінити порядок блоків. Новий блок з'являється внизу сторінки.</p>

      <SaveBar fetcher={fetcher} dirty={dirty} uploading={uploading} extraError={uploadError} />
    </form>
  );
}

export default function Home({ loaderData }) {
  const fetcher = useFetcher({ key: "home-page" });
  // Після збереження версія змінюється, і форма починає з того, що справді записано в базу.
  return <Editor key={loaderData.version ?? "new"} loaderData={loaderData} fetcher={fetcher} />;
}
