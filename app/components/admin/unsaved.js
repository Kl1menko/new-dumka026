import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";

// Питає перед виходом зі сторінки, якщо в формі є незбережені зміни.
export function useUnsavedGuard(dirty) {
  const guard = useRef(false);
  guard.current = dirty;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => guard.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Зміни не збережено. Вийти без збереження?")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  useEffect(() => {
    const warn = (e) => guard.current && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
}
