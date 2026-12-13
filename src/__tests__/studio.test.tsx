// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { Note } from "tonal";
import { afterEach, expect, it, vi } from "vitest";
import StudioPage from "@/app/studio/page";
import { Studio } from "@/app/studio/Studio";
import { makeStudy, studyKeys } from "@/app/studio/study";
import { LandingPage } from "@/components/landing/LandingPage";
import { getNoteAtFret } from "@/lib/fretboard";
import { parseChordSymbol } from "@/lib/theory/chords";
import type { Progression } from "@/lib/types";

vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/headers", () => ({ cookies: async () => new Map() }));

const capture = vi.fn();
vi.mock("posthog-js", () => ({
  default: { capture: (...args: unknown[]) => capture(...args) },
}));
const start = vi.fn();
const stop = vi.fn();
const track = vi.fn();
vi.mock("@vercel/analytics", () => ({
  track: (...args: unknown[]) => track(...args),
}));
let loop: () => void;
let advance: (bar: number, chord: number) => void;
let backing: Progression;
let pianoMuted: boolean;
vi.mock("@/hooks/useAudioEngine", () => ({
  useAudioEngine: (options: {
    onChordChange: typeof advance;
    onLoop: typeof loop;
    progression: Progression;
    backingTrack: { chordMuted: boolean };
  }) => {
    advance = options.onChordChange;
    loop = options.onLoop;
    backing = options.progression;
    pianoMuted = options.backingTrack.chordMuted;
    return { start, stop, isReady: true };
  },
}));
const audition = vi.fn();
vi.mock("@/app/studio/useAudition", () => ({ useAudition: () => audition }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));

it.each([
  ["homepage", LandingPage],
  ["Studio", Studio],
] as const)("links the FretPad logo on %s to the homepage", (_, Page) => {
  render(<Page />);
  const home = screen.getByRole("link", { name: "FretPad" });
  expect(home.getAttribute("href")).toBe("/");
  expect(within(home).getByRole("img", { name: "FretPad" })).toBeTruthy();
});

it("keeps the free access note and Swing’s sign-off in the homepage footer", () => {
  render(<LandingPage />);
  const footer = within(screen.getByRole("contentinfo"));
  expect(footer.getByText("Free to use. No account needed.")).toBeTruthy();
  expect(footer.getByText("Keep swingin’, cat.")).toBeTruthy();
});

it("opens the studio from the homepage and keeps mic practice accessible", () => {
  render(<LandingPage />);
  const href = (name: string) =>
    screen.getByRole("link", { name }).getAttribute("href");
  expect(href("Start improvising")).toBe("/studio?view=fretboard");
  expect(href("Two Voices")).toBe("/studio?view=guide-lines");
  expect(href("Chords")).toBe("/studio?view=chords");
  expect(href("Fretboard")).toBe("/studio?view=fretboard");
  expect(href("Edit progression")).toBe("/studio?edit=1&view=fretboard");
  expect(
    within(screen.getByRole("contentinfo"))
      .getByRole("link", { name: "Legacy view" })
      .getAttribute("href"),
  ).toBe("/practice/outline-chord-changes");
  click("Bar 2, G7, B");
  expect(audition).toHaveBeenLastCalledWith([59]);
  expect(button("Bar 2, G7, B").getAttribute("aria-pressed")).toBe("true");
});

it("shares the homepage palette and opens the progression editor from its shortcut", async () => {
  render(<LandingPage initialTheme="dark" />);
  click("Switch to light mode");
  expect(document.cookie).toContain("fretpad-theme=light");
  cleanup();
  render(await StudioPage({ searchParams: Promise.resolve({ edit: "1" }) }));
  expect(document.activeElement).toBe(
    screen.getByLabelText("Chord progression"),
  );
});

it("prints the full transposed chart and current tempo, and opens a configurable preview", () => {
  render(<Studio initialChords="Gm7 C7|Fmaj7|Am7|D7|Gm7" />);
  fireEvent.change(screen.getByLabelText("Transpose"), {
    target: { value: "2" },
  });
  click("Increase tempo");
  fireEvent(window, new Event("beforeprint"));
  expect(capture).toHaveBeenCalledWith(
    "studio_print_requested",
    expect.objectContaining({ layout: "chart" }),
  );
  const paper = within(screen.getByRole("article", { hidden: true }));
  expect(paper.getAllByRole("listitem", { hidden: true })).toHaveLength(5);
  expect(paper.getByText("Gmaj7")).toBeTruthy();
  expect(paper.getByText(/121 BPM/)).toBeTruthy();
  fireEvent(window, new Event("afterprint"));
  click("Print chart");
  const dialog = within(screen.getByRole("dialog", { name: "Print chart" }));
  expect((dialog.getByLabelText("Layout") as HTMLSelectElement).value).toBe(
    "chart",
  );
  fireEvent.change(dialog.getByLabelText("Title"), {
    target: { value: "Autumn practice" },
  });
  expect(dialog.getByRole("heading", { name: "Autumn practice" })).toBeTruthy();
  fireEvent.change(dialog.getByLabelText("Layout"), {
    target: { value: "neck" },
  });
  expect(dialog.getAllByRole("figure")).toHaveLength(6);
  fireEvent.click(dialog.getByLabelText("Group repeated chords"));
  expect(dialog.getAllByRole("figure")).toHaveLength(5);
  const print = vi.spyOn(window, "print").mockImplementation(() => {
    window.dispatchEvent(new Event("beforeprint"));
  });
  click("Print / Save PDF");
  expect(
    capture.mock.calls.filter(([name]) => name === "studio_print_requested"),
  ).toHaveLength(2);
  expect(capture).toHaveBeenCalledWith(
    "studio_print_requested",
    expect.objectContaining({ layout: "neck" }),
  );
  expect(print).toHaveBeenCalledOnce();
  print.mockRestore();
  click("Close preview");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(button("Bar 1a, Am7")).toBeTruthy();
});

