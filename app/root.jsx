import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useMatches,
  useRouteLoaderData,
} from "react-router";
import "@fontsource-variable/montserrat";
import "./app.css";
import { Footer } from "./components/footer.jsx";
import { Header } from "./components/header.jsx";
import { Link, T, useT } from "./components/i18n.jsx";
import { loadCart } from "./lib/cart.server.js";
import { getCollections } from "./lib/catalog.server.js";
import { getStories } from "./lib/stories.server.js";
import { loadWish } from "./lib/wishlist.server.js";
import { langOf, localize, localPath, switchPath } from "./lib/i18n.js";

export async function loader({ request }) {
  const [collections, cart, wishlist, stories] = await Promise.all([
    getCollections(),
    loadCart(request),
    loadWish(request),
    getStories(),
  ]);
  const url = new URL(request.url);
  return {
    ...localize({ collections, cart }, langOf(url.pathname)),
    wishlist,
    stories,
    // За проксі сайт не знає власної адреси, тому на хостингу задаємо SITE_URL.
    origin: process.env.SITE_URL ?? url.origin,
  };
}

export const meta = () => [{ title: "DUMKA by Nadiya Dumka" }];

// Підказує пошуковикам, що це та сама сторінка двома мовами.
function Alternates({ origin }) {
  const { pathname } = useLocation();
  const uk = langOf(pathname) === "en" ? switchPath(pathname) : pathname;
  return [
    ["uk", uk],
    ["en", localPath(uk, "en")],
    ["x-default", uk],
  ].map(([lang, path]) => (
    <link key={lang} rel="alternate" hrefLang={lang} href={origin + path} />
  ));
}

export function Layout({ children }) {
  const data = useRouteLoaderData("root");
  const t = useT();
  const matches = useMatches();
  const page = matches.at(-1)?.loaderData;
  // Колір шапки над першим слайдом. Далі слайдер сам повідомляє, який слайд показано.
  const firstSlide = page?.sections?.[0]?.slides?.[0];
  const heroTone = firstSlide && { tone: firstSlide.tone, mobile: firstSlide.tone_mobile };
  // В адмінці власна шапка, а кошик і футер магазину зайві.
  const shop = !matches.at(-1)?.pathname.startsWith("/admin");
  return (
    <html lang={t.lang}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* Без англійського опису сторінка товару закрита від пошуку, тож і пари не має. */}
        {shop && page && page.translated !== false && data?.origin && (
          <Alternates origin={data.origin} />
        )}
        <Meta />
        <Links />
      </head>
      <body>
        <a className="skip" href="#main">
          <T>Перейти до вмісту</T>
        </a>
        {shop && (
          <Header
            collections={data?.collections ?? []}
            cart={data?.cart ?? { lines: [], count: 0, total: 0 }}
            heroTone={heroTone}
            wishCount={data?.wishlist?.length ?? 0}
            stories={data?.stories ?? []}
          />
        )}
        <main id="main">{children}</main>
        {shop && <Footer collections={data?.collections ?? []} />}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <section className="wrap page">
      <h1>{missing ? <T>Сторінку не знайдено</T> : <T>Щось пішло не так</T>}</h1>
      <p>
        <Link className="button" to="/collections/all">
          <T>До магазину</T>
        </Link>
      </p>
      {import.meta.env.DEV && error instanceof Error && (
        <pre>{error.stack}</pre>
      )}
    </section>
  );
}
