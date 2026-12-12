// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import JazzBlues, { metadata } from "@/app/exercises/jazz-blues-in-bb/page";
import sitemap from "@/app/sitemap";
import { LandingPage } from "@/components/landing/LandingPage";
import { SITE_URL } from "@/lib/config";

vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/headers", () => ({ cookies: async () => new Map() }));
const audition = vi.fn();
vi.mock("@/app/studio/useAudition", () => ({ useAudition: () => audition }));
const track = vi.fn();
vi.mock("@vercel/analytics", () => ({
  track: (...args: unknown[]) => track(...args),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const slug = "/exercises/jazz-blues-in-bb";
const bars =
  "Bb7|Eb7|Bb7|Fm7 Bb7|Eb7|Edim7|Bb7|Dm7 G7|Cm7|F7|Bb7 G7|Cm7 F7".split("|");

it("makes the chart discoverable from the homepage, sitemap and initial HTML", async () => {
  render(<LandingPage />);
  expect(
    screen
      .getByRole("link", { name: /jazz blues in B♭/i })
      .getAttribute("href"),
  ).toBe(slug);
  expect(sitemap().map(({ url }) => url)).toContain(SITE_URL + slug);
  expect(metadata.alternates?.canonical).toBe(slug);
  const html = renderToStaticMarkup(await JazzBlues());
  expect(html).toContain("B♭");
  expect(html).toContain("Edim");
  expect(html).toContain("Cm");
  expect(html).not.toContain("/practice/");
});

it("opens the complete form and the last four bars in Studio Chords", async () => {
  render(await JazzBlues());
  for (const [label, expected] of [
    [/12 bars/i, bars],
    [/bars 9–12/i, bars.slice(8)],
  ] as const) {
    const link = screen.getByRole("link", { name: label }) as HTMLAnchorElement;
    const url = new URL(link.href);
    expect(url.pathname).toBe("/studio");
    expect(url.searchParams.get("view")).toBe("chords");
    expect(url.searchParams.get("tempo")).toBe("90");
    expect(url.searchParams.get("name")).toContain("B♭");
    expect(url.searchParams.get("task")).toMatch(/beats 1 and 3/);
    expect(url.searchParams.get("chords")?.split("|")).toEqual(expected);
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
  }
  expect(track).toHaveBeenCalledWith("exercise_studio_open", {
    exercise: "jazz-blues-in-bb",
    section: "turnaround",
  });
});

it("lets players hear every voicing, including both halves of a split bar", async () => {
  render(await JazzBlues());
  expect(audition).not.toHaveBeenCalled();
  for (const [index, bar] of bars.entries()) {
    for (const [slot, symbol] of bar.split(" ").entries()) {
      const chord = screen.getByRole("button", {
        name: `Bar ${index + 1}, beat ${slot * 2 + 1}, ${symbol}`,
      });
      fireEvent.click(chord);
      expect(chord.getAttribute("aria-pressed")).toBe("true");
      expect(audition.mock.lastCall?.[0].length).toBeGreaterThanOrEqual(3);
    }
  }
  expect(audition).toHaveBeenCalledTimes(16);
  expect(screen.getByRole("button", { name: /Hear F7 voicing/ })).toBeTruthy();
  expect(track).toHaveBeenCalledWith("exercise_chord_play", {
    exercise: "jazz-blues-in-bb",
  });
});
