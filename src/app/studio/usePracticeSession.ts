import { track } from "@vercel/analytics";
import posthog from "posthog-js";
import { useEffect, useRef, useState } from "react";
import type { StudioView } from "@/lib/studioUrl";

export type SessionStats = {
  view: StudioView;
  bars: number;
  tempo: number;
  chart: string;
};
type Run = {
  stats: SessionStats;
  loops: number;
  remaining: number;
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
  if (run.engaged || !run.loops || run.remaining > 0) return;
  run.engaged = true;
  posthog.capture("studio_practice_engaged", run.stats);
}

export function usePracticeSession(active: boolean) {
  const current = useRef<Run | null>(null);
  const [prompt, setPrompt] = useState(false);
  useEffect(() => {
    const run = current.current;
    if (!active || !run) return;
    let since: number | undefined;
    let timer: number | undefined;
    function pause() {
      window.clearTimeout(timer);
      if (run && since !== undefined)
        run.remaining -= performance.now() - since;
      since = undefined;
    }
    function sync() {
      pause();
      if (!run || document.visibilityState !== "visible" || run.engaged) return;
      since = performance.now();
      timer = window.setTimeout(
        () => {
          if (document.visibilityState !== "visible") return;
          run.remaining = 0;
          qualify(run);
        },
        Math.max(0, run.remaining),
      );
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      pause();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [active]);
  return {
    prompt,
    begin(stats: SessionStats) {
      setPrompt(false);
      current.current = { stats, loops: 0, remaining: 60000, engaged: false };
      milestone("studio_play_started", stats);
    },
    loop() {
      const run = current.current;
      if (!run) return;
      run.loops++;
      if (run.loops === 1) milestone("studio_first_loop", run.stats);
      qualify(run);
    },
    end(ask = false) {
      const run = current.current;
      current.current = null;
      if (!ask || !run?.engaged) return;
      try {
        const key = "fretpad-studio-feedback";
        const last = Number(localStorage.getItem(key));
        if (Date.now() - last < 30 * 86400000) return;
        localStorage.setItem(key, String(Date.now()));
        setPrompt(true);
      } catch {
        /* The manual form still works without browser storage. */
      }
    },
    get loops() {
      return current.current?.loops ?? 0;
    },
  };
}
