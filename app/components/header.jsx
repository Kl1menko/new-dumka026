import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { collectionPath } from "../lib/format.js";
import { langOf, switchPath } from "../lib/i18n.js";
import { CartDrawer } from "./cart.jsx";
import { HERO_TONE } from "./hero.jsx";
import { QuickAddDrawer } from "./quick-add.jsx";
import { StoryCard } from "./stories.jsx";
import { HEART } from "./wishlist.jsx";
import { Drawer, Icon, openDrawer } from "./drawer.jsx";
import { MenuFooter } from "./footer.jsx";
import { openSearch, SearchDrawer } from "./search.jsx";
import { Image } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

const shortTitle = (title) => title.match(/«(.+?)»/)?.[1] ?? title;
const seasonText = (title) => title.replace(/^(Колекція|Collection)\s*/i, "").replace(/«.+?»\s*/, "");

const CollectionCard = ({ c }) => (
  <Link to={collectionPath(c.handle)} className="nav-card">
    <Image src={c.image_url} sizes="260px" /><strong>{shortTitle(c.title)}</strong>
    {shortTitle(c.title) !== c.title && <span>{seasonText(c.title)}</span>}
  </Link>
);

function DesktopNav({ categories, seasons, stories }) {
  const t = useT();
  // Після кліку ховаємо меню, хоча курсор ще над ним.
  const [closed, setClosed] = useState(false);
  const close = () => {
    setClosed(true);
    document.activeElement?.blur();
  };
  return (
    <nav className={closed ? "main-nav nav-closed" : "main-nav"} aria-label={t("Головне меню")}
      onClick={(e) => e.target.closest("a") && close()} onKeyDown={(e) => e.key === "Escape" && close()}
      onPointerLeave={() => setClosed(false)} onFocus={() => setClosed(false)}>
      <div className="nav-item">
        <Link to="/collections/all"><T>Магазин</T></Link>
        <div className="mega">
          <div className="mega-links">
            <Link to="/collections/all" className="mega-all"><T>Весь каталог</T></Link>
            {categories.map((c) => <Link key={c.id} to={collectionPath(c.handle)}>{c.title}</Link>)}
          </div>
          <div className="mega-cards">{seasons.slice(0, 2).map((c) => <CollectionCard key={c.id} c={c} />)}</div>
        </div>
      </div>
      {/* «Колекції» — історії колекцій (/pages/stories), як на старому сайті. */}
      {stories.length > 0 && (
        <div className="nav-item">
          <Link to="/pages/stories"><T>Колекції</T></Link>
          <div className="mega">
            <div className="mega-links"><Link to="/pages/stories" className="mega-all"><T>Усі колекції</T></Link></div>
            <div className="mega-cards">{stories.slice(0, 4).map((s) => <StoryCard key={s.slug} story={s} className="nav-card" sizes="260px" />)}</div>
          </div>
        </div>
      )}
      <div className="nav-item"><Link to="/collections/bestsellers"><T>Бестселери</T></Link></div>
      <div className="nav-item"><Link to="/fitting"><T>Примірка</T></Link></div>
    </nav>
  );
}

// Мова змінює весь документ: меню, кошик і назви приходять із сервера вже перекладеними.
function LanguageLink({ className, full = false }) {
  const { pathname, search } = useLocation();
  const english = langOf(pathname) === "en";
  return (
    <a href={switchPath(pathname) + search} className={className} lang={english ? "uk" : "en"} hrefLang={english ? "uk" : "en"} aria-label={english ? "Українська" : "English"}>
      {full ? (english ? "Українська" : "English") : english ? "UA" : "EN"}
    </a>
  );
}

// Без JavaScript іконки лишаються звичайними посиланнями на сторінки.
const opener = (open) => (event) => {
  event.preventDefault();
  open();
};

