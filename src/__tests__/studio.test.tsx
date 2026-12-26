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
  expect(screen.queryByText("Was this useful for your practice?")).toBeNull();
  click("Stop");
  expect(screen.getByText("Was this useful for your practice?")).toBeTruthy();
  click("Dismiss feedback");
  click("Edit progression");
  click("Edit progression");
  expect(screen.queryByText("Was this useful for your practice?")).toBeNull();
  await play();
  tick(60000);
  act(() => loop());
  click("Stop");
  expect(engaged()).toBe(2);
  expect(screen.queryByText("Was this useful for your practice?")).toBeNull();
  await play();
  act(() => loop());
  click("Edit progression");
  tick(65000);
  expect(engaged()).toBe(2);
});

it.each([
  ["Thumbs up", "up", "What worked well?"],
  ["Thumbs down", "down", "What could we improve or add?"],
])("saves %s with one tap and offers a private follow-up", async (label, rating, question) => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ feedbackId: "private-id" }),
    })
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true });
  vi.stubGlobal("fetch", send);
  render(<Studio />);
  click("Give feedback");
  click(label);
  await screen.findByText("Couldn’t send. Try again.");
  expect(capture).not.toHaveBeenCalledWith(
    "studio_feedback_submitted",
    expect.anything(),
  );
  click(label);
  const field = await screen.findByLabelText(question);
  expect(JSON.parse(send.mock.calls[1]?.[1].body)).toMatchObject({
    rating,
    question: "useful",
  });
  expect(capture).toHaveBeenCalledWith(
    "studio_feedback_submitted",
    expect.objectContaining({ rating, question: "useful" }),
  );
  expect(button("Send comment").hasAttribute("disabled")).toBe(true);
  fireEvent.change(field, { target: { value: "Private feedback" } });
  click("Send comment");
  await screen.findByText("Couldn’t send. Try again.");
  click("Send comment");
  await screen.findByText("Thanks for the feedback.");
  expect(JSON.parse(send.mock.calls[3]?.[1].body)).toEqual({
    feedbackId: "private-id",
    comment: "Private feedback",
  });
  expect(
    capture.mock.calls.filter(([name]) => name === "studio_feedback_submitted"),
  ).toHaveLength(1);
  expect(JSON.stringify(capture.mock.calls)).not.toMatch(
    /Private feedback|private-id/,
  );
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

it("listens to a whole chart with piano and follows the highlighted frets", async () => {
  render(<Studio initialChords="F#m7|Ebm9|F#m7|Ebm9" />);
  click("Fretboard");
  click("Solo tips");
  expect(screen.getByText("F♯ Dorian")).toBeTruthy();
  expect(button("High E string, fret 4, G#")).toBeTruthy();
  click("Melodic");
  click("Listen");
  await screen.findByRole("button", { name: "Stop" });
  const run = start.mock.lastCall?.[0];
  expect(run.once).toBe(true);
  expect(capture).toHaveBeenCalledWith(
    "studio_play_started",
    expect.objectContaining({ playback: "listen" }),
  );
  expect(run.events).toHaveLength(34);
  act(() => {
    run.events[0].audio(2);
    run.events[0].draw();
  });
  expect(audition).toHaveBeenCalledWith([69], 2, expect.any(Number));
  expect(screen.getByRole("button", { name: /, A, sounding$/ })).toBeTruthy();
  act(() => run.events[1].draw());
  expect(screen.queryByRole("button", { name: /, sounding$/ })).toBeNull();
  act(() => run.onEnd());
  expect(stop).toHaveBeenCalled();
  expect(button("Listen")).toBeTruthy();
});

it("cycles ideas and alternates the piano and response until tips close", async () => {
  render(<Studio />);
  click("Fretboard");
  click("Solo tips");
  click("Groovy");
  click("Another idea");
  expect(screen.getByText(/Idea 2/)).toBeTruthy();
  click("Practice");
  await screen.findByRole("button", { name: "Stop" });
  const run = start.mock.lastCall?.[0];
  expect(run.once).toBe(false);
  expect(capture).toHaveBeenCalledWith(
    "studio_play_started",
    expect.objectContaining({ playback: "trade", approach: "Groovy" }),
  );
  act(() => loop());
  expect(screen.getByText("Your turn")).toBeTruthy();
  act(() => loop());
  expect(screen.getByText("Piano’s turn")).toBeTruthy();
  click("Solo tips");
  expect(stop).toHaveBeenCalledOnce();
  act(() => run.events[0].draw());
  expect(screen.queryByRole("button", { name: /, sounding$/ })).toBeNull();
});

