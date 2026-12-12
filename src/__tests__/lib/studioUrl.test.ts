import { expect, it } from "vitest";
import { buildStudioUrl, parseStudioUrl } from "@/lib/studioUrl";

it("builds an explicit Studio destination with URL-safe accidentals and split bars", () => {
  const exercise = {
    view: "chords",
    chords: "F#m7 B7|Emaj7",
    name: "R&B + blues",
    tempo: 90,
  } as const;
  const link = buildStudioUrl(exercise);
  expect(link).toContain("/studio?view=chords");
  expect(link).toContain("F%23m7");
  expect(
    parseStudioUrl(
      Object.fromEntries(new URL(link, "https://example.org").searchParams),
    ),
  ).toMatchObject(exercise);
});

it("defaults malformed fields and limits user text", () => {
  expect(
    parseStudioUrl({
      view: "noise",
      key: "H",
      shift: "-7",
      tempo: "78.2",
      name: ["A", "B"],
      task: "x".repeat(300),
    }),
  ).toMatchObject({
    view: "guide-lines",
    key: "C",
    shift: 0,
    tempo: 120,
    name: "",
    task: "x".repeat(240),
  });
});
