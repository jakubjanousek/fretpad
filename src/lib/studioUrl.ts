import { type StringPair, type StudyKey, studyKeys } from "@/app/studio/study";
import type { MaxFrets, PianoRhythm } from "@/lib/types";

export function parsePianoRhythm(value?: string): PianoRhythm {
  return value === "steady" || value === "spacious" ? value : "alternating";
}

export const studioViews = {
  fretboard: "Fretboard",
  "guide-lines": "Two Voices",
  chords: "Chords",
} as const;
export type StudioView = keyof typeof studioViews;
export const titleLimit = 80;
export const taskLimit = 240;

export interface Worksheet {
  layout?: "chart" | "neck" | "voicings";
  labels?: "notes" | "intervals";
  columns?: 2 | 4;
  show?: "root" | "root-and-guides" | "chord-tones" | "all";
  frets?: MaxFrets;
  notes?: boolean;
  group?: boolean;
}

export interface StudioExercise {
  view: StudioView;
  chords?: string;
  key?: StudyKey;
  shift?: number;
  name?: string;
  task?: string;
  tempo?: number;
  degrees?: boolean;
  voice?: 0 | 1;
  melody?: boolean;
  pair?: StringPair;
  high?: boolean;
  both?: boolean;
  landing?: boolean;
  comping?: PianoRhythm;
  pianoMuted?: boolean;
  choices?: Record<number, number>;
  sheet?: Worksheet;
}

export type StudioQuery = Record<string, string | string[] | undefined>;

function integer(
  value: string | undefined,
  min: number,
  max: number,
  fallback: number,
) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

export function parseStudioUrl(query: StudioQuery) {
  const get = (field: string) => {
    const value = query[field];
    return typeof value === "string" ? value : undefined;
  };
  const choices: Record<number, number> = {};
  for (const pair of get("shapes")?.split(",") ?? []) {
    if (!/^\d{1,5}:\d{1,5}$/.test(pair)) continue;
    const [index, shape] = pair.split(":");
    choices[Number(index)] = Number(shape);
  }
  const view = get("view");
  const pair = get("pair");
  const layout = get("print");
  const show = get("show");
  const labels = get("printLabels");
  const columns = Number(get("columns"));
  const frets = Number(get("frets"));
  const sheet: Worksheet = {
    layout:
      layout === "chart" || layout === "neck" || layout === "voicings"
        ? layout
        : undefined,
    labels: labels === "notes" || labels === "intervals" ? labels : undefined,
    columns: columns === 2 || columns === 4 ? columns : undefined,
    show:
      show === "root" ||
      show === "root-and-guides" ||
      show === "all" ||
      show === "chord-tones"
        ? show
        : undefined,
    frets: frets === 12 || frets === 15 || frets === 17 ? frets : undefined,
    group: get("group") === "1",
    notes: get("notes") === "1",
  };
  return {
    view: view === "chords" || view === "fretboard" ? view : "guide-lines",
    chords: get("chords"),
    key: studyKeys.find((k) => k === get("key")) ?? "C",
    shift: integer(get("shift"), -6, 6, 0),
    tempo: integer(get("tempo"), 40, 200, 120),
    name: (get("name") ?? "").trim().slice(0, titleLimit),
    task: (get("task") ?? "").trim().slice(0, taskLimit),
    voice: get("line") === "2" ? 1 : 0,
    pair: pair === "BG" || pair === "GD" ? pair : "EB",
    high: get("position") === "high",
    both: get("hear") === "both",
    landing:
      get("landing") === undefined
        ? view !== "fretboard"
        : get("landing") === "1",
    comping: parsePianoRhythm(get("comping")),
    pianoMuted: get("piano") === "0",
    melody: get("melody") === "1",
    degrees: get("labels") === "intervals",
    choices,
    sheet,
  } satisfies StudioExercise;
}

// Relative so a link works on the current deployment and in curated exercises.
export function buildStudioUrl(exercise: StudioExercise) {
  const {
    view,
    chords,
    key,
    shift,
    name,
    task,
    tempo,
    voice,
    melody,
    degrees,
    choices,
    sheet,
  } = exercise;
  const params = new URLSearchParams({ view });
  if (chords) {
    params.set("chords", chords);
    if (shift) params.set("shift", String(shift));
  } else params.set("key", key ?? "C");
  params.set("tempo", String(tempo ?? 120));
  if (name) params.set("name", name);
  if (task) params.set("task", task);
  if (voice) params.set("line", "2");
  if (exercise.pair && exercise.pair !== "EB")
    params.set("pair", exercise.pair);
  if (exercise.high) params.set("position", "high");
  if (exercise.both) params.set("hear", "both");
  if (
    exercise.landing !== undefined &&
    exercise.landing !== (view !== "fretboard")
  )
    params.set("landing", exercise.landing ? "1" : "0");
  if (exercise.comping && exercise.comping !== "alternating")
    params.set("comping", exercise.comping);
  if (exercise.pianoMuted) params.set("piano", "0");
  if (melody) params.set("melody", "1");
  if (degrees) params.set("labels", "intervals");
  const shapes = Object.entries(choices ?? {}).map(([i, n]) => `${i}:${n}`);
  if (shapes.length) params.set("shapes", shapes.join(","));
  if (sheet?.layout) params.set("print", sheet.layout);
  if (sheet?.labels) params.set("printLabels", sheet.labels);
  if (sheet?.columns) params.set("columns", String(sheet.columns));
  if (sheet?.frets) params.set("frets", String(sheet.frets));
  if (sheet?.show) params.set("show", sheet.show);
  if (sheet?.notes) params.set("notes", "1");
  if (sheet?.group) params.set("group", "1");
  return `/studio?${params.toString()}`;
}
