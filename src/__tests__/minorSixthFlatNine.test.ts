import { expect, it } from "vitest";
import { formatChart, readChart } from "@/app/studio/chart";
import { parseChordSymbol } from "@/lib/theory/chords";
import { transposeChordSymbol } from "@/lib/theory/transpose";

it("keeps both Em6b9 bars in a Studio chart", () => {
  const chart = "Gm11 | Gm11 | Em6b9 | Em6b9 | Gm11 | Gm11 | Em7 | Eb9";
  const { progression } = readChart(chart);
  expect(progression && formatChart(progression)).toBe(
    chart.replaceAll(" ", ""),
  );
  expect(parseChordSymbol("Em6b9")).toMatchObject({
    notes: ["E", "G", "B", "C#", "F"],
    guideTones: ["G", "C#"],
    suggestedScales: ["E Dorian b2"],
  });
});

it("transposes a minor sixth flat ninth with its bass", () => {
  expect(transposeChordSymbol("Em6b9", 2)).toBe("F#m6b9");
  expect(transposeChordSymbol("Em6b9/B", 2)).toBe("F#m6b9/C#");
  expect(parseChordSymbol("F#m6b9/C#")?.notes).toEqual([
    "F#",
    "A",
    "C#",
    "D#",
    "G",
  ]);
});
