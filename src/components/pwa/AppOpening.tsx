"use client";

import { useEffect, useState, type ReactNode } from "react";

export function AppOpening({ children }: { children: ReactNode }) {
  const [opening, setOpening] = useState(0);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
    let wasHidden = document.visibilityState === "hidden";

    function onVisibilityChange() {
      const hidden = document.visibilityState === "hidden";
      if (wasHidden && !hidden && !reducedMotion.matches &&
          (standalone.matches || navigatorWithStandalone.standalone === true)) {
        setOpening(value => value + 1);
      }
      wasHidden = hidden;
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  return <div key={opening} aria-hidden="true" className="fk-app-opening" data-opening={opening}>{children}</div>;
}
