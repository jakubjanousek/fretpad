"use client";

import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { SheetHeader, type Theme } from "@/app/studio/SheetHeader";
import sheet from "@/app/studio/studio.module.css";
import s from "./lesson.module.css";

const lessons = {
  "jazz-blues-in-bb": "Jazz blues in B♭",
  "ii-v-i-in-c": "ii–V–I in C",
  "guide-tones-guitar": "Guide tones on guitar",
};

export function Lesson({
  slug,
  initialTheme,
  title,
  caption,
  intro,
  studioUrl,
  action,
  onOpen,
  children,
}: {
  slug: keyof typeof lessons;
  initialTheme?: Theme;
  title: ReactNode;
  caption: string;
  intro: string;
  studioUrl: string;
  action: string;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const [theme, setTheme] = useState(initialTheme);
  return (
    <div className={sheet.studio} data-theme={theme}>
      <SheetHeader theme={theme} onTheme={setTheme}>
        <span className={s.category}>Jazz guitar practice</span>
      </SheetHeader>
      <main className={s.lesson}>
        <div className={s.intro}>
          <div>
            <p className={s.eyebrow}>{caption}</p>
            <h1>{title}</h1>
            <p>{intro}</p>
          </div>
          <Link className={s.start} href={studioUrl} onClick={onOpen}>
            {action} <ArrowRight size={18} />
          </Link>
        </div>
        {children}
        <nav className={s.related} aria-label="More guitar exercises">
          <span className={s.eyebrow}>More exercises</span>
          {Object.entries(lessons).map(([id, name]) =>
            id === slug ? null : (
              <Link key={id} href={`/exercises/${id}`}>
                {name} <ArrowUpRight size={16} />
              </Link>
            ),
          )}
        </nav>
      </main>
    </div>
  );
}
