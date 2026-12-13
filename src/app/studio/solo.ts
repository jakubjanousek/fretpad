import { Note, Scale } from "tonal";
import { parseChordSymbol } from "@/lib/theory/chords";
import { getScaleTypeName } from "@/lib/theory/scales";
import type { Chord, NoteName, Progression } from "@/lib/types";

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

export const approaches = ["Sparse", "Melodic", "Groovy"] as const;
export type Approach = (typeof approaches)[number];
type Gesture = [
  beat: number,
  degree: number,
  duration: number,
  velocity: number,
];
export type SoloNote = LickNote & {
  beat: number;
  duration: number;
  velocity: number;
};
// Four bars of phrasing, independent of key. Degrees above seven carry the
// melody into the next octave. The small timing offsets are intentional.
const gestures: Record<Approach, Gesture[][]> = {
  Sparse: [
    [
      [0.55, 3, 1.17, 0.92],
      [2.54, 5, 0.43, 0.65],
      [3.04, 3, 0.89, 0.82],
    ],
    [
      [0.02, 5, 1.83, 1],
      [2.58, 3, 0.73, 0.6],
    ],
    [
      [0.55, 3, 1.05, 0.94],
      [2.05, 5, 0.42, 0.68],
      [2.56, 7, 1.37, 0.96],
    ],
    [
      [0.02, 9, 0.86, 1],
      [1.07, 7, 0.41, 0.69],
      [1.59, 5, 1.49, 0.78],
    ],
  ],
  Melodic: [
    [
      [0.54, 3, 0.43, 0.85],
      [1.03, 5, 0.81, 0.94],
      [2.02, 7, 0.46, 1],
      [2.57, 5, 0.96, 0.72],
    ],
    [
      [0.54, 5, 0.43, 0.85],
      [1.03, 7, 0.81, 0.94],
      [2.02, 9, 0.46, 1],
      [2.57, 7, 0.97, 0.72],
    ],
    [
      [0.54, 3, 0.43, 0.83],
      [1.03, 5, 0.44, 0.94],
      [1.56, 7, 0.45, 0.82],
      [2.03, 9, 0.79, 1],
      [3.03, 8, 0.88, 0.88],
    ],
    [
      [0.03, 9, 0.95, 0.94],
      [1.06, 7, 0.39, 0.68],
      [1.56, 5, 0.42, 0.77],
      [2.04, 3, 1.3, 0.89],
    ],
  ],
  Groovy: [
    [
      [0.29, 1, 0.17, 0.62],
      [0.55, 3, 0.27, 0.95],
      [1.54, 5, 0.23, 1],
      [1.8, 4, 0.18, 0.65],
      [2.04, 3, 0.44, 0.79],
      [2.55, 1, 0.2, 0.9],
      [3.55, 3, 0.4, 0.68],
    ],
    [
      [0.02, 5, 0.21, 1],
      [0.56, 3, 0.24, 0.76],
      [1.54, 7, 0.24, 0.97],
      [1.82, 8, 0.16, 0.65],
      [2.04, 9, 0.48, 0.95],
      [2.56, 7, 0.25, 0.72],
      [3.56, 5, 0.19, 0.59],
    ],
    [
      [0.29, 1, 0.19, 0.63],
      [0.55, 3, 0.26, 0.95],
      [1.54, 5, 0.21, 0.97],
      [1.8, 4, 0.18, 0.63],
      [2.04, 3, 0.42, 0.83],
      [2.55, 5, 0.25, 0.93],
      [3.29, 7, 0.18, 0.65],
      [3.55, 8, 0.38, 1],
    ],
    [
      [0.02, 9, 0.19, 0.93],
      [0.56, 7, 0.19, 0.73],
      [1.29, 8, 0.19, 0.61],
      [1.56, 7, 0.21, 0.92],
      [2.03, 5, 0.43, 0.78],
      [2.56, 3, 0.73, 0.95],
    ],
  ],
};

// Revoice each motif in thirds, or answer it by turning the contour around.
const variations = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9],
  [3, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 7, 5, 4, 3, 2, 1, 1, 2],
];
export const ideaCount = variations.length;

export function makeSolo(chart: Progression, style: Approach, idea: number) {
  const slots = chart.bars.flatMap((b) => b.chords);
  const chords = slots
    .map((slot) => parseChordSymbol(slot.chord))
    .filter((c) => c !== null);
  const notes: SoloNote[] = [];
  let barStart = 0,
    slotIndex = 0,
    previous = 70,
    hand = 8;
  for (const [i, bar] of chart.bars.entries()) {
    const pattern = gestures[style][i % 4];
    let offset = 0;
    for (const slot of bar.chords) {
      const chord = chords[slotIndex++];
      const end = offset + slot.beats;
      if (!chord || !pattern) throw Error("Invalid solo chart");
      const scale = recommendScale(chord, chords).notes;
      const part = pattern.filter(([beat]) => beat >= offset && beat < end);
      const line = part.map(([beat, degree, duration, velocity]) => {
        const d = (variations[idea]?.[degree - 1] ?? degree) - 1;
        const note = scale[d % scale.length] ?? chord.root;
        return {
          beat: barStart + beat,
          duration: Math.min(duration, end - beat - 0.01),
          velocity,
          note,
          relative:
            pitch(chord.root) +
            ((pitch(note) - pitch(chord.root) + 12) % 12) +
            12 * Math.floor(d / scale.length),
        };
      });
      // Choose one register for the entire motif, then minimize hand shifts.
      const first = line[0];
      if (first) {
        const cost = (base: number) =>
          Math.abs(first.relative + base - previous) +
          0.6 * Math.abs(first.relative + base - 69);
        const base =
          [60, 48, 36, 72]
            .filter((b) =>
              line.every((n) => n.relative + b >= 44 && n.relative + b <= 80),
            )
            .sort((a, b) => cost(a) - cost(b))[0] ?? 48;
        for (const { relative, ...event } of line) {
          let midi = base + relative;
          while (midi > 80) midi -= 12;
          const options = tuningMidi.flatMap((open, string) => {
            const fret = midi - open;
            return fret < 4 || fret > 16 ? [] : [{ string, fret }];
          });
          const score = (f: number) =>
            Math.abs(f - hand) + 0.4 * Math.abs(f - 8);
          const pos = options.reduce((a, b) =>
            score(a.fret) <= score(b.fret) ? a : b,
          );
          notes.push({ ...event, midi, ...pos });
          previous = midi;
          hand = pos.fret;
        }
      }
      offset = end;
    }
    barStart += bar.totalBeats;
  }
  return notes;
}
