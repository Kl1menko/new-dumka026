import { useEffect, useRef, useState } from "react";
import { useT } from "./i18n.jsx";

// Світла мапа CARTO Positron (та сама, що в mapcn): безкоштовна, без ключа, спокійні сірі тони.
const STYLE = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";

// Бібліотеку (≈250 КБ) вантажимо, лише коли блок наближається до екрана.
export function ShowroomMap({ point, label }) {
  const ref = useRef(null);
  const t = useT();
  const [ready, setReady] = useState(false);
  const help = {
    "CooperativeGesturesHandler.WindowsHelpText": t("Щоб змінити масштаб, тримайте Ctrl і гортайте"),
    "CooperativeGesturesHandler.MacHelpText": t("Щоб змінити масштаб, тримайте ⌘ і гортайте"),
    "CooperativeGesturesHandler.MobileHelpText": t("Рухайте мапу двома пальцями"),
  };
  const helpKey = JSON.stringify(help);

  useEffect(() => {
    const el = ref.current;
    let map;
    let cancelled = false;
    const io = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const [lib, worker] = await Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?url"),
        import("maplibre-gl/dist/maplibre-gl.css")]);
      const maplibregl = lib.Map ? lib : lib.default; // у 6-й версії лише іменовані експорти
      // Воркер віддаємо зі свого сайту: за замовчуванням бібліотека шукає його поруч із собою, а Vite той файл не кладе.
      maplibregl.setWorkerUrl(worker.default);
      if (cancelled) return;
      map = new maplibregl.Map({
        container: el, style: STYLE, center: [point.lng, point.lat], zoom: 15.6,
        // Сторінка гортається як звичайно; мапу рухають двома пальцями або з Ctrl.
        cooperativeGestures: true, attributionControl: { compact: true }, locale: JSON.parse(helpKey),
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      const pin = document.createElement("div");
      pin.className = "map-pin";
      pin.append(document.createElement("i"), Object.assign(document.createElement("span"), { textContent: label }));
      new maplibregl.Marker({ element: pin, anchor: "bottom" }).setLngLat([point.lng, point.lat]).addTo(map);
      map.once("load", () => setReady(true));
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
      map?.remove();
    };
  }, [point.lat, point.lng, label, helpKey]);

  return <div ref={ref} className="map" data-ready={ready || undefined} role="region" aria-label={t("Мапа: як нас знайти")} />;
}