function MobileMenu({ categories, seasons }) {
  const t = useT();
  return (
      <Drawer id="menu" label={t("Меню")} className="menu" head={<img src="/DUMKA_logo.svg" alt="" width="120" height="27" />}>
        <button type="button" className="menu-search" onClick={() => { document.getElementById("menu").close(); openSearch(); }}>
          <Icon d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 21 21" /> <T>Пошук</T>
        </button>
        <nav aria-label={t("Мобільне меню")}>
          <div className="menu-seasons">{seasons.slice(0, 4).map((c) => <CollectionCard key={c.id} c={c} />)}</div>
          <div className="menu-main">
            <Link to="/collections/all"><T>Весь каталог</T></Link>
            <Link to="/collections/bestsellers"><T>Бестселери</T></Link>
            <Link to="/wishlist"><T>Обране</T></Link>
            <details open><summary><T>Категорії</T></summary><div>{categories.map((c) => <Link key={c.id} to={collectionPath(c.handle)}>{c.title}</Link>)}</div></details>
            <Link to="/pages/stories"><T>Колекції</T></Link>
          </div>
        </nav>
        <LanguageLink className="menu-lang" full />
        <MenuFooter />
      </Drawer>
  );
}

export function Header({ collections, cart, heroTone, wishCount = 0, stories = [] }) {
  const t = useT();
  const { pathname } = useLocation();
  const overHero = /^\/(en\/?)?$/.test(pathname);
  const [scrolled, setScrolled] = useState(false);
  const [slideTone, setSlideTone] = useState(null);
  useEffect(() => setSlideTone(null), [pathname]);
  useEffect(() => {
    const update = (e) => setSlideTone(e.detail);
    window.addEventListener(HERO_TONE, update);
    return () => window.removeEventListener(HERO_TONE, update);
  }, []);
  const tone = slideTone ?? heroTone;
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 40);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const groups = {
    categories: collections.filter((c) => c.kind === "category"),
    seasons: collections.filter((c) => c.kind === "season"),
  };
  const className = ["header", overHero && "header-fixed", overHero && !scrolled && "header-clear",
    overHero && !scrolled && tone?.tone === "dark" && "header-light",
    overHero && !scrolled && tone?.mobile === "dark" && "header-light-m"].filter(Boolean).join(" ");
  return (
    <>
    <header className={className}>
      {/* На телефоні пошук ліворуч біля меню, щоб праворуч вмістилися обране й кошик. */}
      <div className="header-left">
        <Link to="/collections/all" className="icon-link menu-button" aria-haspopup="dialog" aria-label={t("Меню")} onClick={opener(() => openDrawer("menu"))}>
          <Icon d="M3 8h18M3 16h18" />
        </Link>
        <Link to="/search" className="icon-link search-left" aria-haspopup="dialog" aria-label={t("Пошук")} onClick={opener(openSearch)}><Icon d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 21 21" /></Link>
      </div>
      <Link to="/" className="logo"><img src="/DUMKA_logo.svg" alt="DUMKA by Nadiya Dumka" width="120" height="27" /></Link>
      <DesktopNav {...groups} stories={stories} />
      <div className="header-icons">
        <LanguageLink className="lang-link" />
        <Link to="/search" className="icon-link search-right" aria-haspopup="dialog" aria-label={t("Пошук")} onClick={opener(openSearch)}><Icon d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 21 21" /></Link>
        <Link to="/wishlist" className="icon-link" aria-label={t("Обране, товарів: {n}", { n: wishCount })}>
          <Icon d={HEART} />{wishCount > 0 && <span className="count count-quiet">{wishCount}</span>}
        </Link>
        <Link to="/cart" className="icon-link" aria-haspopup="dialog" aria-label={t("Кошик, товарів: {n}", { n: cart.count })} onClick={opener(() => openDrawer("cart"))}>
          <Icon d="M5 8h14v13H5zM8.5 8V6a3.5 3.5 0 0 1 7 0v2" />{cart.count > 0 && <span className="count">{cart.count}</span>}
        </Link>
      </div>
    </header>
    <MobileMenu {...groups} />
    <SearchDrawer categories={groups.categories} />
    <CartDrawer cart={cart} />
    <QuickAddDrawer />
    </>
  );
}
