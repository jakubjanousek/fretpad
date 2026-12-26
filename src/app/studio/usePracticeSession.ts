import { track } from "@vercel/analytics";
import posthog from "posthog-js";
import { useEffect, useRef, useState } from "react";
import type { StudioView } from "@/lib/studioUrl";
import type { PianoRhythm } from "@/lib/types";
import type { Approach } from "./solo";

export type SessionStats = {
  view: StudioView;
  bars: number;
  tempo: number;
  chart: string;
};
type Run = {
  stats: SessionStats & {
    playback: "trade" | "listen" | "backing";
    approach?: Approach;
    comping: PianoRhythm;
    melody: boolean;
  };
  loops: number;
  since?: number;
  elapsed: number;
  reported: number;
  engaged: boolean;
};

function milestone(
  name: "studio_play_started" | "studio_first_loop",
  stats: SessionStats,
) {
  track(name, { view: stats.view, bars: stats.bars });
  posthog.capture(name, stats);
}
function qualify(run: Run) {
  if (
    run.engaged ||
    !run.loops ||
    run.elapsed < 60000 ||
    run.stats.playback === "listen"
  )
    return;
  run.engaged = true;
  posthog.capture("studio_practice_engaged", run.stats);
}

function measure(run: Run) {
  if (run.since === undefined) return;
  const now = performance.now();
  run.elapsed += now - run.since;
  run.since = now;
  qualify(run);
}

// Report only new whole seconds, carrying the fraction across interruptions.
function pause(run: Run) {
  measure(run);
  run.since = undefined;
  const total = Math.floor(run.elapsed / 1000);
  const seconds = total - run.reported;
  if (seconds <= 0) return;
  run.reported = total;
  posthog.capture(
    "studio_play_time",
    { ...run.stats, seconds },
    { send_instantly: true, transport: "sendBeacon" },
  );
}

const feedbackUntilKey = "fretpad-studio-feedback-until";
const day = 86400000;
const delayDays = { seen: 7, dismissed: 30, answered: 90 };

function feedbackUntil() {
  // Earlier versions stored the date of the last prompt.
  const legacy = Number(localStorage.getItem("fretpad-studio-feedback"));
  const until = Number(localStorage.getItem(feedbackUntilKey));
  return Math.max(legacy ? legacy + 30 * day : 0, until || 0);
}

export function deferFeedback(reason: keyof typeof delayDays) {
  try {
    const until = Date.now() + delayDays[reason] * day;
    if (until > feedbackUntil())
      localStorage.setItem(feedbackUntilKey, String(until));
  } catch {
    // Manual feedback still works without storage.
  }
}

export function usePracticeSession(active: boolean) {
  const current = useRef<Run | null>(null);
  const [prompt, setPrompt] = useState(false);
  useEffect(() => {
    const run = current.current;
    if (!active || !run) return;
    let timer: number | undefined;
    const suspend = () => {
      window.clearTimeout(timer);
      pause(run);
    };
    const sync = () => {
      if (document.visibilityState !== "visible") return suspend();
      if (run.since !== undefined) return;
      run.since = performance.now();
      if (run.elapsed < 60000)
        timer = window.setTimeout(
          () => measure(run),
          Math.ceil(60000 - run.elapsed),
        );
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", sync);
    return () => {
      suspend();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", sync);
    };
  }, [active]);
  return {
    prompt,
    begin(stats: Run["stats"]) {
      setPrompt(false);
      current.current = {
        stats,
        loops: 0,
        elapsed: 0,
        reported: 0,
        engaged: false,
      };
      milestone("studio_play_started", stats);
    },
    loop() {
      const run = current.current;
      if (!run) return;
      run.loops++;
      if (run.loops === 1) milestone("studio_first_loop", run.stats);
      measure(run);
      qualify(run);
    },
    end(ask = false) {
      const run = current.current;
      if (run) pause(run);
      current.current = null;
      if (
        !ask ||
        !run?.loops ||
        run.elapsed < 30000 ||
        run.stats.playback === "listen"
      )
        return;
      try {
        if (Date.now() >= feedbackUntil()) setPrompt(true);
      } catch {
        /* The manual form still works without browser storage. */
      }
    },
    get loops() {
      return current.current?.loops ?? 0;
    },
  };
}
