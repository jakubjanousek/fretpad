import { beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import Practice from "@/app/practice/page";
import { encodeStateToUrl } from "@/lib/persistence";
import { PRESET_PROGRESSIONS } from "@/lib/theory";

const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/headers", () => ({ cookies: async () => new Map() }));

describe("legacy bookmarks", () => {
  beforeEach(() => {
    redirect.mockClear();
  });

  it("redirects /practice to the default practice mode", async () => {
    await Practice({ searchParams: Promise.resolve({}) });
    expect(redirect).toHaveBeenLastCalledWith(
      "/practice/outline-chord-changes",
    );
  });

  it.each([
    ["/", Home],
    ["/practice", Practice],
  ] as const)("keeps the chart, title and tempo from %s", async (_, page) => {
    await page({
      searchParams: Promise.resolve({
        chords: "Bb7|Eb7",
        name: "A & B",
        tempo: "100",
      }),
    });
    expect(redirect).toHaveBeenLastCalledWith(
      "/practice/outline-chord-changes?chords=Bb7%7CEb7&name=A+%26+B&tempo=100",
    );
  });

  it("preserves old encoded bookmarks on /practice", async () => {
    const p = encodeStateToUrl({
      progression: PRESET_PROGRESSIONS["ii-V-I"],
      tempo: 104,
    });
    await Practice({ searchParams: Promise.resolve({ p }) });
    expect(redirect).toHaveBeenLastCalledWith(
      `/practice/outline-chord-changes?p=${p}`,
    );
  });
});
