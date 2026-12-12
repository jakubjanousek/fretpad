import type {
  ChordPatternEvent,
  DrumPatternEvent,
  PatternEvent,
  PianoRhythm,
  StyleDefinition,
} from "@/lib/types";
import { jazzSwingStyle } from "./jazzSwing";

function hit(
  time: string,
  duration: string,
  velocity: number,
  upper = false,
): ChordPatternEvent {
  return { time, duration, velocity, voicingType: "rootless", upper };
}
const downbeat = hit("0:0", "0:0:3", 0.21);
const pulse = [downbeat, hit("0:1:2", "0:1:1", 0.245)];
const reply = [
  downbeat,
  hit("0:1:2", "0:0:3.5", 0.24),
  hit("0:3", "0:0:1.5", 0.14, true),
];
const open = [hit("0:0", "0:2", 0.23), hit("0:2:2", "0:0:3", 0.165, true)];
const split = [hit("0:0", "0:1:1", 0.22)];
// Count complete passes so short turnarounds get a full phrase in each feel.
export function pianoFeel(
  rhythm: PianoRhythm = "alternating",
  loop: number,
  beats: number,
  bpm: number,
) {
  if (rhythm !== "alternating") return rhythm;
  const passes = Math.max(1, Math.ceil((16 * bpm) / (60 * Math.max(1, beats))));
  return Math.floor(loop / passes) % 2 === 0 ? "steady" : "spacious";
}
export function nightComping(
  beats: number,
  bar: number,
  rhythm: "steady" | "spacious",
) {
  if (beats < 4) return split;
  if (rhythm === "steady") return bar % 2 === 0 ? pulse : reply;
  if (bar % 4 === 0)
    return [hit("0:0", "0:2:2", 0.23), hit("0:3:2", "0:0:1", 0.13, true)];
  if (bar % 4 === 3)
    return [hit("0:0:2", "0:1:2", 0.22), hit("0:3", "0:0:2", 0.14, true)];
  return open;
}
export const twoFeel: PatternEvent[] = [
  { time: "0:0", duration: "0:1:3", velocity: 0.94, type: "walk" },
  { time: "0:2", duration: "0:0:3.5", velocity: 0.74, type: "walk" },
  { time: "0:3", duration: "4n", velocity: 0.66, type: "approach" },
];
const brushes: DrumPatternEvent[] = [
  ...[0, 1, 2, 3].map((beat) => ({
    time: `0:${beat}`,
    sound: "sweep" as const,
    velocity: beat % 2 ? 0.68 : 0.8,
  })),
  { time: "0:0", sound: "kick", velocity: 0.48 },
  { time: "0:1", sound: "hihat", velocity: 0.32 },
  { time: "0:1", sound: "snare", velocity: 0.42 },
  { time: "0:3", sound: "hihat", velocity: 0.27 },
  { time: "0:3", sound: "edge", velocity: 0.43 },
];
export const lateNightStyle: StyleDefinition = {
  ...jazzSwingStyle,
  ensemble: "lateNight",
  name: "Late Night",
  description: "Soft Yamaha, upright bass and brushes",
  swing: { bass: 0, chord: 0.6, drums: 0.6 },
  timing: {
    instrumentOffsets: { bass: 0.009, chord: 0.029, drums: 0 },
    pocket: { weight: 0.35 },
    humanization: {
      bass: {
        timingBeats: 0.012,
        timingDirection: "late",
        velocityDelta: 0.035,
        durationBeats: 0.025,
      },
      chord: {
        timingBeats: 0.005,
        timingDirection: "centered",
        velocityDelta: 0.012,
        durationBeats: 0.024,
      },
      drums: {
        timingBeats: 0.012,
        timingDirection: "centered",
        velocityDelta: 0.025,
        durationBeats: 0,
      },
    },
  },
  patterns: {
    bass: jazzSwingStyle.patterns.bass,
    chord: { name: "late night", events: pulse },
    drums: {
      name: "brushes",
      events: brushes,
      variants: [
        [...brushes, { time: "0:1:2", sound: "snare", velocity: 0.19 }],
        [...brushes, { time: "0:3:2", sound: "edge", velocity: 0.18 }],
        brushes,
      ],
    },
  },
};
