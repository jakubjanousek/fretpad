import { Play, RefreshCw, Repeat2, Square } from "lucide-react";
import type { Chord, NoteName } from "@/lib/types";
import {
  type Approach,
  approaches,
  ideaCount,
  pitch,
  sharedNote,
  soloMove,
} from "./solo";
import s from "./studio.module.css";
import { spell } from "./study";

function fingering(from: string, to: string, first: number) {
  for (const string of ["E", "B", "G", "D", "A"]) {
    const fret = (note: string) =>
      first + ((pitch(note) - pitch(string) - first + 24) % 12);
    const start = fret(from);
    const end = fret(to);
    if (Math.abs(end - start) <= 6)
      return `${string === "E" ? "high E" : string} string, frets ${start} → ${end}`;
  }
}

export function SoloTips({
  chord,
  next,
  firstFret,
  scale,
  approach,
  choose,
  idea,
  another,
  run,
  responding,
  disabled,
  toggle,
}: {
  chord: Chord;
  next: Chord;
  firstFret: number;
  scale: { name: string; notes: NoteName[] };
  approach: Approach;
  choose: (a: Approach) => void;
  idea: number;
  another: () => void;
  run: "Listen" | "Practice" | undefined;
  responding: boolean;
  disabled: boolean;
  toggle: (mode: "Listen" | "Practice") => void;
}) {
  const move = soloMove(chord, next);
  if (!move) return null;
  const common = chord.notes.flatMap((note) => {
    const match = sharedNote(note, next);
    if (!match) return [];
    return [match === note ? spell(note) : `${spell(note)} = ${spell(match)}`];
  });
  return (
    <section aria-label="Solo tips" className={s.soloTips}>
      <div>
        <strong>
          {spell(chord.symbol)} → {spell(next.symbol)}
        </strong>
        <p>{spell(scale.name)}</p>
        <p>{scale.notes.map(spell).join(" ")}</p>
      </div>
      <div>
        <p>
          Play{" "}
          <b>
            {spell(move.from)} → {spell(move.to)}
          </b>{" "}
          ({fingering(move.from, move.to, firstFret)}).{" "}
          {!move.vamp &&
            `Land on ${spell(move.to)} as ${spell(next.symbol)} starts.`}
        </p>
        <p>
          {move.vamp
            ? "Leave a beat of rest, then repeat with a different rhythm."
            : common.length
              ? `Hold one note across the change instead. Try ${common.join(" or ")}.`
              : "These chords share no notes. Repeat the rhythm as you change pitch."}
        </p>
      </div>
      <div className={s.ideas}>
        <div className={s.choices}>
          {approaches.map((label) => (
            <button
              type="button"
              key={label}
              disabled={disabled || !!run}
              aria-pressed={approach === label}
              onClick={() => choose(label)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={s.phrase}>
          {(["Listen", "Practice"] as const).map((mode) => (
            <button
              type="button"
              key={mode}
              disabled={disabled || (!!run && mode !== run)}
              onClick={() => toggle(mode)}
            >
              {run === mode ? (
                <Square size={14} />
              ) : mode === "Listen" ? (
                <Play size={14} />
              ) : (
                <Repeat2 size={16} />
              )}
              {run === mode ? "Stop solo" : mode}
            </button>
          ))}
          <button type="button" disabled={disabled || !!run} onClick={another}>
            <RefreshCw size={14} />
            Another idea
          </button>
        </div>
        <p aria-live="polite">
          <span>
            Idea {idea + 1} of {ideaCount}
          </span>{" "}
          ·{" "}
          <span>
            {run === "Practice"
              ? responding
                ? "Your turn"
                : "Piano’s turn"
              : run
                ? "Playing once"
                : "Practice alternates piano and you."}
          </span>
        </p>
      </div>
    </section>
  );
}