it("prepares the native print page and the preview for each practice view", () => {
  render(<Studio initialChords="Dm7|G7" />);
  click("Fretboard");
  click("Show degrees");
  const paper = () => within(screen.getByRole("article", { hidden: true }));
  fireEvent(window, new Event("beforeprint"));
  expect(paper().getByLabelText("G7 fretboard")).toBeTruthy();
  fireEvent(window, new Event("afterprint"));
  click("Print chart");
  expect((screen.getByLabelText("Layout") as HTMLSelectElement).value).toBe(
    "neck",
  );
  expect((screen.getByLabelText("Labels") as HTMLSelectElement).value).toBe(
    "intervals",
  );
  expect((screen.getByLabelText("Frets") as HTMLSelectElement).value).toBe(
    "12",
  );
  click("Close preview");
  click("Chords");
  const diagrams = () => paper().getAllByRole("img", { hidden: true });
  fireEvent(window, new Event("beforeprint"));
  const original = diagrams()[0]?.outerHTML;
  fireEvent(window, new Event("afterprint"));
  click("Next voicing");
  fireEvent(window, new Event("beforeprint"));
  expect(diagrams()).toHaveLength(2);
  expect(diagrams()[0]?.outerHTML).not.toBe(original);
  fireEvent(window, new Event("afterprint"));
  click("Print chart");
  expect((screen.getByLabelText("Layout") as HTMLSelectElement).value).toBe(
    "voicings",
  );
  expect(diagrams()).toHaveLength(2);
});

it("shows and plays the Amaj7#11 shape leading into Ebm9", () => {
  render(
    <Studio
      initialExercise={{ view: "chords", chords: "Amaj7♯11|E♭m9|Dmaj9|D♭" }}
    />,
  );
  const shape = button("Hear Amaj7#11 voicing, bar 1");
  expect(within(shape).getByRole("img")).toBeTruthy();
  fireEvent.click(shape);
  // 5-x-6-6-4-x, sounding A, G#, C# and D#.
  expect(audition).toHaveBeenCalledWith(
    expect.arrayContaining([45, 56, 61, 63]),
  );
  click("Show degrees");
  expect(within(shape).getByText("#11")).toBeTruthy();
});

it("opens voicings directly and drops the layout picker, including on old links", async () => {
  render(
    await StudioPage({
      searchParams: Promise.resolve({
        view: "chords",
        layout: "bandstand",
        chords: "Am7|D7",
      }),
    }),
  );
  expect(
    screen.queryByRole("navigation", { name: "Studio layout" }),
  ).toBeNull();
  expect(button("Chords").getAttribute("aria-pressed")).toBe("true");
  expect(button("Bar 1, Am7")).toBeTruthy();
});

it("counts a successful Studio start and only the first loop per play without sending chart content", async () => {
  render(
    <Studio
      initialExercise={{
        view: "chords",
        chords: "Cm7|F7|Bb7 G7|Cm7 F7",
        task: "Private assignment",
      }}
    />,
  );
  start.mockRejectedValueOnce(new Error("Audio unavailable"));
  click("Play");
  await screen.findByRole("alert");
  expect(track).not.toHaveBeenCalled();
  for (let i = 0; i < 2; i++) {
    click("Play");
    await screen.findByRole("button", { name: "Stop" });
    act(() => loop());
    act(() => loop());
    click("Stop");
  }
  const props = { view: "chords", bars: 4 };
  expect(track.mock.calls).toEqual([
    ["studio_play_started", props],
    ["studio_first_loop", props],
    ["studio_play_started", props],
    ["studio_first_loop", props],
  ]);
});

it("starts the trio alone and only adds the selected melody in Two Voices when requested", async () => {
  render(<Studio />);
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  act(() => advance(1, 0));
  expect(audition).not.toHaveBeenCalled();
  expect(button("Play melody").getAttribute("aria-pressed")).toBe("false");
  click("Play melody");
  expect(audition).toHaveBeenCalledOnce();
  click("Chords");
  expect(screen.queryByRole("button", { name: "Play melody" })).toBeNull();
  act(() => advance(2, 0));
  expect(audition).toHaveBeenCalledOnce();
  expect(stop).not.toHaveBeenCalled();
});

it("switches Lead Sheet to dark mode without resetting the chart or interrupting playback", async () => {
  render(<Studio initialChords="F#m7|Ebm9" initialTheme="light" />);
  click("Fretboard");
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  act(() => advance(1, 0));
  click("Switch to dark mode");
  expect(button("Switch to light mode")).toBeTruthy();
  expect(screen.getByLabelText("Ebm9 fretboard")).toBeTruthy();
  expect(stop).not.toHaveBeenCalled();
  click("Chords");
  expect(button("Switch to light mode")).toBeTruthy();
  click("Switch to light mode");
  expect(button("Switch to dark mode")).toBeTruthy();
  expect(start).toHaveBeenCalledOnce();
});

it("honors a saved dark preference on the first render", () => {
  render(<Studio initialTheme="dark" />);
  expect(button("Switch to light mode")).toBeTruthy();
});

function enterChart(value: string) {
  click("Edit progression");
  fireEvent.change(screen.getByLabelText("Chord progression"), {
    target: { value },
  });
  click("Apply progression");
}

