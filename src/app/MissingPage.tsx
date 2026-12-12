"use client";

import { pageview } from "@vercel/analytics";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import { useEffect, useState } from "react";
import { enabled } from "@/lib/analytics";
import s from "./not-found.module.css";
import { SheetHeader, type Theme } from "./studio/SheetHeader";
import sheet from "./studio/studio.module.css";

function reportExit(destination: "home" | "studio") {
  if (enabled() && process.env.NEXT_PUBLIC_POSTHOG_TOKEN) {
    posthog.capture("404_link_click", { destination });
  }
}

export function MissingPage() {
  const [theme, setTheme] = useState<Theme>();
  const path = usePathname();

  useEffect(() => {
    // Reading cookies on the server in the root 404 makes static routes dynamic.
    const saved =
      document.cookie.match(
        /(?:^|; *)fretpad-theme=(dark|light)(?:;|$)/,
      )?.[1] ??
      document.cookie.match(
        /(?:^|; *)fretpad-studio-theme=(dark|light)(?:;|$)/,
      )?.[1];
    if (saved === "dark" || saved === "light") setTheme(saved);
  }, []);

  useEffect(() => {
    // Let the layout's Analytics effect initialize the Vercel event queue first.
    let active = true;
    queueMicrotask(() => {
      if (!active || location.pathname !== path || !enabled()) return;
      pageview({ route: "/404", path: "/404" });
      if (process.env.NEXT_PUBLIC_POSTHOG_TOKEN) posthog.capture("404_view");
    });
    return () => {
      active = false;
    };
  }, [path]);

  return (
    <div className={`${sheet.studio} ${s.page}`} data-theme={theme}>
      <SheetHeader
        theme={theme}
        onTheme={setTheme}
        onBrandClick={() => reportExit("home")}
      >
        <span className={s.status}>Error 404</span>
      </SheetHeader>
      <main className={s.main}>
        <Swing404 />
        <p className={s.label}>Page not found</p>
        <h1>
          This page went <em>solo.</em>
        </h1>
        <p className={s.joke}>We gave it eight bars. It never came back.</p>
        <nav className={s.links} aria-label="Find your way back">
          <Link
            className={s.start}
            href="/studio"
            onClick={() => reportExit("studio")}
          >
            Open Studio <ArrowRight size={18} />
          </Link>
          <Link className={s.home} href="/" onClick={() => reportExit("home")}>
            Back home
          </Link>
        </nav>
      </main>
    </div>
  );
}

function Swing404() {
  return (
    <div className={s.art} aria-hidden="true">
      <svg viewBox="0 0 760 240" fill="currentColor" aria-hidden="true">
        <defs>
          <path
            id="four"
            d="M66 2 118 0 114 110 137 108 136 143 114 143 114 183 70 186 71 145 1 148 0 117ZM75 53 39 112 72 111Z"
            fillRule="evenodd"
          />
          <path
            id="note"
            d="M0 0v42a13 9 -25 1 0 5 7V14l25 -5v25a13 9 -25 1 0 5 7V-7Z"
          />
          <path
            id="star"
            d="M0 -17Q2 -2 13 0Q2 2 0 17Q-2 2 -13 0Q-2 -2 0 -17"
          />
        </defs>
        <g stroke="var(--line)" strokeWidth="1.5" fill="none">
          {[0, 15, 30, 45, 60].map((y) => (
            <path
              key={y}
              transform={`translate(0 ${y})`}
              d="M2 91C92 132 124 44 248 89S420 130 525 88S675 124 758 80"
            />
          ))}
        </g>
        <use href="#four" transform="translate(122 29) rotate(-6 68 93)" />
        <use href="#four" transform="translate(499 26) rotate(5 68 93)" />
        <g className={s.notes}>
          <use
            href="#note"
            transform="translate(68 45) rotate(-14) scale(.85)"
          />
          <use
            href="#note"
            transform="translate(687 108) rotate(15) scale(.96)"
          />
          <use href="#star" transform="translate(271 30) scale(.8)" />
          <use href="#star" transform="translate(473 207)" />
          <use href="#star" transform="translate(91 194) scale(.65)" />
          <use href="#star" transform="translate(660 56) scale(.7)" />
        </g>
      </svg>
      <span className={s.cat} />
    </div>
  );
}
