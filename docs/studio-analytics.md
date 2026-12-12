# Studio practice review

[Studio Health in PostHog](https://eu.posthog.com/project/183663/dashboard/1206104) is internal. It selects production events with `studio_version=v1`. Until that build ships, empty charts mean there is no coverage. The primary measure is the number of browsers with engaged practice on two or more different dates in a calendar week. Compare complete weeks in the PostHog project timezone.

## Before measuring

1. After deployment, open [analytics off](https://fretpad.com/#analytics-off) in a fresh tab in **each** owner and tester browser profile. Reload if already on the homepage. Verify the local storage key `fretpad-analytics-disabled` equals `1`. Clearing site data removes the exclusion. [Analytics on](https://fretpad.com/#analytics-on) reverses it after a full navigation. Do not exclude a whole country. Local development, previews and WebDriver sessions skip both providers.
2. With a separate test profile and network requests intercepted before delivery, load a synthetic Studio link. Check that changing the tempo or task adds no pageview. Check URL, headers, title, initial properties and exception data for the synthetic text. Leave the profile excluded after testing. No user names, tasks, raw charts, query strings, comments or raw exception messages belong in analytics. Links themselves are readable by anyone who receives them and can appear in history and server logs.
3. Confirm real events arrive after deployment. Vercel receives route views. Use PostHog for product events. Compare browser counts within one provider. Clearing storage, using another device, consent settings and blockers all affect counts.

## What counts

- A Studio `$pageview` means the path opened. Entry source is a coarse referrer category or previous in-app route. Direct includes missing referrers. A Google referral does not establish an AI search click.
- `studio_play_started` follows a successful start. `studio_start_failed` counts rejected starts. `studio_first_loop` fires once per play. `studio_practice_engaged` requires both one loop and 60 seconds of visible playback with running audio in that play. This is a proxy. Someone can listen without playing guitar. The funnel allows an hour for the ordered steps.
- `studio_progression_applied` counts a changed custom chart. `studio_print_requested` counts the native print request, including cancellations and PDF requests. `studio_share_copied` means the clipboard write succeeded. It cannot confirm delivery.
- `studio_feedback_submitted` counts accepted responses to “Did you play along?” Up means yes and down means no. Comments go to the existing private feedback store only. The optional automatic prompt follows an explicit stop after engagement, at most once per 30 days per browser. Manual feedback remains available while stopped.
- The days 1–7 report includes first engaged dates with seven full calendar days of follow-up. Count a browser once if it engaged on any of those seven later dates. Report returned and eligible counts together.

## Baseline and follow-up

For 13 November through 12 December 2026 UTC, PostHog recorded 50 legacy starts across 16 browser IDs outside Czechia with known country on fretpad.com, excluding internal cohort 134320. Two started on different dates. No Studio starts appeared in that segment. Of 89 exceptions, 88 were on legacy routes. Three RangeError issues accounted for 66 stack overflows. Grouping alone does not identify a cause. If they recur, reproduce on legacy Chrome and Edge with a synthetic chart and inspect the local stack before changing playback.

Each week review arrivals, engagement, repeat practice, print and copy activity, and feedback or errors. Show counts when samples are small. Search Console showed five sitemap URLs discovered on 12 December. Check indexing on 19 December and compare impressions, clicks and exercise engagement on 12 January. Record the deployment date before evaluating the new guide.

For qualitative testing, recruit five guitarists including a teacher. Ask them to practise a progression of their choice without coaching. Watch what they do first and where they pause. Ask what they actually played, how they would find it again, and what they would send to a student. Follow up a week later about actual reuse. Keep notes anonymous and separate from event data.
