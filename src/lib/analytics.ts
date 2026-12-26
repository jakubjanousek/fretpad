import type { BeforeSendEvent } from "@vercel/analytics";
import type { CaptureResult } from "posthog-js";

const host = "fretpad.com";
const origin = "https://fretpad.com";
const ownerKey = "fretpad-analytics-disabled";
const lessons = ["jazz-blues-in-bb", "ii-v-i-in-c", "guide-tones-guitar"];
const routes = new Set([
  "/",
  "/studio",
  "/share",
  "/for-ai",
  ...lessons.map((slug) => `/exercises/${slug}`),
  "/practice/outline-chord-changes",
  "/practice/learn-the-neck",
  "/practice/comp-with-voicings",
]);

export function allowAnalytics(
  hostname: string,
  environment: string,
  hash: string,
  automated: boolean,
) {
  if (hostname !== host || environment !== "production" || automated)
    return false;
  try {
    if (hash === "#analytics-off") localStorage.setItem(ownerKey, "1");
    if (hash === "#analytics-on") localStorage.removeItem(ownerKey);
    return localStorage.getItem(ownerKey) === null;
  } catch {
    return false;
  }
}

export function enabled() {
  return (
    typeof window !== "undefined" &&
    process.env.NODE_ENV === "production" &&
    allowAnalytics(
      location.hostname,
      process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
      location.hash,
      navigator.webdriver,
    )
  );
}

export function entrySource(referrer: string) {
  if (!referrer) return "direct";
  try {
    const { hostname, pathname } = new URL(referrer, origin);
    if (hostname === host) {
      return (
        lessons.find((slug) => pathname === `/exercises/${slug}`) ??
        (pathname === "/for-ai" ? "guide" : "internal")
      );
    }
    if (hostname === "chatgpt.com" || hostname === "chat.openai.com")
      return "chatgpt";
    if (
      hostname === "claude.ai" ||
      hostname === "gemini.google.com" ||
      hostname === "www.perplexity.ai"
    )
      return "other_ai";
    if (/^(www\.)?google\.(com|[a-z]{2}|co\.[a-z]{2})$/.test(hostname))
      return "google";
  } catch {
    return "direct";
  }
  return "external";
}

export function isTrackedRoute(path: string) {
  return routes.has(path);
}

export function cleanVercel(event: BeforeSendEvent) {
  if (event.type !== "pageview") return null;
  const { pathname } = new URL(event.url, origin);
  return isTrackedRoute(pathname) || pathname === "/404"
    ? { type: event.type, url: origin + pathname }
    : null;
}

// Rebuild the payload. SDK defaults can contain full URLs, HTML, page titles,
// exception messages, user properties and referrers from earlier sessions.
const allowed = [
  "token",
  "distinct_id",
  "$session_id",
  "$device_id",
  "$window_id",
  "$process_person_profile",
  "$is_identified",
  "$lib",
  "$lib_version",
  "$browser",
  "$browser_version",
  "$device_type",
  "$os",
  "view",
  "bars",
  "tempo",
  "chart",
  "layout",
  "rating",
  "exercise",
  "section",
  "mode",
  "modeId",
  "from_mode",
  "to_mode",
  "has_comment",
  "preset_type",
  "enabled",
  "loop_count",
  "seconds",
  "resumed",
  "playback",
  "approach",
  "question",
  "automatic",
  "comping",
  "melody",
];
const errorTypes = [
  "RangeError",
  "TypeError",
  "SyntaxError",
  "InternalError",
  "ReferenceError",
  "NetworkError",
  "NotAllowedError",
  "AbortError",
];
export function cleanEvent(
  { uuid, event, timestamp, properties: raw }: CaptureResult,
  path: string,
  source: string,
): CaptureResult | null {
  // Never send the requested URL for a missing page. It can contain private text.
  const missing = event === "404_view" || event === "404_link_click";
  if (!missing && !isTrackedRoute(path)) return null;
  const pathname = missing ? "/404" : path;
  const properties: CaptureResult["properties"] = {
    $host: host,
    $pathname: pathname,
    $current_url: origin + pathname,
    entry_source: source,
    studio_version: "v1",
  };
  // Missing agents are classified as automation. Use the actual browser
  // value only, never an event field or the page URL.
  const agent = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (agent && agent.length <= 1024 && !/https?:\/\/|[?#@]|[\r\n]/i.test(agent))
    properties.$raw_user_agent = agent;
  for (const key of allowed) {
    const value = raw[key];
    if (["number", "string", "boolean"].includes(typeof value))
      properties[key] = value;
  }
  if (
    event === "404_link_click" &&
    (raw.destination === "home" || raw.destination === "studio")
  ) {
    properties.destination = raw.destination;
  }
  if (event === "$exception") {
    const type = raw.$exception_list?.[0]?.type;
    properties.error_type = errorTypes.includes(type) ? type : "Error";
    properties.$exception_list = [
      { type: properties.error_type, value: "Details withheld" },
    ];
  }
  return { uuid, event, timestamp, properties };
}

let source = "direct";
export function setEntrySource(previous: string) {
  source = entrySource(previous);
}
export function beforeSend(event: CaptureResult | null) {
  return event && enabled()
    ? cleanEvent(event, location.pathname, source)
    : null;
}
