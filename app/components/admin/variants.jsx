import { useState } from "react";
import { SIZES } from "../../lib/format.js";
import { addOption, addVariant, colorsOf, kopiyky, removeOption, sizesOf } from "../../lib/product-form.js";
import { isPlusSize, PLUS_PERCENT, withPlusSizes } from "../../lib/pricing.js";
import { COLORS, swatch } from "../ui.jsx";

export function VariantEditor({ variants, onChange }) {
  const [color, setColor] = useState("");
  const [all, setAll] = useState({ price: "", stock: "" });
  const colors = colorsOf(variants), sizes = sizesOf(variants);
  // XL і більші: ціну рахуємо самі від менших розмірів, поле лише показує її.
  const plus = new Map(withPlusSizes(variants.map((v) => ({ ...v, price: kopiyky(v.price) }))).map((x, i) => [variants[i], x.price]));
  const auto = (v) => isPlusSize(v.size) && plus.get(v) && variants.some((x) => !isPlusSize(x.size) && kopiyky(x.price));
  const patch = (target, changes) => onChange(variants.map((v) => (v === target ? { ...v, ...changes } : v)));
  const addColor = () => {
    const name = color.trim();
    if (!name || colors.some((c) => c.toLowerCase() === name.toLowerCase())) return;
    onChange(addOption(variants, "color", name[0].toUpperCase() + name.slice(1)));
    setColor("");
  };
  const toggleSize = (size) => onChange(sizes.includes(size) ? removeOption(variants, "size", size) : addOption(variants, "size", size));
  const applyAll = () => {
    onChange(variants.map((v) => ({ ...v, ...(all.price && { price: all.price }), ...(all.stock && { stock: all.stock }) })));
    setAll({ price: "", stock: "" });
  };
  // Enter у цих полях не має зберігати весь товар.
  const onEnter = (run) => (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } };

  return (
    <div className="adm-fields">
      <div>
        <p className="adm-label">Кольори</p>
        <div className="adm-chips">
          {colors.map((c) => (
            <span key={c}><i style={{ background: swatch(c) }} />{c}<button type="button" aria-label={`Прибрати колір ${c}`} onClick={() => onChange(removeOption(variants, "color", c))}>×</button></span>
          ))}
        </div>
        <div className="adm-inline">
          <input list="adm-colors" value={color} onChange={(e) => setColor(e.target.value)} onKeyDown={onEnter(addColor)} placeholder="Новий колір" aria-label="Новий колір" maxLength="60" />
          <datalist id="adm-colors">{COLORS.filter((c) => !colors.includes(c)).map((c) => <option key={c} value={c} />)}</datalist>
          <button type="button" className="button" onClick={addColor} disabled={!color.trim()}>Додати</button>
        </div>
      </div>
      <fieldset><legend>Розміри</legend><div className="adm-sizes">
        {[...new Set([...SIZES, ...sizes])].map((s) => <label key={s}><input type="checkbox" checked={sizes.includes(s)} onChange={() => toggleSize(s)} /><span>{s}</span></label>)}
      </div></fieldset>
      {variants.length > 1 && (
        <div>
          <p className="adm-label">Заповнити всі одразу</p>
          <div className="adm-inline">
            <input inputMode="decimal" value={all.price} onChange={(e) => setAll({ ...all, price: e.target.value })} onKeyDown={onEnter(applyAll)} placeholder="Ціна, ₴" aria-label="Ціна для всіх" />
            <input inputMode="numeric" value={all.stock} onChange={(e) => setAll({ ...all, stock: e.target.value })} onKeyDown={onEnter(applyAll)} placeholder="Залишок" aria-label="Залишок для всіх" />
            <button type="button" className="button" onClick={applyAll} disabled={!all.price && !all.stock}>Застосувати</button>
          </div>
        </div>
      )}
      {(colors.length ? colors : [null]).map((c) => {
        const rows = variants.filter((v) => v.color === c).sort((a, b) => sizes.indexOf(a.size) - sizes.indexOf(b.size));
        const absent = sizes.filter((s) => !rows.some((v) => v.size === s));
        return (
          <table key={c ?? ""} className="adm-variants">
            {c && <caption><i style={{ background: swatch(c) }} />{c}</caption>}
            <thead><tr><th scope="col">Розмір</th><th scope="col">Ціна, ₴</th><th scope="col">Залишок</th><th scope="col">Під <br />замовлення</th><th><span className="sr-only">Прибрати</span></th></tr></thead>
            <tbody>
              {rows.map((v) => {
                const name = [c, v.size].filter(Boolean).join(" ") || "товар";
                return (
                  <tr key={v.size ?? ""}>
                    <th scope="row">{v.size ?? "Один"}</th>
                    <td>{auto(v)
                      ? <input value={String(plus.get(v) / 100)} readOnly className="adm-auto" aria-label={`Ціна, ${name}: рахується сама, +${PLUS_PERCENT}%`} title={`+${PLUS_PERCENT}% до менших розмірів`} />
                      : <input inputMode="decimal" value={v.price} onChange={(e) => patch(v, { price: e.target.value })} aria-label={`Ціна, ${name}`} />}</td>
                    <td><input inputMode="numeric" value={v.stock} onChange={(e) => patch(v, { stock: e.target.value })} aria-label={`Залишок, ${name}`} /></td>
                    <td><input type="checkbox" checked={v.backorder} onChange={(e) => patch(v, { backorder: e.target.checked })} aria-label={`Під замовлення, ${name}`} /></td>
                    <td>{variants.length > 1 && <button type="button" className="adm-x" aria-label={`Прибрати ${name}`} onClick={() => onChange(variants.filter((x) => x !== v))}>×</button>}</td>
                  </tr>
                );
              })}
            </tbody>
            {absent.length > 0 && <tfoot><tr><td colSpan="5">Додати: {absent.map((s) => <button key={s} type="button" className="adm-link" onClick={() => onChange(addVariant(variants, c, s))}>{s}</button>)}</td></tr></tfoot>}
          </table>
        );
      })}
      <p className="hint">«Під замовлення» означає, що річ можна купити й тоді, коли залишок 0.</p>
      {sizes.some(isPlusSize) && <p className="hint">Розміри XL і більші коштують на {PLUS_PERCENT}% дорожче: ціна рахується сама від менших розмірів того ж кольору й округлюється до 50 ₴. Стара ціна — так само.</p>}
    </div>
  );
}
