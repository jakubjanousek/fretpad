import { Note } from "tonal";
import type { Chord, DrumPatternEvent } from "@/lib/types";

// Choose a consistent register so the approach and the next downbeat agree,
// including at the seam between choruses.
function anchor(chord: Chord) {
  const pc = Note.chroma(chord.bassNote ?? chord.root) ?? 0;
  return 31 + ((pc + 5) % 12);
}

export function walk(
  chord: Chord,
  next: Chord,
  beats: number,
  variation: number,
  twoFeel = false,
) {
  const root = anchor(chord);
  const destination = anchor(next);
  if (twoFeel && beats === 3) {
    const fifth = root >= 33 ? root - 5 : root + 7;
    const support = chord.notes.some((n) => Note.chroma(n) === fifth % 12)
      ? fifth
      : root;
    const approach = destination + (support > destination ? 1 : -1);
    return [
      root,
      support,
      approach === support ? 2 * destination - approach : approach,
    ].map((n) => Note.fromMidi(n));
  }
  const line = [root];
  const tones = new Set(chord.notes.map((n) => Note.chroma(n)));
  // Written four-beat gestures for common jazz changes. The final note
  // approaches the exact register of the next downbeat, even on a repeat.
  const third = tones.has((root + 4) % 12) ? 4 : 3;
  if (
    beats === 4 &&
    !chord.bassNote &&
    tones.has((root + third) % 12) &&
    tones.has((root + 7) % 12)
  ) {
    const motion = destination - root;
    const gestures: Record<number, number[][]> = {
      5: [
        [0, 2, third, 6],
        [0, third, 7, 6],
        [0, 7, third, third === 3 ? 4 : 3],
      ],
      [-7]: [
        [0, -2, -5, -6],
        [0, -5, -9, -8],
        [0, -3, -5, -8],
      ],
      0: [
        [0, third, 7, 2],
        [0, 2, third, 1],
        [0, -2, -5, -1],
      ],
      7: [
        [0, 2, third, 6],
        [0, third, 9, 8],
        [0, third, 5, 6],
      ],
      [-5]: [
        [0, -2, -3, -4],
        [0, -3, -7, -6],
        [0, -2, -7, -6],
      ],
    };
    const figure = gestures[motion]?.[variation % 3];
    if (figure?.every((n) => root + n >= 28 && root + n <= 50)) {
      return figure.map((offset) => Note.fromMidi(root + offset));
    }
  }
  if (beats === 2 && Math.abs(destination - root) > 8) {
    const step = Math.sign(destination - root);
    return [root, root + step * (step > 0 ? 7 : 5)].map((n) =>
      Note.fromMidi(n),
    );
  }
  const direction =
    destination === root
      ? variation % 2
        ? 1
        : -1
      : Math.sign(destination - root);
  const approach = destination - direction * (variation % 3 === 1 ? 2 : 1);
  for (let beat = 1; beat < beats; beat++) {
    const previous = line[beat - 1] ?? root;
    const remaining = beats - beat;
    if (remaining === 1) {
      line.push(approach === previous ? destination + direction : approach);
      break;
    }
    // Prefer chord tones on beat three, passing motion on beat two.
    const goal = previous + (approach - previous) / remaining;
    let best = previous;
    let cost = Infinity;
    for (
      let pitch = Math.max(28, previous - 5);
      pitch <= Math.min(50, previous + 5);
      pitch++
    ) {
      if (
        pitch === previous ||
        pitch === approach ||
        Math.abs(approach - pitch) > 4 * (remaining - 1)
      )
        continue;
      const step = Math.abs(pitch - previous);
      const score =
        Math.abs(goal - pitch) +
        (tones.has(pitch % 12) ? 0 : beat === 2 ? 5 : 1.3) +
        (step === 1 ? 0.65 : 0) +
        (variation % 2 === 0 && beat === 1 && step === 2 ? -1 : 0);
      if (score < cost) {
        best = pitch;
        cost = score;
      }
    }
    line.push(best);
  }
  return line.map((m) => Note.fromMidi(m));
}

