import { useEffect, useId, useRef, useState } from "react";
import { useT } from "./i18n.jsx";

// Поле з підказками: місто, відділення, вулиця. load(q, signal) повертає [{ value, label, hint }].
// Обране значення живе у батька (selected), тут лише текст у полі й список.
export function Combobox({ label, selected, onSelect, load, minChars = 0, error, placeholder, disabled, autoComplete = "off", name }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState(selected?.label ?? "");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState("idle"); // idle | loading | failed
  const query = useRef(null);
  const timer = useRef(0);

  // Батько скинув вибір (наприклад, змінили місто): очищаємо й поле.
  useEffect(() => {
    if (!selected) setText((current) => (open ? current : ""));
    else setText(selected.label);
  }, [selected?.value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { clearTimeout(timer.current); query.current?.abort(); }, []);

  function search(q) {
    clearTimeout(timer.current);
    query.current?.abort();
    if (q.trim().length < minChars) {
      setItems([]);
      setState("idle");
      return;
    }
    setState("loading");
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      query.current = controller;
      try {
        const found = await load(q.trim(), controller.signal);
        setItems(found);
        setActive(found.length ? 0 : -1);
        setState("idle");
      } catch (e) {
        if (e.name !== "AbortError") setState("failed");
      }
    }, 250);
  }

  function choose(item) {
    onSelect(item);
    setText(item.label);
    setOpen(false);
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); search(text); return; }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (items.length ? (i + step + items.length) % items.length : -1));
    } else if (e.key === "Enter" && open && items[active]) {
      e.preventDefault();
      choose(items[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  const listId = `${id}-list`;
  const optionId = (i) => `${id}-o${i}`;
  const message = state === "loading" ? t("Шукаємо…")
    : state === "failed" ? t("Нова пошта не відповідає. Спробуйте ще раз за хвилину.")
    : text.trim().length < minChars ? null
    : !items.length ? t("Нічого не знайшли") : null;

  return (
    <div className="combo">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && items[active] ? optionId(active) : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete={autoComplete}
        placeholder={placeholder}
        disabled={disabled}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (selected) onSelect(null);
          setOpen(true);
          search(e.target.value);
        }}
        onFocus={() => {
          if (!selected) { setOpen(true); search(text); }
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {open && (items.length > 0 || message) && (
        <ul id={listId} role="listbox" className="combo-list" aria-label={label}>
          {items.map((item, i) => (
            <li
              key={item.value}
              id={optionId(i)}
              role="option"
              aria-selected={i === active}
              // mousedown, а не click: інакше поле втратить фокус і список закриється раніше.
              onMouseDown={(e) => { e.preventDefault(); choose(item); }}
              onMouseMove={() => setActive(i)}
            >
              {item.label}
              {item.hint && <span>{item.hint}</span>}
            </li>
          ))}
          {!items.length && message && <li className="combo-note" role="presentation">{message}</li>}
        </ul>
      )}
      {error && <span className="error" id={`${id}-error`}>{t(error)}</span>}
    </div>
  );
}