it("groups editing with key or transpose and shows swing and meter with playback", () => {
  render(<Studio />);
  const controls = within(
    screen.getByRole("region", { name: "Progression controls" }),
  );
  expect(controls.getByLabelText("Key")).toBeTruthy();
  expect(
    controls.getByRole("button", { name: "Edit progression" }),
  ).toBeTruthy();
  expect(screen.queryByText(/Medium swing/)).toBeNull();
  const playback = within(screen.getByRole("region", { name: "Playback" }));
  expect(playback.getByText("Swing · 4/4")).toBeTruthy();
  expect(playback.getByRole("button", { name: "Increase tempo" })).toBeTruthy();

  enterChart("Am7 | D7 | Gmaj7");
  expect(controls.getByRole("heading", { name: "Progression" })).toBeTruthy();
  expect(
    controls.getByRole("button", { name: "Edit progression" }),
  ).toBeTruthy();
  expect(controls.getByLabelText("Transpose")).toBeTruthy();
  expect(controls.queryByLabelText("Key")).toBeNull();
});

it("plays a pasted chart and follows both halves of a bar across views", async () => {
  render(<Studio />);
  enterChart("| Gm7 C7 | Fmaj7 |\n| B♭7 | Am7 D7 | Gm7 | C7 |");
  expect(backing.bars).toHaveLength(6);
  expect(backing.bars[0]?.chords).toEqual([
    { chord: "Gm7", beats: 2 },
    { chord: "C7", beats: 2 },
  ]);
  expect(button("Bar 1a, Gm7")).toBeTruthy();
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  act(() => advance(0, 1));
  click("Fretboard");
  expect(screen.getByLabelText("C7 fretboard")).toBeTruthy();
  act(() => advance(3, 1));
  expect(screen.getByLabelText("D7 fretboard")).toBeTruthy();
  click("Chords");
  expect(button("Bar 4b, D7").getAttribute("aria-pressed")).toBe("true");
  act(() => advance(5, 0));
  click("Two Voices");
  expect(button("Bar 6, C7").getAttribute("aria-pressed")).toBe("true");
  act(() => advance(0, 0));
  expect(button("Bar 1a, Gm7").getAttribute("aria-pressed")).toBe("true");
});

it("navigates longer charts, preserves the chart in the URL and allows another edit", () => {
  render(<Studio />);
  enterChart("C | G/B | Am | F | Dm7 | G7");
  expect(button("Bar 2, G/B").textContent).toContain("G/B");
  click("Next bars");
  expect(button("Bar 5, Dm7")).toBeTruthy();
  click("Previous bars");
  expect(new URLSearchParams(location.search).get("chords")).toBe(
    "C|G/B|Am|F|Dm7|G7",
  );
  enterChart("Am");
  expect(backing.bars).toHaveLength(1);
  expect(button("Bar 1, Am").textContent).toContain("Am");
  expect(
    screen.getByLabelText("Two guide-tone melodies").querySelectorAll("button"),
  ).toHaveLength(2);
  click("Edit progression");
  click("Reset to ii–V–I");
  click("Apply progression");
  expect(button("Bar 1, Dm7")).toBeTruthy();
  expect(new URLSearchParams(location.search).has("chords")).toBe(false);
});

it("keeps the active chart intact if the draft has an invalid symbol", () => {
  render(<Studio />);
  enterChart("Am7 | H7 | Gmaj7");
  expect(screen.getByRole("alert").textContent).toMatch(/bar 2.*H7/i);
  click("Cancel");
  expect(button("Bar 1, Dm7")).toBeTruthy();
});

it("keeps a single split bar intact when reopening the editor", () => {
  render(<Studio />);
  enterChart("| Dm7 G7 |");
  expect(button("Bar 1a, Dm7")).toBeTruthy();
  click("Edit progression");
  click("Apply progression");
  expect(button("Bar 1b, G7")).toBeTruthy();
  expect(backing.bars).toHaveLength(1);
});

it("labels pages by whole bars and gives the editor focus for pasting", () => {
  render(<Studio />);
  click("Edit progression");
  const field = screen.getByLabelText("Chord progression");
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "Dm7 G7 | Cmaj7 | Am7 | G7" } });
  click("Apply progression");
  expect(screen.getByText("Bars 1–3 of 4")).toBeTruthy();
  click("Next bars");
  expect(screen.getByText("Bar 4 of 4")).toBeTruthy();
});

it("derives playable guide voices from the actual chords, including triads", () => {
  render(<Studio />);
  enterChart("F#m7b5 | B7 | Em | A7");
  for (const [i, symbol] of ["F#m7b5", "B7", "Em", "A7"].entries()) {
    const chord = parseChordSymbol(symbol);
    const pitches = within(
      screen.getByLabelText("Two guide-tone melodies"),
    ).getAllByRole("button", { name: new RegExp(`^Bar ${i + 1},`) });
    expect(pitches).toHaveLength(2);
    const notes = pitches.map((p) =>
      p.getAttribute("aria-label")?.split(", ").at(-1),
    );
    expect(new Set(notes).size).toBe(2);
    expect(notes).toEqual(expect.arrayContaining(chord?.guideTones ?? []));
    for (const n of notes) expect(chord?.notes).toContain(n);
  }
});

it("opens a custom link and transposes the chart without dropping a slash bass", () => {
  render(<Studio initialChords="G/B|Am|F|C" />);
  fireEvent.change(screen.getByLabelText("Transpose"), {
    target: { value: "2" },
  });
  expect(button("Bar 1, A/C#")).toBeTruthy();
  expect(backing.bars[1]?.chords[0]?.chord).toBe("Bm");
});

