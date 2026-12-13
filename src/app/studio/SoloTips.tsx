import { Note } from "tonal";
import type { Chord } from "@/lib/types";
import s from "./studio.module.css";
import { spell } from "./study";

function pitch(note: string) {
  return Note.chroma(note) ?? 0;
}

function sharedNote(note: string, chord: Chord) {
  return chord.notes.find((n) => pitch(n) === pitch(note));
}

function soloMove(chord: Chord, next: Chord) {
  const leaving = chord.notes.filter((n) => !sharedNote(n, next));
  const arriving = next.notes.filter((n) => !sharedNote(n, chord));
  if (!leaving.length && !arriving.length) {
    return {
      from: chord.root,
      to: chord.guideTones[0] ?? chord.notes[1] ?? chord.root,
      vamp: true,
    };
  }
  // Prefer notes that distinguish the chords. Break ties in favor of guide tones.
  const starts = leaving.length ? leaving : chord.notes;
  const ends = arriving.length ? arriving : next.notes;
  return starts
    .flatMap((from) =>
      ends.map((to) => {
        const distance = Math.abs(pitch(from) - pitch(to));
        const score =
          Math.min(distance, 12 - distance) * 4 -
          Number(next.guideTones[0] === to) -
          Number(chord.guideTones.includes(from)) -
          Number(next.guideTones.includes(to));
        return { from, to, score, vamp: false };
      }),
    )
    .sort((a, b) => a.score - b.score)[0];
}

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
}: {
  chord: Chord;
  next: Chord;
  firstFret: number;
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
      <strong>
        {spell(chord.symbol)} → {spell(next.symbol)}
      </strong>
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
    </section>
  );
}
