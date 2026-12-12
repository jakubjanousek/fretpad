import posthog from "posthog-js";
import { beforeSend, enabled, setEntrySource } from "./src/lib/analytics";

const token = process.env.NEXT_PUBLIC_POSTHOG_TOKEN;
if (token && enabled()) {
  setEntrySource(document.referrer);
  posthog.init(token, {
    api_host: "/ingest",
    ui_host: "https://eu.posthog.com",
    defaults: "2026-01-30",
    capture_exceptions: true,
    capture_pageview: false,
    capture_pageleave: false,
    capture_performance: false,
    autocapture: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    save_referrer: false,
    save_campaign_params: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_product_tours: true,
    advanced_disable_flags: true,
    person_profiles: "never",
    before_send: beforeSend,
  });
}
