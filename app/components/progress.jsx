import { useEffect, useState } from "react";
import { useNavigation } from "react-router";

// Тонка смуга вгорі, поки відкривається наступна сторінка.
// Швидкі переходи (до 150 мс) її не показують, щоб нічого не блимало.
// idle — сховано, loading — повільно росте до ~85%, done — добігає до кінця й тане.
export function NavigationProgress() {
  const busy = useNavigation().state !== "idle";
  const [phase, setPhase] = useState("idle");

  useEffect(() => {
    if (busy) {
      const timer = setTimeout(() => setPhase("loading"), 150);
      return () => clearTimeout(timer);
    }
    setPhase((p) => (p === "loading" ? "done" : "idle"));
  }, [busy]);

  useEffect(() => {
    if (phase !== "done") return;
    const timer = setTimeout(() => setPhase("idle"), 500);
    return () => clearTimeout(timer);
  }, [phase]);

  return <div className="nav-progress" data-phase={phase} aria-hidden="true" />;
}
