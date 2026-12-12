
import { collectionPath } from "../lib/format.js";
import { Link, T, useT } from "./i18n.jsx";

const MAP = "https://maps.google.com/?daddr=вул.+Шпитальна,+1,+Львів";
const SOCIALS = [
  ["Instagram", "https://www.instagram.com/nadiya_dumka", <g key="i" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><path d="M17.2 6.8h.01" strokeWidth="2.4" strokeLinecap="round" /></g>],
  ["Facebook", "https://www.facebook.com/dumkaprotebe/", <path key="f" fill="currentColor" d="M14 8.5h3V5h-3c-2.5 0-4 1.6-4 4v2H7.5v3.5H10V22h3.5v-7.5h3l.5-3.5h-3.5V9.3c0-.5.2-.8.5-.8z" />],
  ["TikTok", "https://www.tiktok.com/@nadiyadumka", <path key="t" fill="currentColor" transform="translate(2 2) scale(.83)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />],
];

const Socials = () => (
  <ul className="socials">
    {SOCIALS.map(([name, url, icon]) => (
      <li key={name}><a href={url} target="_blank" rel="noreferrer" aria-label={name}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">{icon}</svg></a></li>
    ))}
  </ul>
);

const Showroom = () => (
  <div className="foot-showroom">
    <h2><T>Шоурум у Львові</T></h2>
    <address><T>вул. Шпитальна, 1</T><br /><T>«Магнус», 3-й поверх</T></address>
    <a href={MAP} target="_blank" rel="noreferrer"><T>Як дістатися</T></a>
    <Link to="/fitting" className="button"><T>Записатися на примірку</T></Link>
  </div>
);

export const MenuFooter = () => <div className="foot menu-foot"><Showroom /><Socials /></div>;

export function Footer({ collections }) {
  const t = useT();
  const links = (kind) => collections.filter((c) => c.kind === kind).map((c) => (
    <li key={c.id}><Link to={collectionPath(c.handle)}>{kind === "season" ? c.title.match(/«(.+?)»/)?.[1] ?? c.title : c.title}</Link></li>
  ));
  return (
    <footer className="foot site-foot">
      <div className="foot-grid">
        <div className="foot-brand">
          <Link to="/"><img src="/DUMKA_logo-white.svg" alt="DUMKA by Nadiya Dumka" width="180" height="41" /></Link>
          <p><T>Жіночий одяг з ручною вишивкою. Створюємо у Львові з 2020 року.</T></p>
        </div>
        <nav aria-label={t("Магазин")}><h2><T>Магазин</T></h2><ul><li><Link to="/collections/all"><T>Весь каталог</T></Link></li><li><Link to="/collections/bestsellers"><T>Бестселери</T></Link></li>{links("category")}</ul></nav>
        <nav aria-label={t("Колекції")}><h2><T>Колекції</T></h2><ul>{links("season")}<li><Link to="/pages/stories"><T>Історії колекцій</T></Link></li><li><Link to="/#about"><T>Про бренд</T></Link></li></ul></nav>
        <Showroom />
      </div>
      <div className="foot-bottom"><p>© {new Date().getFullYear()} DUMKA by Nadiya Dumka</p><Socials /></div>
    </footer>
  );
}
