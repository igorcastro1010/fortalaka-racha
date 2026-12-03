"use client";

import Image from "next/image";
import { useSyncExternalStore } from "react";
import { isChristmasSeason, nextChristmasChange } from "@/lib/brand-season.mjs";

function subscribe(onChange: () => void) {
  let timer = 0;
  const refresh = () => {
    window.clearTimeout(timer);
    onChange();
    const now = new Date();
    timer = window.setTimeout(refresh, Math.min(nextChristmasChange(now) - now.getTime() + 20, 2_147_483_647));
  };
  refresh();
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

const serverSnapshot = () => false;

export function ChristmasHat() {
  const christmas = useSyncExternalStore(subscribe, isChristmasSeason, serverSnapshot);
  return christmas ? <Image
    src="/pwa/natal-v2-hat.png"
    alt=""
    aria-hidden="true"
    width={160}
    height={110}
    unoptimized
    loading="eager"
    className="pointer-events-none absolute -top-3.5 left-3 h-auto w-11 max-w-none"
  /> : null;
}
