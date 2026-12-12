// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import GuideTones, {
  metadata as guide,
} from "@/app/exercises/guide-tones-guitar/page";
import TwoFiveOne, {
  metadata as cadence,
} from "@/app/exercises/ii-v-i-in-c/page";
import JazzBlues, {
  metadata as blues,
} from "@/app/exercises/jazz-blues-in-bb/page";
import sitemap from "@/app/sitemap";
import StudioPage from "@/app/studio/page";
import { SITE_URL } from "@/lib/config";

vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/headers", () => ({ cookies: async () => new Map() }));
const audition = vi.fn();
vi.mock("@/hooks/useAudioEngine", () => ({
  useAudioEngine: () => ({ isReady: true }),
}));
vi.mock("@/app/studio/useAudition", () => ({ useAudition: () => audition }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
});

const pages = [
  [TwoFiveOne, cadence, "/exercises/ii-v-i-in-c", "Dm7"],
  [GuideTones, guide, "/exercises/guide-tones-guitar", "B♭"],
  [JazzBlues, blues, "/exercises/jazz-blues-in-bb", "Edim"],
] as const;

it("renders each chart and links to the other two lessons before JavaScript", async () => {
  for (const [page, metadata, path, chord] of pages) {
    const html = renderToStaticMarkup(await page());
    expect(html).toContain(chord);
    expect(html).not.toContain("/practice/");
    expect(metadata.alternates?.canonical).toBe(path);
    expect(sitemap().map(({ url }) => url)).toContain(SITE_URL + path);
    for (const [, , other] of pages) {
      if (other !== path) expect(html).toContain(`href="${other}"`);
    }
  }
});

const click = (name: RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
function studio() {
  const link = screen.getByRole("link", {
    name: /in Studio/i,
  }) as HTMLAnchorElement;
  const url = new URL(link.href);
  expect(url.pathname).toBe("/studio");
  expect(url.searchParams.get("tempo")).toBe("90");
  return url.searchParams;
}

it("lets players hear the ii–V–I and carry their chosen string to the built-in C fretboard study", async () => {
  render(await TwoFiveOne());
  expect(audition).not.toHaveBeenCalled();
  click(/Bar 1, Dm7$/);
  expect(audition.mock.lastCall?.[0].length).toBeGreaterThanOrEqual(3);
  click(/Bar 1, high E string, F, fret 1/i);
  expect(audition).toHaveBeenLastCalledWith([65]);
  click(/Bar 3, high E string, E, open/i);
  expect(audition).toHaveBeenLastCalledWith([64]);
  expect(studio().get("task")).toContain("high E");
  click(/Bar 2, B string, B, open/i);
  expect(audition).toHaveBeenLastCalledWith([59]);
  const query = studio();
  expect(query.get("view")).toBe("fretboard");
  expect(query.get("key")).toBe("C");
  expect(query.has("chords")).toBe(false);
  expect(query.get("line")).toBe("2");
  expect(query.get("task")).toContain("B string");
  cleanup();
  render(
    await StudioPage({
      searchParams: Promise.resolve(Object.fromEntries(query)),
    }),
  );
  expect(screen.getByLabelText("B string, fret 1, C, target")).toBeTruthy();
  expect(screen.getByLabelText("Key")).toBeTruthy();
});

it("plays four descending guide tones on either string and both notes together", async () => {
  vi.useFakeTimers();
  render(await GuideTones());
  click(/Play high E string/i);
  act(() => vi.runAllTimers());
  expect(audition.mock.calls.map(([notes]) => notes)).toEqual([
    [71],
    [70],
    [69],
    [68],
  ]);
  audition.mockClear();
  click(/Play B string/i);
  act(() => vi.runAllTimers());
  expect(audition.mock.calls.map(([notes]) => notes)).toEqual([
    [65],
    [64],
    [63],
    [62],
  ]);
  const query = studio();
  expect(query.get("view")).toBe("guide-lines");
  expect(query.get("line")).toBe("2");
  expect(query.get("chords")).toBe("G7|C7|F7|Bb7");
  expect(query.get("task")).toContain("B string");
  audition.mockClear();
  click(/Play both strings/i);
  act(() => vi.runAllTimers());
  expect(audition.mock.calls.map(([notes]) => notes)).toEqual([
    [71, 65],
    [70, 64],
    [69, 63],
    [68, 62],
  ]);
});

it("stops a preview on request, on a manual note or when leaving the lesson", async () => {
  vi.useFakeTimers();
  const { unmount } = render(await TwoFiveOne());
  click(/Play high E string/i);
  click(/Stop high E string/i);
  act(() => vi.runAllTimers());
  expect(audition).toHaveBeenCalledTimes(1);
  click(/Play B string/i);
  click(/Bar 1, high E string, F/i);
  act(() => vi.runAllTimers());
  expect(audition).toHaveBeenCalledTimes(3);
  click(/Play both strings/i);
  unmount();
  act(() => vi.runAllTimers());
  expect(audition).toHaveBeenCalledTimes(4);
});
