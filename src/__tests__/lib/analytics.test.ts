// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  allowAnalytics,
  cleanEvent,
  cleanVercel,
  entrySource,
} from "@/lib/analytics";

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
it("restricts collection to production, excludes automation and remembers owner choice", () => {
  expect(allowAnalytics("localhost", "production", "", false)).toBe(false);
  expect(allowAnalytics("fretpad.com", "preview", "", false)).toBe(false);
  expect(allowAnalytics("fretpad.com", "production", "", true)).toBe(false);
  expect(
    allowAnalytics("fretpad.com", "production", "#analytics-off", false),
  ).toBe(false);
  expect(allowAnalytics("fretpad.com", "production", "", false)).toBe(false);
  expect(
    allowAnalytics("fretpad.com", "production", "#analytics-on", false),
  ).toBe(true);
});
it("strips query, title, personal properties, error details and unknown paths", () => {
  const url = "https://fretpad.com/studio?task=Private#Private";
  expect(cleanVercel({ url, type: "pageview" })).toEqual({
    url: "https://fretpad.com/studio",
    type: "pageview",
  });
  expect(cleanVercel({ url, type: "event" })).toBeNull();
  expect(
    cleanVercel({ url: "https://fretpad.com/Private", type: "pageview" }),
  ).toBeNull();
  const data = cleanEvent(
    {
      uuid: "test",
      event: "$exception",
      properties: {
        $current_url: url,
        $pathname: "/studio",
        $title: "Private",
        $referrer: url,
        preset_name: "Private",
        $exception_list: [
          { type: "RangeError", value: "Private", stacktrace: "Private" },
        ],
        distinct_id: "id",
        token: "token",
        $session_id: "s",
      },
      $set: { name: "Private" },
      $set_once: { name: "Private" },
    },
    "/studio",
    "direct",
  );
  expect(JSON.stringify(data)).not.toContain("Private");
  expect(data?.properties).toMatchObject({
    $pathname: "/studio",
    distinct_id: "id",
    token: "token",
    $session_id: "s",
    studio_version: "v1",
    error_type: "RangeError",
  });
  expect(entrySource("https://chatgpt.com/c/Private")).toBe("chatgpt");
  expect(
    entrySource("https://fretpad.com/exercises/ii-v-i-in-c?name=Private"),
  ).toBe("ii-v-i-in-c");
  expect(entrySource("https://fretpad.com/exercises/Private")).toBe("internal");
});

it("provides PostHog with the browser agent and safe practice measurements only", () => {
  const agent = "Mozilla/5.0 (Macintosh) Chrome/141.0.0.0 Safari/537.36";
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(agent);
  const result = cleanEvent(
    {
      uuid: "id",
      event: "studio_play_time",
      properties: {
        $raw_user_agent: "Private",
        playback: "trade",
        seconds: 23,
        resumed: true,
        question: "useful",
        feedbackId: "Private",
        comment: "Private",
        task: "Private",
      },
    },
    "/studio",
    "direct",
  );
  expect(result?.properties).toMatchObject({
    $raw_user_agent: agent,
    playback: "trade",
    seconds: 23,
    resumed: true,
    question: "useful",
  });
  expect(JSON.stringify(result)).not.toContain("Private");
});