it("plays the selected guide voice until muted and supports Space to start and stop", async () => {
  render(<Studio />);
  click("Bar 1, Dm7, C");
  expect(audition).toHaveBeenLastCalledWith([60]);
  click("Play melody");
  fireEvent.keyDown(document.body, { code: "Space", key: " " });
  await screen.findByRole("button", { name: "Stop" });
  act(() => advance(1, 0));
  expect(audition).toHaveBeenLastCalledWith([59]);
  click("Play melody");
  audition.mockClear();
  act(() => advance(2, 0));
  expect(audition).not.toHaveBeenCalled();
  fireEvent.keyDown(document.body, { code: "Space", key: " " });
  expect(stop).toHaveBeenCalledOnce();
});

it("spells flat-key notes consistently in the diagram and on the neck", () => {
  render(<Studio />);
  fireEvent.change(screen.getByLabelText("Key"), { target: { value: "F" } });
  click("Chords");
  expect(screen.queryAllByText("A♯")).toHaveLength(0);
  expect(screen.getAllByText("B♭").length).toBeGreaterThan(0);
});

it("keeps both guide lines on playable frets and on thirds or sevenths in every key", () => {
  expect(studyKeys).toHaveLength(12);
  for (const key of studyKeys) {
    const { progression, lines } = makeStudy(key);
    expect(progression.bars).toHaveLength(4);
    for (const line of lines) {
      expect(line).toHaveLength(4);
      line.forEach(({ note, string, fret }, i) => {
        const chord = parseChordSymbol(
          progression.bars[i]?.chords[0]?.chord ?? "",
        );
        expect(chord?.guideTones).toContain(note);
        expect(fret).toBeGreaterThanOrEqual(0);
        expect(fret).toBeLessThanOrEqual(12);
        expect(Note.chroma(getNoteAtFret(string, fret))).toBe(
          Note.chroma(note),
        );
      });
    }
  }
});

it("keeps the selected line, bar and voicing when changing views", () => {
  render(<Studio />);
  click("Bar 2, G7, B");
  expect(screen.getByText("Open B string")).toBeTruthy();
  click("Fretboard");
  const board = screen.getByRole("region", { name: "G7 fretboard" });
  expect(
    within(board).getByRole("button", { name: "B string, open, B, target" }),
  ).toBeTruthy();
  click("Chords");
  expect(screen.getAllByRole("img", { name: /chord diagram/ })).toHaveLength(4);
  click("Next voicing");
  const shape = screen.getByText(/Shape \d+ of/).textContent;
  click("Two Voices");
  expect(button("Bar 2, G7, B").getAttribute("aria-pressed")).toBe("true");
  click("Chords");
  expect(screen.getByText(/Shape \d+ of/).textContent).toBe(shape);
});

it("follows the same loop while switching views", async () => {
  render(<Studio />);
  click("Increase tempo");
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  act(() => advance(1, 0));
  click("Fretboard");
  expect(screen.getByLabelText("G7 fretboard")).toBeTruthy();
  expect(screen.getByText("121")).toBeTruthy();
  act(() => advance(2, 0));
  click("Two Voices");
  expect(button("Bar 3, Cmaj7, E").getAttribute("aria-pressed")).toBe("true");
  expect(start).toHaveBeenCalledOnce();
  expect(stop).not.toHaveBeenCalled();
  click("Stop");
  expect(stop).toHaveBeenCalledOnce();
});

it("transposes the chart, guide notes and fretboard together", () => {
  render(<Studio />);
  fireEvent.change(screen.getByLabelText("Key"), { target: { value: "F" } });
  click("Bar 1, Gm7, Bb");
  click("Fretboard");
  expect(
    within(screen.getByLabelText("Gm7 fretboard")).getByRole("button", {
      name: "High E string, fret 6, Bb, target",
    }),
  ).toBeTruthy();
});

async function openStudio(search = window.location.search) {
  const params = Object.fromEntries(new URLSearchParams(search));
  render(await StudioPage({ searchParams: Promise.resolve(params) }));
}

it("bookmarks the selected key, view, labels and tempo without adding history entries", async () => {
  const length = history.length;
  await openStudio();
  fireEvent.change(screen.getByLabelText("Key"), { target: { value: "Bb" } });
  click("Chords");
  click("Next voicing");
  const shape = screen.getByText(/Shape \d+ of/).textContent;
  click("Show degrees");
  click("Decrease tempo");
  expect(document.title).toBe("ii–V–I in Bb · 119 BPM · FretPad");
  expect(history.length).toBe(length);
  expect(location.pathname).toBe("/studio");
  expect(new URLSearchParams(location.search).has("chords")).toBe(false);
  cleanup();
  await openStudio();
  expect((screen.getByLabelText("Key") as HTMLSelectElement).value).toBe("Bb");
  expect(button("Chords").getAttribute("aria-pressed")).toBe("true");
  expect(button("Show notes")).toBeTruthy();
  expect(screen.getByText(/Shape \d+ of/).textContent).toBe(shape);
  expect(screen.getByText("119")).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
});

it("names a custom progression in Edit and uses that title in Share and Print", async () => {
  await openStudio("?edit=1");
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "  Skate U  " },
  });
  fireEvent.change(screen.getByLabelText("Chord progression"), {
    target: { value: "F#m7 | Ebm9" },
  });
  click("Apply progression");
  expect(
    screen.getByRole("heading", { level: 1, name: "Skate U" }),
  ).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Progression" })).toBeNull();
  expect(new URLSearchParams(location.search).get("name")).toBe("Skate U");
  click("Share exercise");
  expect(screen.getByDisplayValue("Skate U")).toBe(
    screen.getByLabelText("Exercise title"),
  );
  fireEvent.change(screen.getByLabelText("Instructions"), {
    target: { value: "Play the thirds." },
  });
  click("Done");
  const controls = within(
    screen.getByRole("region", { name: "Progression controls" }),
  );
  expect(controls.getByText("Play the thirds.")).toBeTruthy();
  click("Print chart");
  expect(screen.getByDisplayValue("Skate U")).toBe(
    screen.getByLabelText("Title"),
  );
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Take two" },
  });
  click("Close preview");
  expect(
    screen.getByRole("heading", { level: 1, name: "Take two" }),
  ).toBeTruthy();
});

