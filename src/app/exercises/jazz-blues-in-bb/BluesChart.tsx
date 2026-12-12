"use client";

import { track } from "@vercel/analytics";
import { ArrowRight, Repeat2, Volume2 } from "lucide-react";
import Link from "next/link";
import posthog from "posthog-js";
import { useState } from "react";
import { SheetHeader, type Theme } from "@/app/studio/SheetHeader";
import sheet from "@/app/studio/studio.module.css";
import { spell } from "@/app/studio/study";
import { useAudition } from "@/app/studio/useAudition";
import { Shapes, soundShape } from "@/app/studio/Views";
import { toFlatChordIndex, useVoicingData } from "@/hooks/useVoicingData";
import type { Progression } from "@/lib/types";
import s from "./blues.module.css";

const exercise = "jazz-blues-in-bb";

function trackOpen(section: "full" | "turnaround") {
  track("exercise_studio_open", { exercise, section });
  posthog.capture("exercise_studio_open", { exercise, section });
}

export function BluesChart({
  initialTheme,
  progression,
  tempo,
  fullUrl,
  turnaroundUrl,
}: {
  initialTheme?: Theme;
  progression: Progression;
  tempo: number;
  fullUrl: string;
  turnaroundUrl: string;
}) {
  const [theme, setTheme] = useState(initialTheme);
  const [selected, setSelected] = useState(0);
  const { chords, path } = useVoicingData(progression);
  const audition = useAudition();
  const labels = progression.bars.flatMap((bar, i) =>
    bar.chords.map(() => String(i + 1)),
  );
  const chord = chords[selected];
  const shape = path[selected];
  function hear(index: number) {
    const voicing = path[index];
    if (!voicing) return;
    setSelected(index);
    audition(soundShape(voicing));
    track("exercise_chord_play", { exercise });
    posthog.capture("exercise_chord_play", { exercise });
  }

  return (
    <div className={sheet.studio} data-theme={theme}>
      <SheetHeader theme={theme} onTheme={setTheme}>
        <span className={s.category}>Jazz guitar practice</span>
      </SheetHeader>
      <main className={s.lesson}>
        <div className={s.intro}>
          <div>
            <p className={s.eyebrow}>12-bar blues · 4/4 swing · {tempo} BPM</p>
            <h1>
              Jazz blues <em>in B♭</em>
            </h1>
            <p>
              Tap a chord to hear the guitar voicing. Each dot marks one beat.
            </p>
          </div>
          <Link
            className={s.start}
            href={fullUrl}
            onClick={() => trackOpen("full")}
          >
            Play all 12 bars in Studio <ArrowRight size={18} />
          </Link>
        </div>

        <div className={s.music}>
          <ol className={s.chart} aria-label="B♭ jazz blues chord progression">
            {progression.bars.map((bar, i) => (
              <li key={bar.id}>
                <small>{String(i + 1).padStart(2, "0")}</small>
                {bar.chords.map(({ chord: symbol, beats }, slot) => {
                  const index = toFlatChordIndex(progression, i, slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      aria-label={`Bar ${i + 1}, beat ${1 + slot * beats}, ${symbol}`}
                      aria-pressed={selected === index}
                      onClick={() => hear(index)}
                    >
                      <span>
                        {spell(symbol.slice(0, -1))}
                        <sup>7</sup>
                      </span>
                      <span aria-hidden="true" className={s.beats}>
                        {Array.from({ length: beats }, (_, beat) => (
                          <i key={beat} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </li>
            ))}
          </ol>
          {chord && shape && (
            <aside className={s.voicing} aria-label="Selected guitar voicing">
              <h2 aria-live="polite">
                <Volume2 size={18} /> {spell(chord.symbol)}
              </h2>
              <div className={s.diagram}>
                <Shapes
                  chords={[chord]}
                  labels={[labels[selected] ?? ""]}
                  shapes={[shape]}
                  bar={0}
                  degrees={false}
                  pick={() => hear(selected)}
                />
              </div>
            </aside>
          )}
        </div>

        <section className={s.drill}>
          <div>
            <p className={s.eyebrow}>Bars 09–12</p>
            <h2>Work on the turnaround</h2>
          </div>
          <p>
            Give Cm7 and F7 four beats each. In bars 11 and 12, change chords on
            beats <strong>1</strong> and <strong>3</strong>. Let the last F7
            lead you back to B♭7 at the top of the full chart.
          </p>
          <Link href={turnaroundUrl} onClick={() => trackOpen("turnaround")}>
            <Repeat2 size={19} /> Loop bars 9–12 in Studio
          </Link>
        </section>
      </main>
    </div>
  );
}
