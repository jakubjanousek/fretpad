import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { Chord, NoteName } from "@/lib/types";
import {
  type LickNote,
  makeLick,
  pitch,
  sharedNote,
  soloMove,
  strings,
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
  tempo,
  disabled,
  audition,
  highlight,
}: {
  chord: Chord;
  next: Chord;
  firstFret: number;
  scale: { name: string; notes: NoteName[] };
  tempo: number;
  disabled: boolean;
  audition: (notes: number[]) => void;
  highlight: (note: LickNote | undefined) => void;
}) {
  const [arpeggio, setArpeggio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState<number>();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: cancel pending notes whenever the musical context changes.
  useEffect(() => {
    function clear() {
      for (const timer of timers.current) clearTimeout(timer);
      timers.current = [];
      highlight(undefined);
    }
    clear();
    setIndex(undefined);
    setPlaying(false);
    return clear;
  }, [chord, next, firstFret, disabled, highlight, tempo, arpeggio]);
  const move = soloMove(chord, next);
  if (!move) return null;
  const lick = makeLick(
    chord,
    scale.notes,
    move.from,
    move.to,
    arpeggio,
    firstFret,
  );
  function stop() {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    setPlaying(false);
    setIndex(undefined);
    highlight(undefined);
  }
  function sound(i: number) {
    const note = lick[i];
    if (!note) return;
    setIndex(i);
    highlight(note);
    audition([note.midi]);
  }
  function play() {
    stop();
    setPlaying(true);
    sound(0);
    const beat = 60000 / tempo;
    // Swing the eighth-note pickup and land on the following downbeat.
    timers.current = [1, 1 + 2 / 3, 2, 3].map((time, i) =>
      setTimeout(() => sound(i + 1), time * beat),
    );
    timers.current.push(setTimeout(stop, 4 * beat));
  }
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
      <div className={s.lick}>
        <div className={s.choices}>
          {["Scale run", "Arpeggio"].map((label, i) => (
            <button
              type="button"
              key={label}
              aria-pressed={arpeggio === Boolean(i)}
              onClick={() => setArpeggio(Boolean(i))}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={s.phrase}>
          <button
            type="button"
            aria-label={playing ? "Stop lick" : "Play lick"}
            disabled={disabled}
            onClick={playing ? stop : play}
          >
            {playing ? <Square size={16} /> : <Play size={16} />}
          </button>
          {lick.map((n, i) => (
            <button
              type="button"
              disabled={disabled}
              key={`${i}-${n.midi}`}
              aria-current={index === i}
              aria-label={`Note ${i + 1}, ${n.note}, ${strings[n.string]} string, fret ${n.fret}`}
              onClick={() => {
                stop();
                sound(i);
                timers.current.push(setTimeout(stop, 650));
              }}
            >
              {spell(n.note)}
              <small>
                {n.string === 0 ? "e" : strings[n.string]}
                {n.fret}
              </small>
            </button>
          ))}
        </div>
        {disabled && <p>Pause backing to preview.</p>}
      </div>
    </section>
  );
}
