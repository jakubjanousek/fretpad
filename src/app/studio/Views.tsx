import { ChevronLeft, ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { Note } from "tonal";
import { Button } from "@/components/ui/button";
import { ChordDiagram } from "@/components/voicing/ChordDiagram";
import { getFretNotesForChord } from "@/lib/fretboard";
import { getIntervalName } from "@/lib/theory/chords";
import {
  type Chord,
  type GuitarVoicing,
  type NoteName,
  STANDARD_TUNING,
} from "@/lib/types";
import { type LickNote, strings, tuningMidi } from "./solo";
import s from "./studio.module.css";
import { spell, type Target } from "./study";

const studioPalette = {
  root: "var(--color-orange-500)",
  guideTone: "var(--color-blue-500)",
  chordTone: "var(--color-emerald-500)",
};
export function Fretboard({
  scale,
  sounding,
  chord,
  target,
  firstFret = 0,
  audition,
  degrees,
}: {
  chord: Chord;
  scale?: NoteName[];
  sounding?: LickNote;
  target?: Target;
  firstFret?: number;
  audition: (midi: number[]) => void;
  degrees: boolean;
}) {
  const frets = Array.from({ length: 13 }, (_, i) => i + firstFret);
  const notes = getFretNotesForChord(chord, { numFrets: firstFret + 12 });
  return (
    <section aria-label={`${chord.symbol} fretboard`} className={s.neck}>
      <span />
      {frets.map((f) => (
        <small key={f}>{f}</small>
      ))}
      {STANDARD_TUNING.map((name, i) => (
        <Fragment key={strings[i]}>
          <small>{name}</small>
          {frets.map((fret) => {
            const n = notes.find((n) => n.string === i + 1 && n.fret === fret);
            const midi = (tuningMidi[i] ?? 0) + fret;
            const soundingHere =
              sounding?.string === i && sounding.fret === fret;
            const pitch = soundingHere
              ? sounding.note
              : (chord.notes.find((p) => Note.chroma(p) === midi % 12) ??
                scale?.find((p) => Note.chroma(p) === midi % 12));
            const active =
              !!target &&
              i < 4 &&
              name === target.string &&
              fret === target.fret;
            return (
              <span
                key={fret}
                className={s.wire}
                data-open={fret === 0}
                data-dot={
                  (i === 2 && [3, 5, 7, 9, 15].includes(fret)) ||
                  (fret === 12 && (i === 1 || i === 3))
                }
              >
                {pitch && (
                  <button
                    type="button"
                    className={
                      !n
                        ? "bg-slate-400"
                        : n.isRoot
                          ? "bg-orange-500"
                          : n.isGuideTone
                            ? "bg-blue-500"
                            : "bg-emerald-500"
                    }
                    data-target={active && !sounding}
                    data-sounding={soundingHere}
                    aria-label={`${strings[i]} string, ${fret ? `fret ${fret}` : "open"}, ${pitch}${soundingHere ? ", sounding" : active ? ", target" : ""}`}
                    onClick={() => audition([midi])}
                  >
                    {spell(
                      degrees
                        ? (n?.interval ?? getIntervalName(chord.root, pitch))
                        : pitch,
                    )}
                  </button>
                )}
              </span>
            );
          })}
        </Fragment>
      ))}
    </section>
  );
}

function SymbolName({ name }: { name: string }) {
  if (!name.endsWith("7")) return <>{spell(name)}</>;
  return (
    <>
      {spell(name.slice(0, -1))}
      <sup>7</sup>
    </>
  );
}

export function Score({
  chords,
  labels,
  bar,
  columns = true,
  select,
  children,
}: {
  chords: Chord[];
  labels: string[];
  bar: number;
  columns?: boolean;
  select: (index: number) => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ "--count": chords.length } as React.CSSProperties}>
      <div className={s.bars}>
        {chords.map((c, i) => (
          <button
            type="button"
            key={i}
            aria-label={`Bar ${labels[i]}, ${c.symbol}`}
            data-long={c.symbol.length > 5}
            aria-pressed={i === bar}
            onClick={() => select(i)}
          >
            <small>{labels[i]?.padStart(2, "0")}</small>
            <span>
              <SymbolName name={c.symbol} />
            </span>
          </button>
        ))}
      </div>
      <div className={s.view}>
        {columns && (
          <div aria-hidden="true" className={s.columns}>
            {chords.map((_, i) => (
              <i key={i} data-active={bar === i} />
            ))}
          </div>
        )}

        {children}
      </div>
    </div>
  );
}

