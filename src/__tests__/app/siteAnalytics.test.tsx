// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SiteAnalytics } from "@/components/SiteAnalytics";
import { beforeSend } from "@/lib/analytics";

const { inject, pageview, capture } = vi.hoisted(() => ({
  inject: vi.fn(),
  pageview: vi.fn(),
  capture: vi.fn(),
}));
vi.mock("@vercel/analytics", () => ({ inject, pageview }));
vi.mock("next/navigation", () => ({ usePathname: () => location.pathname }));
vi.mock("posthog-js", () => ({ default: { capture } }));
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
});

it("sends one route-only view on navigation and honours owner opt-out before sending", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_TOKEN", "test");
  vi.stubGlobal(
    "location",
    new URL("https://fretpad.com/exercises/ii-v-i-in-c"),
  );
  const { rerender } = render(<SiteAnalytics />);
  vi.stubGlobal("location", new URL("https://fretpad.com/studio?task=Private"));
  rerender(<SiteAnalytics />);
  vi.stubGlobal("location", new URL("https://fretpad.com/studio?name=Private"));
  rerender(<SiteAnalytics />);
  expect(inject).toHaveBeenCalledWith(
    expect.objectContaining({ disableAutoTrack: true }),
  );
  expect(capture.mock.calls).toEqual([["$pageview"], ["$pageview"]]);
  expect(pageview).toHaveBeenCalledTimes(2);
  expect(pageview).toHaveBeenLastCalledWith({
    route: "/studio",
    path: "/studio",
  });
  const event = {
    event: "studio_play_started",
    properties: { task: "Private", view: "chords" },
    uuid: "test",
  };
  expect(beforeSend(event)?.properties.entry_source).toBe("ii-v-i-in-c");
  vi.stubGlobal("location", new URL("https://fretpad.com/#analytics-off"));
  rerender(<SiteAnalytics />);
  expect(beforeSend(event)).toBeNull();
  expect(pageview).toHaveBeenCalledTimes(2);
  expect(
    inject.mock.calls[0]?.[0].beforeSend({
      type: "pageview",
      url: location.href,
    }),
  ).toBeNull();
});
