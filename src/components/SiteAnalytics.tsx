"use client";
import { inject, pageview } from "@vercel/analytics";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import { useEffect, useRef } from "react";
import {
  cleanVercel,
  enabled,
  isTrackedRoute,
  setEntrySource,
} from "@/lib/analytics";

export function SiteAnalytics() {
  const path = usePathname();
  const previous = useRef<string>(null);
  useEffect(() => {
    if (!enabled() || previous.current === path) return;
    if (!previous.current) {
      inject({
        disableAutoTrack: true,
        beforeSend: (event) => (enabled() ? cleanVercel(event) : null),
      });
    }
    setEntrySource(previous.current ?? document.referrer);
    previous.current = path;
    if (!isTrackedRoute(path)) return;
    pageview({ route: path, path });
    if (process.env.NEXT_PUBLIC_POSTHOG_TOKEN) posthog.capture("$pageview");
  }, [path]);
  return null;
}