it("cancels or clears a title without losing the transposition or instructions", async () => {
  await openStudio("?chords=Am7%7CD7&shift=2&name=Study&task=Repeat");
  click("Edit progression");
  expect(screen.getByDisplayValue("Study")).toBe(
    screen.getByLabelText("Title"),
  );
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Unused" },
  });
  click("Cancel");
  expect(screen.getByRole("heading", { level: 1, name: "Study" })).toBeTruthy();
  click("Edit progression");
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: "  " } });
  click("Apply progression");
  expect(
    screen.getByRole("heading", { level: 1, name: "Progression" }),
  ).toBeTruthy();
  expect(screen.getByText("Repeat")).toBeTruthy();
  expect(new URLSearchParams(location.search).has("name")).toBe(false);
  expect(new URLSearchParams(location.search).get("shift")).toBe("2");
  expect(button("Bar 1, Bm7")).toBeTruthy();
});

it("distinguishes renaming a custom ii–V–I from resetting to the key picker", async () => {
  await openStudio("?chords=Dm7%7CG7%7CCmaj7%7CCmaj7");
  click("Edit progression");
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Turnaround" },
  });
  click("Apply progression");
  expect(screen.getByLabelText("Transpose")).toBeTruthy();
  click("Edit progression");
  click("Reset to ii–V–I");
  click("Apply progression");
  expect(screen.getByLabelText("Key")).toBeTruthy();
});

it("keeps the key editable when a ii–V–I has a title", async () => {
  await openStudio("?name=Warmup&key=Bb");
  expect(
    screen.getByRole("heading", { level: 1, name: "Warmup" }),
  ).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Key"), { target: { value: "C" } });
  expect(button("Bar 1, Dm7")).toBeTruthy();
});

it("copies a transposed split bar and assignment that a student can practice and print", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  await openStudio("?edit=1&tempo=80");
  fireEvent.change(screen.getByLabelText("Chord progression"), {
    target: { value: "| G/B F#m7 |" },
  });
  click("Apply progression");
  fireEvent.change(screen.getByLabelText("Transpose"), {
    target: { value: "2" },
  });
  click("Fretboard");
  click("Share exercise");
  const name = "Thirds & sevenths";
  const task = "Play C♯ on beat 1. Repeat twice.";
  fireEvent.change(screen.getByLabelText("Exercise title"), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText("Instructions"), {
    target: { value: task },
  });
  click("Copy link");
  await screen.findByText("Link copied");
  expect(capture).toHaveBeenCalledWith(
    "studio_share_copied",
    expect.any(Object),
  );
  expect(capture).toHaveBeenCalledWith(
    "studio_progression_applied",
    expect.any(Object),
  );
  expect(JSON.stringify(capture.mock.calls)).not.toContain(task);
  const url = new URL(writeText.mock.calls[0]?.[0]);
  expect(url.href).toBe(location.href);
  expect(url.searchParams.has("edit")).toBe(false);
  expect(url.searchParams.get("chords")).toBe("| G/B F#m7 |");
  cleanup();
  history.replaceState(null, "", "/studio");
  await openStudio(url.search);
  expect(document.title).toBe(`${name} · 80 BPM · FretPad`);
  expect(screen.getByRole("heading", { level: 1, name })).toBeTruthy();
  expect(screen.getByText(task)).toBeTruthy();
  expect(button("Bar 1a, A/C#")).toBeTruthy();
  expect(button("Bar 1b, G#m7")).toBeTruthy();
  expect(backing.bars).toHaveLength(1);
  expect(start).not.toHaveBeenCalled();
  fireEvent(window, new Event("beforeprint"));
  const paper = within(screen.getByRole("article", { hidden: true }));
  expect(paper.getByText(name)).toBeTruthy();
  expect(paper.getByText(task)).toBeTruthy();
  expect(paper.getByText(/80 BPM/)).toBeTruthy();
  expect(paper.getAllByRole("figure", { hidden: true })).toHaveLength(2);
  fireEvent(window, new Event("afterprint"));
  click("Print chart");
  const preview = within(screen.getByRole("dialog"));
  expect(preview.getByText(task)).toBeTruthy();
  expect(preview.getByRole("heading", { name })).toBeTruthy();
});

it("offers the current link for manual copying when clipboard access fails", async () => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: undefined,
  });
  await openStudio("?chords=Am7%7CD7&view=chords&tempo=oops");
  expect(document.title).toBe("Am7 | D7 · 120 BPM · FretPad");
  click("Share exercise");
  click("Copy link");
  const field = (await screen.findByLabelText(
    "Exercise link",
  )) as HTMLInputElement;
  expect(field.value).toBe(location.href);
  expect(field.selectionEnd).toBe(field.value.length);
});

it("keeps a broken shared chart available for correction instead of sharing the default study", async () => {
  history.replaceState(null, "", "/studio?chords=Am7%7CH7");
  await openStudio();
  expect(screen.getByRole("alert").textContent).toMatch(/bar 2.*H7/i);
  expect(button("Share exercise").hasAttribute("disabled")).toBe(true);
  expect(new URLSearchParams(location.search).get("chords")).toBe("Am7|H7");
  click("Cancel");
  expect(new URLSearchParams(location.search).has("chords")).toBe(false);
});

