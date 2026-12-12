"use client";

import { Moon, Sun } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import s from "./studio.module.css";

export type Theme = "light" | "dark";

export function SheetHeader({
  theme,
  onTheme,
  onBrandClick,
  children,
}: {
  theme?: Theme;
  onTheme: (value: Theme) => void;
  onBrandClick?: () => void;
  children: ReactNode;
}) {
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    if (theme || !window.matchMedia) return;
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, [theme]);
  const dark = theme ? theme === "dark" : systemDark;
  const nextTheme = dark ? "light" : "dark";
  const label = `Switch to ${nextTheme} mode`;
  return (
    <header className={s.header}>
      <a href="/" className={s.brand} onClick={onBrandClick}>
        <Logo />
      </a>
      {children}
      <Button
        type="button"
        className={s.theme}
        variant="ghost"
        size="icon"
        aria-label={label}
        title={label}
        onClick={() => {
          onTheme(nextTheme);
          // biome-ignore lint/suspicious/noDocumentCookie: Persist before an immediate navigation to either page.
          document.cookie = `fretpad-theme=${nextTheme}; Path=/; Max-Age=31536000; SameSite=Lax`;
        }}
      >
        {dark ? (
          <Sun className="size-[18px]" />
        ) : (
          <Moon className="size-[18px]" />
        )}
      </Button>
    </header>
  );
}