it("offers the last played settings at home, omitting private fields and keeping fresh starts", async () => {
  await openStudio(
    "?name=Private&task=Private&view=fretboard&chords=Am7,D7&shift=2&tempo=86",
  );
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  click("Increase tempo");
  click("Chords");
  click("Stop");
  cleanup();
  await openStudio("?view=guide-lines");
  cleanup();
  render(<LandingPage />);
  const resume = screen.getByRole("link", { name: /Continue practising/ });
  const href = resume.getAttribute("href") ?? "";
  expect(href).toMatch(/^\/studio\?/);
  expect(href).not.toContain("Private");
  expect(
    screen
      .getByRole("link", { name: "Start improvising" })
      .getAttribute("href"),
  ).toBe("/studio?view=fretboard");
  cleanup();
  await openStudio(new URL(href, location.origin).search);
  expect(start).toHaveBeenCalledTimes(1);
  expect(button("Chords").getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("87")).toBeTruthy();
  expect(backing.bars[0]?.chords[0]?.chord).toBe("Bm7");
  click("Play");
  await screen.findByRole("button", { name: "Stop" });
  expect(capture).toHaveBeenCalledWith(
    "studio_play_started",
    expect.objectContaining({ resumed: true }),
  );
  expect(JSON.stringify(capture.mock.calls)).not.toMatch(/Private|Am7/);
  cleanup();
  render(<LandingPage />);
  click("Forget last practice");
  cleanup();
  render(<LandingPage />);
  expect(
    screen.queryByRole("link", { name: /Continue practising/ }),
  ).toBeNull();
});
it("never restores unsafe links or saves failed starts", async () => {
  localStorage.setItem(
    "fretpad-last-practice",
    "https://evil.example/?task=Private",
  );
  render(<LandingPage />);
  expect(
    screen.queryByRole("link", { name: /Continue practising/ }),
  ).toBeNull();
  cleanup();
  render(<Studio />);
  start.mockRejectedValueOnce(new Error("failed"));
  click("Play");
  await screen.findByRole("alert");
  cleanup();
  render(<LandingPage />);
  expect(
    screen.queryByRole("link", { name: /Continue practising/ }),
  ).toBeNull();
});
it("counts only visible playback seconds, including exit, without counting time twice", async () => {
  vi.useFakeTimers();
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("visible");
  render(<Studio />);
  await act(async () => {
    click("Play");
  });
  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  tick(12300);
  visibility.mockReturnValue("hidden");
  fireEvent(document, new Event("visibilitychange"));
  tick(22000);
  visibility.mockReturnValue("visible");
  fireEvent(document, new Event("visibilitychange"));
  tick(9800);
  click("Stop");
  await act(async () => {
    click("Play");
  });
  tick(7100);
  fireEvent(window, new Event("pagehide"));
  cleanup();
  expect(
    capture.mock.calls
      .filter(([event]) => event === "studio_play_time")
      .map(([, props]) => props.seconds),
  ).toEqual([12, 10, 7]);
});

it("does not ask again after a manual vote, even when the comment is skipped", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ feedbackId: "private-id" }),
    }),
  );
  render(<Studio />);
  click("Give feedback");
  click("Thumbs up");
  await screen.findByText("Skip");
  click("Skip");
  vi.useFakeTimers();
  await act(async () => {
    click("Play");
  });
  act(() => {
    loop();
    vi.advanceTimersByTime(60001);
  });
  click("Stop");
  expect(capture).toHaveBeenCalledWith(
    "studio_practice_engaged",
    expect.anything(),
  );
  expect(screen.queryByText("Was this useful for your practice?")).toBeNull();
  expect(button("Give feedback")).toBeTruthy();
});

