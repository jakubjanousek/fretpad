import { Note } from "tonal";
import { parseChordSymbol } from "@/lib/theory/chords";
import { parseProgression } from "@/lib/theory/progression";
import type { Chord, Progression } from "@/lib/types";
import type { Target } from "./study";

export function formatChart(progression: Progression) {
  const bars = progression.bars.map((b) =>
    b.chords.map((c) => c.chord).join(" "),
  );
  // A single split bar needs a delimiter to distinguish it from two whole bars.
  return bars.length === 1 && bars[0]?.includes(" ")
    ? `| ${bars[0]} |`
    : bars.join("|");
}

export function readChart(text: string) {
  const clean = text.replaceAll("♭", "b").replaceAll("♯", "#").trim();
  const bars = clean
    .split(/[|,\n]+/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (!bars.length) return { error: "Enter at least one chord." };
  const split = /[|,\n]/.test(clean);
  const parts = split ? bars : clean.split(/\s+/);
  for (const [i, bar] of parts.entries()) {
    const symbols = bar.split(/\s+/);
    if (symbols.length > 2)
      return {
        error: `Bar ${i + 1} has more than two chords. Separate bars with |.`,
      };
    for (const symbol of symbols) {
      const chord = parseChordSymbol(symbol);
      if (
        !chord ||
        chord.notes.length < 2 ||
        (/\/(?![A-Ga-g][b#]?$)/.test(symbol) && !symbol.includes("6/9"))
      ) {
        return {
          error: `Bar ${i + 1} contains an unrecognized chord “${symbol}”.`,
        };
      }
    }
  }
  const progression = parseProgression(`|${parts.join("|")}|`);
  if (!progression) return { error: "Check the chord symbols and try again." };
  return { progression };
}

type Pair = [Target, Target];

function targets(chord: Chord): Pair[] {
  // Triads have no seventh. Fill the second line with a different chord tone.
  const [a, b] = [...new Set([...chord.guideTones, ...chord.notes])];
  if (!a || !b) throw Error("A guide pair needs two chord tones");
  function positions(note: string, string: "E" | "B"): Target[] {
    const open = string === "E" ? 64 : 59;
    const fret = ((Note.chroma(note) ?? 0) - (open % 12) + 12) % 12;
    return (fret === 0 ? [0, 12] : [fret]).map((f) => ({
      note,
      string,
      fret: f,
      midi: open + f,
    }));
  }
  const pairs: Pair[] = [];
  for (const [top, bottom] of [
    [a, b],
    [b, a],
  ] as const) {
    for (const e of positions(top, "E")) {
      for (const low of positions(bottom, "B")) {
        if (e.midi > low.midi) pairs.push([e, low]);
      }
    }
  }
  return pairs;
}

function motion(a: Pair, b: Pair) {
  return (a[0].fret - b[0].fret) ** 2 + (a[1].fret - b[1].fret) ** 2;
}

export function guideLines(chords: Chord[]): [Target[], Target[]] {
  const groups = chords.map(targets);
  type Step = { pair: Pair; cost: number; prev?: Step };
  let best: Step | undefined;
  // Try each starting shape so that the last change back to bar one also counts.
  for (const first of groups[0] ?? []) {
    let steps: Step[] = [{ pair: first, cost: 0 }];
    for (const group of groups.slice(1)) {
      steps = group.map((pair) => {
        const cost = (s: Step) => s.cost + motion(s.pair, pair);
        const prev = steps.reduce((a, b) => (cost(a) <= cost(b) ? a : b));
        return { pair, cost: cost(prev), prev };
      });
    }
    for (const step of steps) {
      const cost = step.cost + motion(step.pair, first);
      if (!best || cost < best.cost) best = { ...step, cost };
    }
  }
  const path: Pair[] = [];
  while (best) {
    path.push(best.pair);
    best = best.prev;
  }
  path.reverse();
  return [path.map((p) => p[0]), path.map((p) => p[1])];
}

export function chartPages(progression: Progression) {
  const pages: {
    start: number;
    first: number;
    last: number;
    labels: string[];
  }[] = [];
  let index = 0;
  progression.bars.forEach(({ chords }, bar) => {
    let page = pages.at(-1);
    if (!page || page.labels.length + chords.length > 4) {
      page = { start: index, first: bar + 1, last: bar + 1, labels: [] };
      pages.push(page);
    }
    page.last = bar + 1;
    for (const i of chords.keys()) {
      page.labels.push(
        String(bar + 1) + (chords.length > 1 ? (i ? "b" : "a") : ""),
      );
    }
    index += chords.length;
  });
  return pages;
}

export function studioTitle(
  progression: Progression,
  name: string,
  tempo: number,
) {
  const summary =
    name ||
    progression.name ||
    progression.bars
      .slice(0, 4)
      .map((bar) => bar.chords.map((c) => c.chord).join(" "))
      .join(" | ");
  return `${summary} · ${tempo} BPM · FretPad`;
}
