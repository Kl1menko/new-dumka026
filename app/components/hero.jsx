import { useEffect, useRef, useState } from "react";
import { videoUrl } from "../lib/format.js";
import { Image } from "./ui.jsx";
import { Link, T, useT } from "./i18n.jsx";

// Шапка над першим екраном перефарбовується разом зі слайдом.
export const HERO_TONE = "dumka:hero-tone";

// Відео вантажиться, лише коли блок підходить до екрана, і стає на паузу, коли зник.
// Хто просив менше руху чи заощаджує трафік, бачить лише фото.
// only: "phone" чи "desk" — відео для одного типу екрана: на іншому воно сховане й не вантажиться.
const SCREENS = { phone: "(max-width: 899px)", desk: "(min-width: 900px)" };
function LazyVideo({ src, only }) {
  const ref = useRef(null);
  const [load, setLoad] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || navigator.connection?.saveData) return;
    const watch = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && (!only || matchMedia(SCREENS[only]).matches)) {
        setLoad(true);
        el.play().catch(() => {}); // браузер може не дати запустити — тоді лишається фото
      } else el.pause();
    }, { rootMargin: "200px 0px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, [only]);
  return (
    <video ref={ref} src={load ? videoUrl(src) : undefined} muted loop playsInline autoPlay preload="none" aria-hidden="true"
      data-ready={ready || undefined} data-only={only} onPlaying={() => setReady(true)} />
  );
}

// Фото лишається під відео: його видно, поки відео вантажиться або коли анімації вимкнено.
// desk / phone — на яких екранах показувати відео (галочки банера). Де галочки немає, лишається фото.
export function Media({ image, mobile, video, desk = true, phone = true, ...props }) {
  const only = desk && phone ? undefined : desk ? "desk" : phone ? "phone" : null;
  return (
    <>
      <Image src={image} mobile={mobile} {...props} />
      {video && only !== null && <LazyVideo key={video} src={video} only={only} />}
    </>
  );
}

function Slide({ slide: s, index, count, active, seen }) {
  const t = useT();
  const [y, x] = s.align.split("-");
  const Heading = index === 0 ? "h1" : "h2";
  return (
    <div className={active ? "hero-slide is-active" : "hero-slide"} data-x={x} data-y={y} data-ym={s.align_mobile}
      data-tone={s.tone} data-tone-m={s.tone_mobile} inert={!active} aria-hidden={!active}
      role={count > 1 ? "group" : undefined} aria-roledescription={count > 1 ? t("слайд") : undefined}
      aria-label={count > 1 ? t("{n} з {count}", { n: index + 1, count }) : undefined}>
      <div className="hero-media">
        <Media image={s.image} mobile={s.image_mobile} video={seen ? s.video : null} eager={index === 0} />
      </div>
      <div className="hero-text">
        {s.text && <p className="hero-kicker">{s.text}</p>}
        <Heading className="hero-title">{s.title}</Heading>
        <div className="hero-actions">
          {s.button && s.link && <Link to={s.link} className="button button-solid">{s.button}</Link>}
          <Link to="/collections/all" className="text-link"><T>Весь каталог</T></Link>
        </div>
      </div>
    </div>
  );
}

// Слайди змінюються, коли смужка під активним доходить до кінця: пауза в CSS зупиняє і смужку, і показ.
// Хто вимкнув анімації в системі, гортає сам: смужки стоять, автопоказу немає.
export function Hero({ slides }) {
  const t = useT();
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(() => new Set([0]));
  const touch = useRef(null);
  const dots = useRef(null);
  const count = slides.length;
  const slide = slides[current];

  const go = (i) => {
    const next = (i + count) % count;
    setCurrent(next);
    setSeen((s) => (s.has(next) ? s : new Set(s).add(next)));
    return next;
  };
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(HERO_TONE, { detail: { tone: slide.tone, mobile: slide.tone_mobile } }));
  }, [slide]);

  const swipe = {
    onTouchStart: (e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; },
    onTouchEnd: (e) => {
      if (!touch.current || count < 2) return;
      const dx = e.changedTouches[0].clientX - touch.current[0];
      const dy = e.changedTouches[0].clientY - touch.current[1];
      touch.current = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) go(current + (dx < 0 ? 1 : -1));
    },
  };
  const arrows = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    dots.current.children[go(current + step)].focus();
  };

  return (
    <section className={paused ? "hero is-paused" : "hero"} data-tone={slide.tone} data-tone-m={slide.tone_mobile}
      aria-roledescription={count > 1 ? t("карусель") : undefined} aria-label={count > 1 ? t("Головні новини") : undefined} {...swipe}>
      {slides.map((s, i) => (
        <Slide key={i} slide={s} index={i} count={count} active={i === current} seen={seen.has(i)} />
      ))}
      {count > 1 && (
        <div className="hero-controls">
          <div className="hero-dots" ref={dots} onKeyDown={arrows}>
            {slides.map((s, i) => (
              <button key={i} type="button" aria-label={t("Слайд {n}: {title}", { n: i + 1, title: s.title })}
                aria-current={i === current ? "true" : undefined} tabIndex={i === current ? 0 : -1} onClick={() => go(i)}>
                <span>{i === current && <i key={current} onAnimationEnd={() => go(current + 1)} />}</span>
              </button>
            ))}
          </div>
          <button type="button" className="hero-pause" onClick={() => setPaused((p) => !p)}
            aria-label={paused ? t("Продовжити показ") : t("Зупинити показ")}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d={paused ? "M4 2.5v11L13.5 8z" : "M4.5 3h2v10h-2zM9.5 3h2v10h-2z"} fill="currentColor" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
}