it("reopens the selected line and melody without starting playback", async () => {
  await openStudio();
  click("Bar 2, G7, B");
  click("Play melody");
  expect(new URLSearchParams(location.search).get("view")).toBe("guide-lines");
  cleanup();
  await openStudio();
  expect(button("Play melody").getAttribute("aria-pressed")).toBe("true");
  expect(button("Bar 1, Dm7, C").getAttribute("aria-pressed")).toBe("true");
  expect(start).not.toHaveBeenCalled();
});

it("restores worksheet choices in the print preview and keyboard printout", async () => {
  await openStudio("?view=fretboard&chords=Am7%7CAm7");
  click("Print chart");
  fireEvent.click(screen.getByLabelText("Group repeated chords"));
  fireEvent.click(screen.getByLabelText("Space for notes"));
  fireEvent.change(screen.getByLabelText("Frets"), { target: { value: "15" } });
  click("Close preview");
  cleanup();
  await openStudio();
  fireEvent(window, new Event("beforeprint"));
  expect(screen.getAllByRole("figure", { hidden: true })).toHaveLength(1);
  fireEvent(window, new Event("afterprint"));
  click("Print chart");
  expect((screen.getByLabelText("Frets") as HTMLSelectElement).value).toBe(
    "15",
  );
  expect(
    (screen.getByLabelText("Space for notes") as HTMLInputElement).checked,
  ).toBe(true);
});

it("provides the same bookmark title before hydration and after opening a transposed link", async () => {
  const { generateMetadata } = await import("@/app/studio/page");
  const query = { chords: "G/B|Am7", shift: "2", tempo: "83" };
  const meta = await generateMetadata({ searchParams: Promise.resolve(query) });
  expect(meta.title).toEqual({ absolute: "A/C# | Bm7 · 83 BPM · FretPad" });
  await openStudio(new URLSearchParams(query).toString());
  expect(document.title).toBe(meta.title.absolute);
});

it("offers a playable, printable example from the public sharing guide", async () => {
  const { default: SharePage } = await import("@/app/share/page");
  render(<SharePage />);
  const example =
    screen
      .getByRole("link", { name: /F to E on one string/i })
      .getAttribute("href") ?? "";
  expect(example).toMatch(/^\/studio\?/);
  cleanup();
  await openStudio(new URL(example, location.origin).search);
  expect(button("Fretboard").getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("80")).toBeTruthy();
  expect(screen.getByText(/Hold F over Dm7 and G7/)).toBeTruthy();
  expect(backing.bars).toHaveLength(4);
  expect(screen.getByText("Hold F for G7.")).toBeTruthy();
  click("Bar 1b, G7");
  expect(screen.getByText("Move down one fret to E for Cmaj7.")).toBeTruthy();
});

it("opens a clean neck and remembers One Landing when shared", async () => {
  await openStudio("?view=fretboard");
  expect(screen.queryAllByLabelText(/, target$/)).toHaveLength(0);
  click("One Landing");
  expect(screen.getAllByLabelText(/, target$/)).toHaveLength(1);
  expect(screen.getByText("Hold F for G7.")).toBeTruthy();
  cleanup();
  await openStudio();
  expect(button("One Landing").getAttribute("aria-pressed")).toBe("true");
  click("One Landing");
  expect(screen.queryByText("Hold F for G7.")).toBeNull();
});

it("plays a common C and E across C and Am and offers another arrangement", async () => {
  await openStudio("?view=guide-lines&chords=C%7CAm%7CF%7CG");
  for (const name of ["Bar 1, C", "Bar 2, Am"]) {
    click(name);
    expect(audition).toHaveBeenLastCalledWith([60, 64]);
  }
  fireEvent.change(screen.getByLabelText("Position"), {
    target: { value: "high" },
  });
  click("Bar 1, C");
  expect(audition.mock.lastCall?.[0]).not.toEqual([60, 64]);
});

it("shares the string pair, both voices and piano mute without restarting the band", async () => {
  await openStudio("?view=guide-lines&line=2");
  fireEvent.change(screen.getByLabelText("String pair"), {
    target: { value: "GD" },
  });
  fireEvent.change(screen.getByLabelText("Hear"), {
    target: { value: "both" },
  });
  click("Play melody");
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  click("Piano");
  expect(pianoMuted).toBe(true);
  act(() => advance(1, 0));
  expect(audition).toHaveBeenLastCalledWith([53, 59]);
  expect(start).toHaveBeenCalledOnce();
  click("Stop");
  cleanup();
  await openStudio();
  expect(pianoMuted).toBe(true);
  expect(
    (screen.getByLabelText("String pair") as HTMLSelectElement).value,
  ).toBe("GD");
  expect((screen.getByLabelText("Hear") as HTMLSelectElement).value).toBe(
    "both",
  );
  click("Fretboard");
  expect(button("D string, fret 3, F, target")).toBeTruthy();
});

it("keeps C under the one-fret E to F change on the top two strings", async () => {
  await openStudio("?view=guide-lines&chords=C%7CAm%7CF%7CG");
  click("Bar 3, F");
  expect(audition).toHaveBeenLastCalledWith([60, 65]);
});
it("offers the high B and G string inversion and keeps its target visible", async () => {
  await openStudio("?view=guide-lines&pair=BG&position=high");
  click("Bar 1, Dm7");
  expect(audition).toHaveBeenLastCalledWith([65, 72]);
  click("Fretboard");
  expect(button("B string, fret 13, C, target")).toBeTruthy();
});

