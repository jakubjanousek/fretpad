"use client";

import { Play, Square } from "lucide-react";
import posthog from "posthog-js";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { guideLines } from "@/app/studio/chart";
import type { Theme } from "@/app/studio/SheetHeader";
import { spell, type Target } from "@/app/studio/study";
import { useAudition } from "@/app/studio/useAudition";
import { soundShape } from "@/app/studio/Views";
import { useVoicingData } from "@/hooks/useVoicingData";
import { buildStudioUrl, type StudioExercise } from "@/lib/studioUrl";
import type { Progression } from "@/lib/types";
import { Lesson } from "./Lesson";
import s from "./lesson.module.css";
import t from "./strings.module.css";

type Voice = 0 | 1;
type Preview = Voice | "both";
const strings = ["High E", "B"] as const;

export function StringStudy({
  initialTheme,
  slug,
  title,
  intro,
  progression,
  lines,
  studio,
  tasks,
  drill,
  children,
}: {
  initialTheme?: Theme;
  slug: "ii-v-i-in-c" | "guide-tones-guitar";
  title: ReactNode;
  intro: string;
  progression: Progression;
  lines?: readonly [Target[], Target[]];
  studio: StudioExercise & { tempo: number };
  tasks: [string, string];
  drill: string;
  children: ReactNode;
}) {
  const { chords, path } = useVoicingData(progression);
  const voices = useMemo(() => lines ?? guideLines(chords), [lines, chords]);
  const audition = useAudition();
  const [voice, setVoice] = useState<Voice>(0);
  const [bar, setBar] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  // Keep the selected target visible even when Studio hides landing notes by default.
  const exercise = { ...studio, voice, task: tasks[voice], landing: true };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function stop() {
    clearTimeout(timer.current);
    setPreview(null);
  }
  function toggle(part: Preview) {
    stop();
    if (preview === part) return;
    if (part !== "both") setVoice(part);
    posthog.capture("exercise_line_play", {
      exercise: slug,
      section: part === "both" ? "both" : part === 0 ? "upper" : "lower",
    });
    setPreview(part);
    const notes = part === "both" ? voices : [voices[part]];
    function tick(index: number) {
      if (index >= chords.length) {
        stop();
        return;
      }
      setBar(index);
      audition(notes.flatMap((line) => line[index]?.midi ?? []));
      timer.current = setTimeout(() => tick(index + 1), 60000 / studio.tempo);
    }
    tick(0);
  }

  function control(part: Preview, label: string) {
    const playing = preview === part;
    const Icon = playing ? Square : Play;
    return (
      <button
        type="button"
        className={t.play}
        aria-label={`${playing ? "Stop" : "Play"} ${label}`}
        onClick={() => toggle(part)}
      >
        <Icon size={14} fill="currentColor" />
        {part === "both"
          ? playing
            ? "Stop preview"
            : "Play both strings"
          : strings[part]}
      </button>
    );
  }

  return (
    <Lesson
      slug={slug}
      initialTheme={initialTheme}
      title={title}
      caption={`4 bars · 4/4 swing · ${studio.tempo} BPM`}
      intro={intro}
      studioUrl={buildStudioUrl(exercise)}
      action={
        studio.view === "fretboard"
          ? "Open fretboard in Studio"
          : "Practise in Studio"
      }
      onOpen={() => {
        stop();
        posthog.capture("exercise_studio_open", {
          exercise: slug,
          section: "full",
        });
      }}
    >
      <section className={t.score} aria-label="Four-bar guitar exercise">
        <div className={t.row}>
          <span className={s.eyebrow}>Chord</span>
          {chords.map((chord, i) => (
            <button
              type="button"
              key={i}
              className={t.chord}
              aria-label={`Bar ${i + 1}, ${chord.symbol}`}
              aria-pressed={i === bar}
              onClick={() => {
                stop();
                setBar(i);
                const shape = path[i];
                if (shape) audition(soundShape(shape));
              }}
            >
              {spell(chord.symbol)}
            </button>
          ))}
        </div>
        {([0, 1] as const).map((v) => (
          <div className={t.row} key={v} data-string={v}>
            {control(v, `${strings[v]} string`)}
            {voices[v].map(({ note, fret, midi }, i) => {
              const position = fret ? `Fret ${fret}` : "Open";
              const role = chords[i]?.guideTones[0] === note ? "3rd" : "7th";
              return (
                <button
                  key={i}
                  className={t.target}
                  type="button"
                  aria-label={`Bar ${i + 1}, ${strings[v]} string, ${note}, ${position}, ${role}`}
                  aria-pressed={
                    i === bar && (preview === "both" || v === voice)
                  }
                  data-current={i === bar}
                  onClick={() => {
                    stop();
                    setBar(i);
                    setVoice(v);
                    audition([midi]);
                  }}
                >
                  <span>{spell(note)}</span>
                  <small>
                    {position} <i>·</i> {role}
                  </small>
                </button>
              );
            })}
          </div>
        ))}
      </section>
      <section className={s.drill}>
        <div>
          <p className={s.eyebrow}>Try it on guitar</p>
          <h2>{drill}</h2>
        </div>
        <p>{children}</p>
        {control("both", "both strings")}
      </section>
    </Lesson>
  );
}
