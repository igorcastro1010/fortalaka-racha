"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function OpenFortalaka() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const opening = document.querySelector(".fk-app-opening");
    const animation = opening?.getAnimations?.()[0];
    const enter = () => { if (active) router.replace("/"); };

    if (animation) void animation.finished.then(enter, enter);
    else enter();

    return () => { active = false; };
  }, [router]);

  return <Link href="/" prefetch={false} className="min-h-11 content-center rounded-md px-3 text-sm font-bold text-white">Abrir Fortalaka</Link>;
}
