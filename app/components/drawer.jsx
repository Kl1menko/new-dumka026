import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { useT } from "./i18n.jsx";

export function openDrawer(id) {
  const dialog = document.getElementById(id);
  if (dialog && !dialog.open) {
    dialog.showModal();
    dialog.focus(); // Фокус на самій панелі, щоб хрестик не з'являвся в рамці.
    dialog.dispatchEvent(new Event("drawer-open"));
  }
  return dialog;
}

export const Icon = ({ d, size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d={d} /></svg>
);

// <dialog> сам тримає фокус усередині й закривається клавішею Esc.
export function Drawer({ id, label, className, head, onOpen, keepOpen = false, children }) {
  const t = useT();
  const ref = useRef(null);
  const { key } = useLocation();
  // keepOpen: для фільтрів, що змінюють адресу сторінки, але мають лишатися відкритими.
  useEffect(() => {
    if (!keepOpen) ref.current?.close();
  }, [key, keepOpen]);
  useEffect(() => {
    if (!onOpen) return;
    const dialog = ref.current;
    dialog.addEventListener("drawer-open", onOpen);
    return () => dialog.removeEventListener("drawer-open", onOpen);
  }, [onOpen]);
  const close = () => ref.current.close();
  return (
    <dialog ref={ref} id={id} tabIndex={-1} className={`drawer ${className}`} aria-label={label} onClick={(e) => e.target === ref.current && close()}>
      <div className="drawer-inner">
        <div className="drawer-head">
          {head}
          <button type="button" className="icon-link" aria-label={t("Закрити")} onClick={close}><Icon d="M5 5l14 14M19 5 5 19" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
