import { useMemo } from "react";
import { Link as RouterLink, useLocation } from "react-router";
import { langOf, localPath, translator } from "../lib/i18n.js";

// const t = useT(); t("Кошик"), t("Прибрати {title}", { title }), t.lang
export function useT() {
  const lang = langOf(useLocation().pathname);
  return useMemo(() => translator(lang), [lang]);
}

export const T = ({ children }) => useT()(children);

// Посилання всередині магазину лишаються тією ж мовою. У коді адреси пишемо без /en.
export function Link({ to, ...props }) {
  return <RouterLink to={localPath(to, useT().lang)} {...props} />;
}