export function GuideLines({
  both = false,
  showFrets = false,
  lines,
  bar,
  chords,
  labels,
  start,
  voice,
  onPick,
}: {
  both?: boolean;
  showFrets?: boolean;
  lines: readonly Target[][];
  labels: string[];
  start: number;
  bar: number;
  chords: Chord[];
  voice: number;
  onPick: (voice: 0 | 1, bar: number) => void;
}) {
  const x = (i: number) => ((i + 0.5) * 100) / chords.length;
  // Give a semitone enough room to read, even when both voices barely move.
  const heights = lines.map((line, v) => {
    const frets = line.slice(start, start + chords.length).map((n) => n.fret);
    const min = Math.min(...frets);
    const range = Math.max(...frets) - min;
    const offset = showFrets ? (v === 0 ? 25 : 75) : v === 0 ? 26 : 74;
    const scale = (showFrets ? 12 : 22) / Math.max(range, 2);
    return frets.map((fret) => offset + (min + range / 2 - fret) * scale);
  });
  const y = (v: number, i: number) => heights[v]?.[i] ?? 0;
  return (
    <section className={s.lines} aria-label="Two guide-tone melodies">
      {[0, 1].map((v) => (
        <div
          key={v}
          data-voice={v}
          data-selected={both || v === voice}
          className={s.line}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={chords
                .map((_, i) => {
                  const mid = (i * 100) / chords.length;
                  return i === 0
                    ? `M${x(i)} ${y(v, i)}`
                    : `C${mid} ${y(v, i - 1)} ${mid} ${y(v, i)} ${x(i)} ${y(v, i)}`;
                })
                .join(" ")}
              vectorEffect="non-scaling-stroke"
              fill="none"
              stroke="currentColor"
            />
          </svg>
          {lines[v]
            ?.slice(start, start + chords.length)
            .map(({ note, fret, string }, i) => {
              const chord = chords[i];
              if (!chord) return null;
              const tone = chord.notes.find(
                (pitch) => Note.chroma(pitch) === Note.chroma(note),
              );
              const degree =
                showFrets && tone
                  ? spell(getIntervalName(chord.root, tone))
                  : null;
              return (
                <button
                  type="button"
                  key={i}
                  style={{ left: `${x(i)}%`, top: `${y(v, i)}%` }}
                  aria-pressed={(both || voice === v) && i === bar}
                  aria-label={`Bar ${labels[i]}, ${chord.symbol}, ${note}`}
                  aria-description={
                    degree
                      ? `Degree ${degree}, ${string === "E" ? "high E" : string} string, ${fret ? `fret ${fret}` : "open"}`
                      : undefined
                  }
                  onClick={() => onPick(v === 0 ? 0 : 1, i)}
                >
                  {degree && <small className={s.degree}>{degree}</small>}
                  {spell(note)}
                  {showFrets && (
                    <small className={s.fretLabel}>
                      {string} · {fret || "open"}
                    </small>
                  )}
                </button>
              );
            })}
        </div>
      ))}
    </section>
  );
}

export function soundShape(shape: GuitarVoicing) {
  return shape.positions.flatMap((p) =>
    p.fret < 0 ? [] : [(tuningMidi[p.string - 1] ?? 0) + p.fret],
  );
}

export function Shapes({
  chords,
  shapes,
  labels,
  bar,
  degrees,
  pick,
}: {
  chords: Chord[];
  shapes: (GuitarVoicing | undefined)[];
  labels: string[];
  bar: number;
  degrees: boolean;
  pick: (i: number) => void;
}) {
  return (
    <div className={s.shapes}>
      {chords.map((chord, i) => {
        const shape = shapes[i];
        return (
          <button
            type="button"
            key={i}
            aria-label={`Hear ${chord.symbol} voicing, bar ${labels[i]}`}
            aria-pressed={i === bar}
            disabled={!shape}
            onClick={() => pick(i)}
          >
            {shape ? (
              <ChordDiagram
                palette={studioPalette}
                size="xl"
                root={chord.root}
                voicing={{
                  ...shape,
                  positions: shape.positions.map((p) => ({
                    ...p,
                    note: p.note
                      ? (chord.notes.find(
                          (n) => Note.chroma(n) === Note.chroma(p.note ?? ""),
                        ) ?? p.note)
                      : p.note,
                  })),
                }}
                guideTones={chord.guideTones}
                labelMode={degrees ? "intervals" : "notes"}
              />
            ) : (
              "No shape"
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({
  label,
  children,
  change,
  disabled = false,
}: {
  disabled?: boolean;
  label: string;
  children: React.ReactNode;
  change: (direction: number) => void;
}) {
  return (
    <div className={s.stepper}>
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Previous ${label}`}
        disabled={disabled}
        onClick={() => change(-1)}
      >
        <ChevronLeft />
      </Button>
      {children}
      <Button
        size="icon"
        variant="ghost"
        aria-label={`Next ${label}`}
        disabled={disabled}
        onClick={() => change(1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
