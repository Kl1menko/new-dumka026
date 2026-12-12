import { useImperativeHandle, useRef, useState } from "react";
import { Drawer, openDrawer } from "./drawer.jsx";
import { Image } from "./ui.jsx";
import { useT } from "./i18n.jsx";

const indexAt = (track) => Math.round(track.scrollLeft / track.clientWidth);
const goTo = (track, index, behavior = "instant") => track.scrollTo({ left: index * track.clientWidth, behavior });
const sameFile = (a, b) => a.split("?")[0] === b.split("?")[0];

// На телефоні фото гортаються пальцем, на ПК стоять сіткою. Натискання відкриває їх на весь екран.
export function Gallery({ ref, images, title }) {
  const t = useT();
  const track = useRef(null);
  const zoom = useRef(null);
  const [index, setIndex] = useState(0);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  useImperativeHandle(ref, () => ({
    show(url) {
      const i = url ? images.findIndex((img) => sameFile(img.url, url)) : -1;
      if (i < 0) return;
      const { scrollWidth, clientWidth, children } = track.current;
      if (scrollWidth > clientWidth) goTo(track.current, i, "smooth");
      else children[i].scrollIntoView({ block: "center", behavior: "smooth" });
    },
  }), [images]);

  if (!images.length) return <div className="gallery"><div className="no-image" /></div>;

  const open = (i) => {
    setZoomed(false);
    openDrawer("zoom");
    goTo(zoom.current, i);
  };
  // Наближаємо саме те місце, на яке натиснули.
  const toggle = (e) => {
    const slide = e.currentTarget;
    const box = slide.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    setZoomed(!zoomed);
    if (!zoomed) {
      requestAnimationFrame(() => slide.scrollTo((slide.scrollWidth - slide.clientWidth) * x, (slide.scrollHeight - slide.clientHeight) * y));
    }
  };
  const step = (dir) => {
    setZoomed(false);
    goTo(zoom.current, zoomIndex + dir);
  };

  return (
    <div className="gallery">
      <div className="gallery-track" ref={track} onScroll={(e) => setIndex(indexAt(e.currentTarget))}>
        {images.map((img, i) => (
          <button key={img.url} type="button" onClick={() => open(i)} aria-label={t("Збільшити фото {n} з {all}", { n: i + 1, all: images.length })}>
            <Image src={img.url} alt={img.alt || title} eager={i === 0} sizes="(min-width: 900px) 30vw, 100vw" />
          </button>
        ))}
      </div>
      {images.length > 1 && <p className="gallery-count" aria-hidden="true">{index + 1} / {images.length}</p>}
      <Drawer id="zoom" className="zoom" label={t("Фото: {title}", { title })} head={<p>{zoomIndex + 1} / {images.length}</p>}>
        <div className="zoom-track" ref={zoom} onScroll={(e) => e.target === e.currentTarget && setZoomIndex(indexAt(e.currentTarget))}
          onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }} tabIndex={0} role="region" aria-label={t("Фото товару")}>
          {images.map((img, i) => (
            <div key={img.url} className={`zoom-slide${zoomed && i === zoomIndex ? " zoomed" : ""}`} onClick={toggle}>
              <Image src={img.url} alt={img.alt || title} sizes={zoomed && i === zoomIndex ? "220vw" : "100vw"} />
            </div>
          ))}
        </div>
        {images.length > 1 && (
          <div className="zoom-arrows">
            <button type="button" onClick={() => step(-1)} disabled={zoomIndex === 0} aria-label={t("Попереднє фото")}>←</button>
            <button type="button" onClick={() => step(1)} disabled={zoomIndex === images.length - 1} aria-label={t("Наступне фото")}>→</button>
          </div>
        )}
      </Drawer>
    </div>
  );
}
