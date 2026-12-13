import { Note } from "tonal";
import { expect, it } from "vitest";
import { readChart } from "@/app/studio/chart";
import { approaches, makeSolo } from "@/app/studio/solo";

const chart = readChart("F#m7|Ebm9|F#m7|Ebm9").progression;
it("plays the reference motifs with rests, accents and development", () => {
  if (!chart) throw Error();
  const sparse = makeSolo(chart, "Sparse", 0);
  const melodic = makeSolo(chart, "Melodic", 0);
  const groove = makeSolo(chart, "Groovy", 0);
  expect(sparse.map((n) => n.midi)).toEqual([
    69, 73, 69, 70, 66, 69, 73, 76, 77, 73, 70,
  ]);
  expect(melodic.map((n) => n.midi)).toEqual([
    69, 73, 76, 73, 70, 73, 77, 73, 69, 73, 76, 80, 78, 77, 73, 70, 66,
  ]);
  expect(groove.map((n) => n.midi)).toEqual([
    66, 69, 73, 71, 69, 66, 69, 70, 66, 73, 75, 77, 73, 70, 66, 69, 73, 71, 69,
    73, 76, 78, 77, 73, 75, 73, 70, 66,
  ]);
  expect(sparse[0]?.beat).toBeCloseTo(0.55);
  expect(groove[0]?.beat).toBeCloseTo(0.29);
  expect(new Set(melodic.map((n) => n.velocity)).size).toBeGreaterThan(3);
});
it("fits split bars, repeats deterministically and keeps every variation playable", () => {
  const progression = readChart(
    "Dm7 G7|Cmaj7|Ab7 Dbmaj7|F#dim7|Bm7",
  ).progression;
  if (!progression) throw Error();
  for (const style of approaches) {
    const versions = [0, 1, 2].map((i) => makeSolo(progression, style, i));
    expect(new Set(versions.map((v) => v.map((n) => n.midi).join())).size).toBe(
      3,
    );
    for (const [i, notes] of versions.entries()) {
      expect(makeSolo(progression, style, i)).toEqual(notes);
      expect(notes.some((n) => n.beat >= 2 && n.beat < 4)).toBe(true);
      for (const [j, n] of notes.entries()) {
        expect(n.beat + n.duration).toBeLessThanOrEqual(
          (notes[j + 1]?.beat ?? 20) + 0.0001,
        );
        expect(n.fret).toBeGreaterThanOrEqual(4);
        expect(n.fret).toBeLessThanOrEqual(16);
        expect(n.midi).toBe(([64, 59, 55, 50, 45, 40][n.string] ?? 0) + n.fret);
        expect(Note.chroma(n.note)).toBe(n.midi % 12);
      }
    }
  }
});