it("shows both movements and highlights both notes while listening to the pair", async () => {
  await openStudio("?view=guide-lines&hear=both");
  expect(button("Bar 1, Dm7, C").getAttribute("aria-pressed")).toBe("true");
  expect(button("Bar 1, Dm7, F").getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Hold F · C → B")).toBeTruthy();
  click("Hear both notes");
  expect(audition).toHaveBeenLastCalledWith([60, 65]);
});

it("offers distinct low and high positions for the built-in Bb study", async () => {
  await openStudio("?view=guide-lines&key=Bb");
  click("Bar 1, Cm7");
  const low = audition.mock.lastCall?.[0] as number[];
  fireEvent.change(screen.getByLabelText("Position"), {
    target: { value: "high" },
  });
  click("Bar 1, Cm7");
  const high = audition.mock.lastCall?.[0] as number[];
  expect(Math.max(...high)).toBeGreaterThan(Math.max(...low));
});

it("shows the changing chord degree of a held note alongside its fingering", async () => {
  await openStudio("?view=guide-lines");
  for (const [name, degree] of [
    ["Bar 1, Dm7, F", "♭3"],
    ["Bar 2, G7, F", "♭7"],
    ["Bar 3, Cmaj7, E", "3"],
    ["Bar 1, Dm7, C", "♭7"],
    ["Bar 2, G7, B", "3"],
    ["Bar 3, Cmaj7, B", "7"],
  ] as const) {
    const note = button(name);
    expect(within(note).getByText(degree)).toBeTruthy();
    expect(note.getAttribute("aria-description")).toContain(degree);
  }
  expect(within(button("Bar 1, Dm7, F")).getByText("E · 1")).toBeTruthy();
});

it("uses the chord root for degrees after paging into a split slash chord bar", async () => {
  await openStudio("?view=guide-lines&chords=C|Am|F|G|Dm7%2FA%20G7");
  click("Next bars");
  expect(within(button("Bar 5a, Dm7/A, F")).getByText("♭3")).toBeTruthy();
  expect(within(button("Bar 5b, G7, F")).getByText("♭7")).toBeTruthy();
});

// Verbatim AI outputs, prompts and limitations in docs/studio-links.md.
it.each([
  [
    "https://fretpad.com/studio?view=fretboard&chords=Em7,A7,Dmaj7,Dmaj7&tempo=92&task=Play+G+over+Em7+and+A7+then+resolve+to+F%23+over+Dmaj7",
    "Em7|A7|Dmaj7|Dmaj7",
    "Fretboard",
    92,
  ],
  [
    "https://fretpad.com/studio?view=chords&chords=F%23m7+B7,Emaj7&tempo=108",
    "F#m7 B7|Emaj7",
    "Chords",
    108,
  ],
  [
    "https://fretpad.com/studio?view=guide-lines&chords=Bbmaj7,G7,Cm7,F7&tempo=76",
    "Bbmaj7|G7|Cm7|F7",
    "Two Voices",
    76,
  ],
  [
    "https://fretpad.com/studio?view=fretboard&chords=C%2FE,Fmaj7%2311,G7,Cmaj7&tempo=100",
    "C/E|Fmaj7#11|G7|Cmaj7",
    "Fretboard",
    100,
  ],
  [
    "https://fretpad.com/studio?view=chords&chords=%7CDm7+G7%7C&tempo=84",
    "Dm7 G7",
    "Chords",
    84,
  ],
] as const)("loads the generated link %s", async (href, bars, view, bpm) => {
  const url = new URL(href);
  expect(url.origin + url.pathname).toBe("https://fretpad.com/studio");
  await openStudio(url.search);
  expect(screen.queryByLabelText("Chord progression")).toBeNull();
  expect(
    backing.bars.map((b) => b.chords.map((c) => c.chord).join(" ")).join("|"),
  ).toBe(bars);
  expect(button(view).getAttribute("aria-pressed")).toBe("true");
  expect(
    within(screen.getByRole("region", { name: "Playback" })).getByText(
      String(bpm),
    ),
  ).toBeTruthy();
  if (bpm === 92)
    expect(screen.getByText(/resolve to F# over Dmaj7/)).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  expect(start).toHaveBeenCalledOnce();
});

it("requires both a loop and 60 visible seconds per play and prompts only after a deliberate stop", async () => {
  vi.useFakeTimers();
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("visible");
  render(<Studio />);
  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  const play = async () => {
    await act(async () => {
      click("Play");
    });
  };
  const engaged = () =>
    capture.mock.calls.filter(([name]) => name === "studio_practice_engaged")
      .length;
  await play();
  tick(61000);
  expect(engaged()).toBe(0);
  click("Stop");
  await play();
  act(() => loop());
  tick(20000);
  visibility.mockReturnValue("hidden");
  fireEvent(document, new Event("visibilitychange"));
  tick(60000);
  visibility.mockReturnValue("visible");
  fireEvent(document, new Event("visibilitychange"));
  tick(39999);
  expect(engaged()).toBe(0);
  tick(1);
  act(() => loop());
  expect(engaged()).toBe(1);
  expect(screen.queryByText("Did you play along?")).toBeNull();
  click("Stop");
  expect(screen.getByText("Did you play along?")).toBeTruthy();
  click("Dismiss feedback");
  click("Edit progression");
  click("Edit progression");
  expect(screen.queryByText("Did you play along?")).toBeNull();
  await play();
  tick(60000);
  act(() => loop());
  click("Stop");
  expect(engaged()).toBe(2);
  expect(screen.queryByText("Did you play along?")).toBeNull();
  await play();
  act(() => loop());
  click("Edit progression");
  tick(65000);
  expect(engaged()).toBe(2);
});

it("keeps feedback private and counts accepted submissions only", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true });
  vi.stubGlobal("fetch", send);
  render(<Studio />);
  click("Give feedback");
  click("Yes");
  fireEvent.change(screen.getByLabelText("What helped or got in the way?"), {
    target: { value: "Private feedback" },
  });
  click("Send feedback");
  await screen.findByText("Couldn’t send. Try again.");
  expect(capture).not.toHaveBeenCalled();
  click("Send feedback");
  await screen.findByText("Thanks for the feedback.");
  expect(send).toHaveBeenCalledWith(
    "/api/feedback",
    expect.objectContaining({
      body: expect.stringContaining("Private feedback"),
    }),
  );
  expect(capture).toHaveBeenCalledWith(
    "studio_feedback_submitted",
    expect.objectContaining({ rating: "up" }),
  );
  expect(JSON.stringify(capture.mock.calls)).not.toContain("Private feedback");
});

