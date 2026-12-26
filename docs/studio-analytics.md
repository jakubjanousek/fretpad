# Studio practice review

[Studio Health in PostHog](https://eu.posthog.com/project/183663/dashboard/1206104) is internal. It selects production events with `studio_version=v1`. The primary measure is the number of browsers with engaged practice on two or more different dates in a calendar week. Compare complete weeks in the PostHog project timezone.

## Before measuring

1. After deployment, open [analytics off](https://fretpad.com/#analytics-off) in a fresh tab in **each** owner and tester browser profile. Reload if already on the homepage. Verify the local storage key `fretpad-analytics-disabled` equals `1`. Clearing site data removes the exclusion. [Analytics on](https://fretpad.com/#analytics-on) reverses it after a full navigation. Do not exclude a whole country. Local development, previews and WebDriver sessions skip both providers.
2. With a separate test profile and network requests intercepted before delivery, load a synthetic Studio link. Check that changing the tempo or task adds no pageview. Check URL, headers, title, initial properties and exception data for the synthetic text. Leave the profile excluded after testing. No user names, tasks, raw charts, query strings, comments or raw exception messages belong in analytics. Links themselves are readable by anyone who receives them and can appear in history and server logs.
3. Confirm real events arrive after deployment. Vercel receives route views. Use PostHog for product events. Compare browser counts within one provider. Clearing storage, using another device, consent settings and blockers all affect counts.
4. For bot classification, check new production events for a browser user agent and compare the bot flag before and after the change. The client now includes a bounded browser user agent unless it contains a URL, query marker, email marker or line break. Old events remain unchanged. Review filtered and unfiltered counts before drawing conclusions.

## What counts

- A Studio `$pageview` means the path opened. Entry source is a coarse referrer category or previous in-app route. Direct includes missing referrers. A Google referral does not establish an AI search click.
- `studio_play_started` follows a successful start. `studio_start_failed` counts rejected starts. `studio_first_loop` fires once per play. `studio_practice_engaged` requires both one loop and 60 seconds of visible playback with running audio in that play. Exclude `playback=listen` from practice. Listening to a solo example alone cannot qualify. This is a proxy. Someone can listen without playing guitar. The funnel allows an hour for the ordered steps.
- Sum `seconds` on `studio_play_time` per browser and session for practice time, filtering to `playback=backing` or `trade`. Each event adds only the new whole seconds since the last interruption, stop or page exit. An abrupt close can lose the last interval. Compare medians and counts. Keep listening time separate.
- Compare `studio_view_selected` and `studio_solo_tips_opened` with starts and engagement. Playback events describe the view, piano rhythm, guide melody setting and optional solo approach at the start of the play. A selection alone does not establish use.
- `studio_resume_clicked` counts homepage shortcut clicks. Check subsequent starts and engagement with `resumed=true`. These indicate a resume entry, which can occur the same day. Measure return on separate dates independently. The last played chart, tempo, view and settings stay in this browser under `fretpad-last-practice`. Listen-only examples, names, tasks and print layouts are excluded. The × beside the shortcut forgets the saved practice.
- `studio_progression_applied` counts a changed custom chart. `studio_print_requested` counts the native print request, including cancellations and PDF requests. `studio_share_copied` means the clipboard write succeeded. It cannot confirm delivery.
- For “Was this useful for your practice?”, filter to `question=useful`. Earlier votes answered “Did you play along?” and should be counted separately. Compare `studio_feedback_shown` (at least 99% of the panel in a visible tab) with `studio_feedback_submitted` (vote accepted). Split by `automatic` and report Yes and No counts. The earlier version counted half-visible prompts. Keep the two periods separate.
- Automatic feedback follows a deliberate Stop after at least one loop and 30 seconds of visible playback with running audio in the same play. Listen-only examples do not qualify. The 60-second engagement metric stays independent. A visible unanswered prompt pauses new prompts for seven days, dismissal for 30 days and a saved rating for 90 days per browser. Skipping the optional note preserves the 90-day pause. Prompts that never come into view do not start a pause. Manual feedback remains available while stopped.
- The private store has votes under `feedback/<id>.json` and optional notes under `feedback-comments/<id>.json`. Match by file name. Keep the text and IDs out of analytics. Review recurring practice obstacles separately from suggestions. A skipped comment gives no evidence about the reason for a vote.
- The days 1–7 report includes first engaged dates with seven full calendar days of follow-up. Count a browser once if it engaged on any of those seven later dates. Report returned and eligible counts together.

## Baseline and follow-up

For 13 November through 12 December 2026 UTC, PostHog recorded 50 legacy starts across 16 browser IDs outside Czechia with known country on fretpad.com, excluding internal cohort 134320. Two started on different dates. No Studio starts appeared in that segment. Of 89 exceptions, 88 were on legacy routes. Three RangeError issues accounted for 66 stack overflows. Grouping alone does not identify a cause. If they recur, reproduce on legacy Chrome and Edge with a synthetic chart and inspect the local stack before changing playback.

Each week review arrivals, engagement, repeat practice, print and copy activity, feedback and errors. Show counts when samples are small. Search Console reported four indexed URLs on 21 December 2026 (home, Share, jazz blues and ii–V–I). Guide tones and the AI link guide were discovered and awaiting indexing. The 24 December sitemap read succeeded with six URLs. Recheck those two pages and compare impressions, clicks and exercise engagement on 12 January.

## Five short practice sessions

Recruit five willing guitarists including a teacher. Get permission to observe and use excluded browser profiles. Keep anonymous notes separate from event data.

1. Ask “Can you show me how you would practise a progression you’re working on?” Let them try it without coaching. Record the first action, where they pause and whether they play along.
2. After they stop, ask “What did you actually play?” and “What, if anything, got in your way?” Note whether they noticed feedback before mentioning it.
3. Return to the homepage. Ask them to pick up where they left off. Ask the teacher how they would give the exercise to a student.
4. A week later, ask “When did you last use it, and what did you do?” Record actual reuse separately from plans to come back.
