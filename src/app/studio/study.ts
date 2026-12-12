import { Key } from "tonal";
import { createProgression } from "@/lib/theory/progression";

export const studyKeys = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
] as const;
export type StudyKey = (typeof studyKeys)[number];

export function makeStudy(key: StudyKey) {
  const [one, two, three, four, five, , seven] = Key.majorKey(key).scale;
  if (!one || !two || !three || !four || !five || !seven)
    throw Error("Missing major scale");
  const progression = createProgression(
    [`${two}m7`, `${five}7`, `${one}maj7`, `${one}maj7`],
    { name: `ii–V–I in ${key}` },
  );
  if (!progression) throw Error("Invalid ii–V–I");
  // Move the entire phrase up the neck together, keeping each voice on one string.
  const shift = studyKeys.indexOf(key);
  function line(string: "E" | "B", high: string, low: string, change: number) {
    return [0, 1, 2, 3].map((bar) => {
      const fret = shift + Number(bar < change);
      return {
        note: bar < change ? high : low,
        string,
        fret,
        midi: (string === "E" ? 64 : 59) + fret,
      };
    });
  }
  return {
    progression,
    lines: [line("E", four, three, 2), line("B", one, seven, 1)] as const,
  };
}
export const stringPairs = {
  EB: ["E", "B"],
  BG: ["B", "G"],
  GD: ["G", "D"],
} as const;
export type StringPair = keyof typeof stringPairs;
export type Target = {
  string: (typeof stringPairs)[StringPair][number];
  note: string;
  fret: number;
  midi: number;
};

export function spell(note: string) {
  return note.replaceAll("b", "♭").replaceAll("#", "♯");
}