it("keeps the selected piano rhythm in the Studio link independently of mute", async () => {
  history.replaceState(null, "", "/studio");
  render(<Studio />);
  const rhythm = () =>
    screen.getByRole("combobox", { name: "Piano rhythm" }) as HTMLSelectElement;
  expect(rhythm().value).toBe("alternating");
  fireEvent.change(rhythm(), { target: { value: "steady" } });
  expect(location.search).toContain("comping=steady");
  click("Piano");
  expect(rhythm().disabled).toBe(true);
  cleanup();
  render(
    await StudioPage({
      searchParams: Promise.resolve(
        Object.fromEntries(new URLSearchParams(location.search)),
      ),
    }),
  );
  expect(rhythm().value).toBe("steady");
  click("Piano");
  fireEvent.change(rhythm(), { target: { value: "spacious" } });
  expect(location.search).toContain("comping=spacious");
  fireEvent.change(rhythm(), { target: { value: "alternating" } });
  expect(location.search).not.toContain("comping=");
});

it("shows playable solo tips for each change including the loop back", () => {
  render(<Studio initialChords="F#m7 Ebm9|F#m7|Ebm9" />);
  click("Fretboard");
  click("Solo tips");
  const tips = () =>
    screen.getByRole("region", { name: "Solo tips" }).textContent;
  expect(tips()).toContain("F♯m7 → E♭m9");
  expect(tips()).toContain("F♯ = G♭");
  expect(tips()).toContain("C♯ = D♭");
  expect(tips()).toContain("A → B♭");
  expect(tips()).toContain("high E string, frets 5 → 6");
  click("Bar 3, Ebm9");
  expect(tips()).toContain("E♭m9 → F♯m7");
  expect(tips()).toContain("B♭ → A");
  click("Solo tips");
  expect(screen.queryByRole("region", { name: "Solo tips" })).toBeNull();
});

it("suggests phrasing over a vamp and updates after editing to unrelated chords", () => {
  render(<Studio initialChords="Am7|Am7" />);
  click("Fretboard");
  click("Solo tips");
  const tips = () =>
    screen.getByRole("region", { name: "Solo tips" }).textContent;
  expect(tips()).toContain("A → C");
  expect(tips()).toContain("rest");
  enterChart("C | Db");
  expect(tips()).toContain("C → D♭");
  expect(tips()).toContain("E → F");
  expect(tips()).not.toContain("Hold");
});

it("recommends a scale and plays both licks on matching frets through the change", () => {
  vi.useFakeTimers();
  render(<Studio initialChords="F#m7|Ebm9" />);
  click("Fretboard");
  click("Solo tips");
  const tips = screen.getByRole("region", { name: "Solo tips" });
  expect(tips.textContent).toContain("F♯ Dorian");
  expect(tips.textContent).toContain("F♯ G♯ A B C♯ D♯ E");
  expect(button("High E string, fret 4, G#")).toBeTruthy();
  const hear = () => {
    audition.mockClear();
    click("Play lick");
    for (let i = 0; i < 5; i++) {
      if (i) act(() => vi.advanceTimersToNextTimer());
      const sounding = screen.getByRole("button", { name: /, sounding$/ });
      const label = sounding.getAttribute("aria-label") ?? "";
      const [string, fret] = label.split(", ");
      const open = ["High E", "B", "G", "D", "A", "Low E"].findIndex(
        (n) => string === `${n} string`,
      );
      expect(audition).toHaveBeenNthCalledWith(i + 1, [
        ([64, 59, 55, 50, 45, 40][open] ?? 0) +
          Number(fret?.split(" ")[1] ?? 0),
      ]);
    }
    expect(
      screen.getByRole("button", { name: /, Bb, sounding$/ }),
    ).toBeTruthy();
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.queryByRole("button", { name: /, sounding$/ })).toBeNull();
    return audition.mock.calls.map((call) => call[0]);
  };
  const first = hear();
  expect(hear()).toEqual(first);
  click("Arpeggio");
  expect(hear()).not.toEqual(first);
  click("Bar 2, Ebm9");
  expect(tips.textContent).toContain("E♭ Dorian");
});

it("stops a lick preview when dismissed or changing chords", () => {
  vi.useFakeTimers();
  render(<Studio />);
  click("Fretboard");
  click("Solo tips");
  for (const action of ["Stop lick", "Bar 2, G7", "Solo tips"]) {
    click("Play lick");
    click(action);
    audition.mockClear();
    act(() => vi.advanceTimersByTime(5000));
    expect(audition).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /, sounding$/ })).toBeNull();
  }
});

it("keeps a B minor scale run in one register and lets me isolate the landing", () => {
  vi.useFakeTimers();
  render(<Studio initialChords="Bm7|Cm7" />);
  click("Fretboard");
  click("Solo tips");
  const tips = within(screen.getByRole("region", { name: "Solo tips" }));
  const pitches = tips
    .getAllByRole("button", { name: /^Note / })
    .map((note) => {
      fireEvent.click(note);
      return audition.mock.lastCall?.[0][0];
    });
  expect(screen.getByRole("button", { name: /, Eb, sounding$/ })).toBeTruthy();
  expect(pitches.slice(1).map((p, i) => p - pitches[i])).toEqual([2, 3, -2, 1]);
});