// Compare compact inversions by hand movement, keeping the top line in reach.
export function pianoShape(
  chord: Chord,
  previous: number[],
  next: Chord | null = null,
  compact = false,
) {
  const pitches = new Set(chord.notes.map((n) => Note.chroma(n) ?? 0));
  const root = Note.chroma(chord.root) ?? 0;
  let guides: number[] = [];
  if (
    pitches.size === 4 &&
    chord.guideTones.length === 2 &&
    ["maj7", "min7", "7"].includes(chord.quality)
  ) {
    // Keep thirds and sevenths at the bottom of the two traditional
    // rootless inversions. Preserve written alterations and suspensions.
    const third = (root + (chord.quality === "min7" ? 3 : 4)) % 12;
    const seventh = (root + (chord.quality === "maj7" ? 11 : 10)) % 12;
    const fifth = (root + 7) % 12;
    if (pitches.has(third) && pitches.has(seventh) && pitches.has(fifth)) {
      guides = [third, seventh];
      pitches.delete(root);
      const toMinor =
        next?.quality.startsWith("min") &&
        Note.chroma(next.root) === (root + 5) % 12;
      // Omit the natural 13 approaching minor. It would anticipate
      // the major third of the next chord.
      if (chord.quality !== "7" || !toMinor) {
        pitches.add((root + 2) % 12);
        if (chord.quality === "7") {
          pitches.delete(fifth);
          pitches.add((root + 9) % 12);
        }
      }
    }
  }
  // Let the upright carry the root. Keep written alterations and guide tones.
  if (compact && pitches.size >= 4) {
    pitches.delete(root);
    if (chord.guideTones.length === 2)
      guides = chord.guideTones
        .map((n) => Note.chroma(n) ?? 0)
        .filter((pc) => pitches.has(pc));
    if (pitches.size > 3) pitches.delete((root + 7) % 12);
    if (pitches.size > 3 && chord.quality === "7")
      pitches.delete((root + 2) % 12);
  }
  let best: number[] = [];
  let cost = Infinity;
  for (let low = 48; low <= 60; low++) {
    if (!pitches.has(low % 12) || (guides.length && !guides.includes(low % 12)))
      continue;
    const shape = Array.from(
      pitches,
      (pc) => low + ((pc + 120 - low) % 12),
    ).sort((a, b) => a - b);
    const score =
      shape.reduce(
        (sum, m, i) => sum + Math.abs(m - (previous[i] ?? 53 + i * 4)),
        0,
      ) +
      Math.abs(low - 53) * 0.45;
    if (score < cost) {
      best = shape;
      cost = score;
    }
  }
  return best;
}

// On the response, let the added 13th fall to the fifth. Leave written
// extensions, altered chords and three-note minor resolutions intact.
export function pianoAnswer(chord: Chord, shape: number[]) {
  if (chord.quality !== "7" || shape.length !== 4) return shape;
  const root = Note.chroma(chord.root);
  if (root == null) return shape;
  return shape.map((m) => (m % 12 === (root + 9) % 12 ? m - 2 : m));
}

export function drumPhrase(
  events: DrumPatternEvent[],
  bar: number,
  total: number,
  chorus: number,
): DrumPatternEvent[] {
  const turnaround = bar === total - 1;
  const fill = (bar + 1) % 4 === 0;
  if (!turnaround && !fill) return events;
  const result = events.slice();
  if (chorus % 3 !== 0 || turnaround)
    result.push({ sound: "snare", time: "0:2:2", velocity: 0.29 });
  if (chorus % 3 === 2) {
    result.push({ sound: "snare", time: "0:3", velocity: 0.43 });
    if (turnaround)
      result.push({ sound: "hihatOpen", time: "0:3:2", velocity: 0.36 });
  }
  return result;
}