function mockPromptVisibility() {
  let visible = (_entries: { intersectionRatio: number }[]) => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof visible) {
        visible = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  return (intersectionRatio: number) => visible([{ intersectionRatio }]);
}

it("counts a prompt only when visible and brings manual feedback into view", async () => {
  const visible = mockPromptVisibility();
  const reveal = vi.fn();
  const aside = render(<Studio />).getByLabelText("Studio feedback");
  aside.scrollIntoView = reveal;
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ feedbackId: "private-id" }),
    }),
  );
  expect(reveal).not.toHaveBeenCalled();
  click("Give feedback");
  expect(reveal).toHaveBeenCalledWith({
    block: "nearest",
    behavior: "instant",
  });
  visible(0.78);
  expect(capture).not.toHaveBeenCalledWith(
    "studio_feedback_shown",
    expect.anything(),
  );
  visible(1);
  expect(capture).toHaveBeenCalledWith("studio_feedback_shown", {
    question: "useful",
    automatic: false,
  });
  click("Thumbs down");
  await screen.findByText("Skip");
  expect(reveal).toHaveBeenCalledTimes(2);
  expect(capture).toHaveBeenCalledWith(
    "studio_feedback_submitted",
    expect.objectContaining({ automatic: false }),
  );
});

const feedbackQuestion = "Was this useful for your practice?";
const day = 86400000;

async function playThenStop(ms = 30000, completeLoop = true) {
  await act(async () => {
    click("Play");
  });
  act(() => {
    if (completeLoop) loop();
    vi.advanceTimersByTime(ms);
  });
  click("Stop");
}

it("reveals automatic feedback after 30 visible seconds and a loop without counting engagement", async () => {
  vi.useFakeTimers();
  const visible = mockPromptVisibility();
  const reveal = vi.fn();
  const visibility = vi
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("visible");
  const original = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollIntoView",
  );
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    value: reveal,
    configurable: true,
  });
  try {
    render(<Studio />);
    await playThenStop(30000, false);
    expect(screen.queryByText(feedbackQuestion)).toBeNull();
    await act(async () => {
      click("Play");
    });
    act(() => {
      loop();
      vi.advanceTimersByTime(29999);
    });
    visibility.mockReturnValue("hidden");
    fireEvent(document, new Event("visibilitychange"));
    act(() => {
      vi.advanceTimersByTime(30000);
    });
    visibility.mockReturnValue("visible");
    fireEvent(document, new Event("visibilitychange"));
    click("Stop");
    expect(screen.queryByText(feedbackQuestion)).toBeNull();
    await playThenStop();
    expect(screen.getByText(feedbackQuestion)).toBeTruthy();
    expect(screen.queryByText("Tap to send your rating.")).toBeNull();
    expect(reveal).toHaveBeenCalledWith(
      expect.objectContaining({ block: "nearest" }),
    );
    expect(capture).not.toHaveBeenCalledWith(
      "studio_practice_engaged",
      expect.anything(),
    );
    visible(0.78);
    expect(capture).not.toHaveBeenCalledWith(
      "studio_feedback_shown",
      expect.anything(),
    );
    await playThenStop();
    expect(screen.getByText(feedbackQuestion)).toBeTruthy();
    visible(1);
    expect(capture).toHaveBeenCalledWith("studio_feedback_shown", {
      question: "useful",
      automatic: true,
    });
  } finally {
    if (original)
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", original);
    else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  }
});

it.each([
  ["ignored", 7],
  ["dismissed", 30],
  ["answered", 90],
] as const)("defers the next prompt when %s for %i days", async (action, days) => {
  vi.useFakeTimers();
  const visible = mockPromptVisibility();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ feedbackId: "id" }),
    }),
  );
  render(<Studio />);
  await playThenStop(60000);
  visible(1);
  if (action === "dismissed") click("Dismiss feedback");
  if (action === "answered") {
    await act(async () => {
      click("Thumbs up");
    });
    click("Skip");
  }
  const now = Date.now();
  vi.setSystemTime(now + days * day - 31000);
  await playThenStop();
  expect(screen.queryByText(feedbackQuestion)).toBeNull();
  expect(button("Give feedback")).toBeTruthy();
  await playThenStop();
  expect(screen.getByText(feedbackQuestion)).toBeTruthy();
});
