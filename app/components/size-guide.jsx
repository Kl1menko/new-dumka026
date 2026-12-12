import { useState } from "react";

import { findSize, MEASURES, SIZE_CHART } from "../lib/sizes.js";
import { Drawer } from "./drawer.jsx";
import { Link, T, useT } from "./i18n.jsx";

// sizes: розміри цього товару, які можна купити. onPick обирає розмір на сторінці товару.
export function SizeGuide({ sizes, selected, fittingPath, onPick }) {
  const t = useT();
  const [body, setBody] = useState({});
  const found = findSize(body);
  const active = found?.size ?? selected;
  const pick = (e) => {
    onPick(found.size);
    e.currentTarget.closest("dialog").close();
  };
  return (
    <Drawer id="size-guide" className="sheet" label={t("Розмірна сітка")} head={<h2><T>Розмірна сітка</T></h2>}>
      <div className="sheet-body size-guide">
        <div>
          <p><T>Введіть свої мірки в сантиметрах, і ми підкажемо розмір.</T></p>
          <div className="measures">
            {MEASURES.map(([key, name]) => (
              <label key={key}>{t(name)}
                <input type="text" inputMode="numeric" maxLength="3" autoComplete="off" value={body[key] ?? ""}
                  onChange={(e) => setBody({ ...body, [key]: e.target.value.replace(/\D/g, "") })} />
              </label>
            ))}
          </div>
          <div role="status" className="size-result">
            {found?.size && <p><T>Ваш розмір</T> <strong>{found.size}</strong></p>}
            {found?.mixed && <p className="hint"><T>Мірки припадають на різні розміри, тому радимо більший.</T></p>}
            {found?.size && !sizes.includes(found.size) && <p className="hint"><T>Цього розміру зараз немає в наявності.</T></p>}
            {found && !found.size && <p><T>Мірки більші за нашу сітку.</T> <Link to={fittingPath}><T>Запишіться на примірку</T></Link></p>}
          </div>
          {found?.size && sizes.includes(found.size) && <button type="button" className="button button-solid" onClick={pick}>{t("Обрати {size}", { size: found.size })}</button>}
        </div>
        <table>
          <caption className="sr-only"><T>Обхвати в сантиметрах</T></caption>
          <thead><tr><th scope="col"><T>Розмір</T></th>{MEASURES.map(([key, name]) => <th key={key} scope="col">{t("{name}, см", { name: t(name) })}</th>)}</tr></thead>
          <tbody>
            {SIZE_CHART.map((row) => (
              <tr key={row.size} className={row.size === active ? "current" : undefined}>
                <th scope="row">{row.size}</th>{MEASURES.map(([key]) => <td key={key}>{row[key].join("–")}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="how">
          <p><strong><T>Груди.</T></strong> <T>По найповнішому місцю, сантиметр тримайте горизонтально.</T></p>
          <p><strong><T>Талія.</T></strong> <T>По найвужчому місцю.</T></p>
          <p><strong><T>Стегна.</T></strong> <T>По найширшому місцю сідниць.</T></p>
        </div>
      </div>
    </Drawer>
  );
}
