import { Note, Scale } from "tonal";
import { getScaleTypeName } from "@/lib/theory/scales";
import type { Chord, NoteName } from "@/lib/types";

export const tuningMidi = [64, 59, 55, 50, 45, 40] as const;
export const strings = ["High E", "B", "G", "D", "A", "Low E"];

export function recommendScale(chord: Chord, chords: Chord[]) {
  const chart = new Set(chords.flatMap((c) => c.notes.map(pitch)));
  return (
    chord.suggestedScales
      .map((name) => {
        const notes = Scale.get(`${chord.root} ${getScaleTypeName(name)}`)
          .notes as NoteName[];
        const pitches = new Set(notes.map(pitch));
        if (!chord.notes.every((n) => pitches.has(pitch(n)))) return null;
        return {
          name,
          notes,
          overlap: [...chart].filter((p) => pitches.has(p)).length,
        };
      })
      .filter((s) => s !== null)
      .sort((a, b) => b.overlap - a.overlap)[0] ?? {
      name: "Chord tones",
      notes: chord.notes,
    }
  );
}

export type LickNote = {
  note: NoteName;
  midi: number;
  string: number;
  fret: number;
};

// Five adjacent frets cover every pitch class in standard tuning. Keep the
// hand in position and choose the octave nearest the preceding melody note.
export function makeLick(
  chord: Chord,
  scale: NoteName[],
  from: NoteName,
  to: NoteName,
  arpeggio: boolean,
  first: number,
) {
  const anchor = scale.findIndex((n) => pitch(n) === pitch(from));
  const step = (delta: number) =>
    scale[(anchor + delta + scale.length) % scale.length] ?? from;
  const phrase = arpeggio
    ? [
        chord.root,
        chord.notes[2] ?? chord.root,
        chord.notes[3] ?? chord.notes[1] ?? from,
        from,
        to,
      ]
    : [step(-2), step(-1), step(1), from, to];
  const low = Math.max(first, 4);
  // Compare whole phrases so a high starting note cannot force the next
  // scale step to jump down an octave at the edge of the position.
  const positions = phrase.map((note) =>
    tuningMidi.flatMap((open, string) => {
      const fret = low + ((pitch(note) - open - low + 120) % 12);
      return fret <= low + 4 ? [{ note, string, fret, midi: open + fret }] : [];
    }),
  );
  const candidates = positions[0]?.map((start) => {
    const notes = [start];
    let previous = start;
    let travel = 0;
    for (const options of positions.slice(1)) {
      const distance = (n: LickNote) => Math.abs(n.midi - previous.midi);
      const nearest = options.reduce((a, b) =>
        distance(a) <= distance(b) ? a : b,
      );
      travel += distance(nearest);
      notes.push(nearest);
      previous = nearest;
    }
    return { notes, travel, register: Math.abs(start.midi - 66) };
  });
  return (
    candidates?.sort(
      (a, b) => a.travel - b.travel || a.register - b.register,
    )[0]?.notes ?? []
  );
}

export function pitch(note: string) {
  return Note.chroma(note) ?? 0;
}

export function sharedNote(note: string, chord: Chord) {
  return chord.notes.find((n) => pitch(n) === pitch(note));
}

export function soloMove(chord: Chord, next: Chord) {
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
