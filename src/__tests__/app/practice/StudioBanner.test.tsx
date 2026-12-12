// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PracticePage } from "@/app/practice/[mode]/PracticePage";
import { readChart } from "@/app/studio/chart";
import { parseStudioUrl } from "@/lib/studioUrl";
import { useAppStore } from "@/state/useAppStore";

// Load the page at the bookmarked URL, before the practice module reads it.
vi.hoisted(() => {
  window.history.replaceState(
    null,
    "",
    "/practice/outline-chord-changes?chords=F%23m7+B7%7CEmaj7&name=Two+%26+Five&tempo=94",
  );
});

vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/transport/TransportBar", () => ({
  TransportBar: () => null,
}));
vi.mock("@/components/fretboard/Fretboard", () => ({ Fretboard: () => null }));

afterEach(() => {
  cleanup();
  useAppStore.setState(useAppStore.getInitialState());
  window.history.replaceState(null, "", "/");
});

function studioLink() {
  const link = screen.getByRole("link", { name: "Open in Studio" });
  const url = new URL(link.getAttribute("href") ?? "", window.location.origin);
  expect(url.pathname).toBe("/studio");
  return parseStudioUrl(Object.fromEntries(url.searchParams));
}

it("opens a bookmarked progression in Studio and follows edits before switching", () => {
  render(<PracticePage modeId="outline-chord-changes" />);
  expect(studioLink()).toMatchObject({
    view: "fretboard",
    chords: "F#m7 B7|Emaj7",
    name: "Two & Five",
    tempo: 94,
  });

  const split = readChart("| Gm7 C7 |").progression;
  if (!split) throw Error("Invalid test chart");
  act(() => {
    useAppStore.getState().setProgression(split);
    useAppStore.getState().setTempo(108);
  });
  const exercise = studioLink();
  expect(exercise.tempo).toBe(108);
  expect(readChart(exercise.chords ?? "").progression?.bars).toMatchObject([
    { chords: [{ chord: "Gm7" }, { chord: "C7" }] },
  ]);
});

it("offers the Chords view for voicings and lets the player dismiss the banner", () => {
  render(<PracticePage modeId="comp-with-voicings" />);
  expect(studioLink().view).toBe("chords");
  fireEvent.click(
    screen.getByRole("button", { name: "Dismiss Studio banner" }),
  );
  expect(screen.queryByRole("link", { name: "Open in Studio" })).toBeNull();
});

it("hides the invitation while playing and restores it when stopped", () => {
  render(<PracticePage modeId="learn-the-neck" />);
  act(() => useAppStore.getState().setIsPlaying(true));
  expect(screen.queryByRole("link", { name: "Open in Studio" })).toBeNull();
  act(() => useAppStore.getState().setIsPlaying(false));
  expect(studioLink().view).toBe("fretboard");
});
