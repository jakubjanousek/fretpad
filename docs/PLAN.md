# FretPad roadmap · December 2026

**Build a jazz rehearsal room in the browser.** Bring a chart, hear a band play it, find a line that fits your hand, trade fours, then listen back and work on the two bars that gave you trouble.

**LLMs are development tools only.** Use them to help write, review and test the software. No feature, server route, background job or build step needs a model or model credentials. All musical decisions during practice run locally using ordinary code and bundled assets. Existing feedback and analytics are separate from practice. Verify that practice continues when the network disappears after assets load.

This proposal builds on main at `b231662`. The [previous roadmap](archive/PLAN.md) is archived. The status below distinguishes implemented features from plans. Real-device timing, player preferences and microphone accuracy still need testing.

## Implementation status

- **Trio available for audition.** The app loads a [sampled upright and piano](../public/samples/trio/LICENSE.md) and [AVL drums](../public/samples/drums/brushes/LICENSE.md) from the site. [The arrangement](../src/lib/audio/arrangement.ts) connects bass notes across changes and voice-leads the piano. Try the Jazz Blues preset at 120 BPM. Enable Chorus variations in settings to hear the opening, denser second pass and turnaround fills. Disable it for a repeatable loop. Playback falls back to synths if the samples fail or take longer than 6.5 seconds to load.
- **Printing implemented.** Use Print in the practice header for the whole chart, voicings or a fretboard for every chord. In a split bar, 4a and 4b refer to the first and second chord of bar four. To print fewer diagrams, group repeated chords. The worksheet has independent labels, fret range and note filters. Use the browser print dialog for paper size or PDF export.
- **Still to evaluate.** These are continuously looping arrangements. Dedicated musical intros and endings, a blind comparison with professional references, Safari print checks and extended testing on physical phones remain open. The later milestones below are proposals.

## The experience to aim for

A guitarist pastes a 32-bar tune and selects the last four bars of the bridge. They hear one bar of lead-in. The band plays through the selection while a guitar demonstrates a short line. The player answers over the same changes. They tap a note in the example, hear it against its chord and see two ways to finger the phrase. They move it to a different part of the neck, hide the line and try again. On playback they hear their own take against the backing, slow down the troublesome change, then rejoin the full tune at the bridge.

A player who declines the microphone can still do everything except capture and review their performance. A player who just wants a backing track can still press Play immediately.

## Where the engineering effort belongs

| Existing foundation | Next capability |
| --- | --- |
| [Progression parser](../src/lib/theory/progression.ts), presets, transpose and [share links](../src/hooks/useUrlSync.ts) | A playable chart with sections, repeats, range looping and re-entry into the full form |
| [Swing scheduler](../src/lib/audio/scheduler.ts) with chord-slot patterns and deterministic per-loop variation | A band that knows where the phrase, section and chorus end |
| [Guitar voicing paths](../src/lib/guitar/voiceLeading.ts) already minimize hand movement across chords | A separate single-note fingering solver for entire phrases, with audible alternatives |
| [Pitch detection](../src/hooks/usePitchDetection.ts) checks the incoming chord against the preceding beat and resets the score at loop wrap | Time-aligned local takes, replay and feedback on specific musical events |
| [Three practice modes](../src/lib/modes.ts) share a transport and fretboard | Keep the current mode entry points. Let players carry a selected passage between listening, soloing and comping. |

## Priority 1 — a swing trio worth playing with for an hour

**The quality bar is a jazz backing track a guitarist would choose over a favorite existing play-along.** Start with one excellent acoustic trio. A marginal win over today's sound is insufficient. Keep arbitrary user charts, transposition, tempo changes and independent instrument controls.

### Establish the sound before rebuilding the engine

The original baseline used triangle oscillators for bass and chords and synthesized drums. Those instruments remain available as a fallback in the [engine](../src/hooks/useAudioEngine.ts). The scheduler already varies timing and patterns by loop. Listening tests should isolate instrument sound, arrangement and mix.

1. Capture the current mix and isolated parts for a slow ii–V–I, a medium 12-bar jazz blues and fast rhythm changes with split bars. Choose favorite professional play-alongs as listening references for the same forms and tempos. Keep reference recordings outside the shipped app.
2. **First deliverable — one convincing blues at 120 BPM.** Hand-arrange three choruses with sparse opening comping, a walking middle chorus and a deliberate ending. Audition bass and ride together first, then add piano. Produce a full mix and stems. Play guitar over it before generalizing anything.
3. Compare the same notes through current synthesis and high-quality sampled instruments. Compare the same instruments playing current patterns and the hand-arranged version. Match loudness. This separates weak sound sources from weak writing. If sampled drums still feel mechanical, audition recorded swing grooves with independent fills and transitions.
4. Select assets with documented browser redistribution rights, attribution and sizes. Measure cold start, decoded memory and CPU on a phone. Cache the chosen sounds locally and make the lightweight fallback explicit. Avoid changing kits halfway through a chorus.

### Make that performance possible on arbitrary changes

- **Upright bass** — plan lines across several bars toward the next chord. Control register, string attack, note length, passing tones and repeated notes. Connect the turnaround back to bar one.
- **Drums** — make the ride carry the pulse with varied strikes and overlapping cymbal tails. Keep the pedal hat clear on two and four. Shape pickups, fills and dynamics around the form. Preserve the [swing principles](JAZZ_SWING_PRINCIPLES.md).
- **Piano** — voice-lead through changes, vary articulation and leave space for the guitar. Make short chord slots clear. Offer a bass-and-drums mix for comping practice.
- **Ensemble** — share one pulse and a plan for density, breaks, intros and endings. Give the player a repeatable arrangement or evolving choruses. Keep headroom for a real guitar. Check mono, headphones and speakers.
- **Architecture** — plan musical events ahead of playback, then render them through interchangeable instruments. Keep timing on the audio clock. Write tests for split bars, tempo changes, loop seams, stop/restart and repeated arrangements before changing the scheduler.

### Decide by playing

Run blind, loudness-matched comparisons against the chosen references on all three forms. Ask guitarists which track they would keep playing with and why. Rate pulse, believable instruments, clarity of changes, space for the solo and fatigue over ten choruses. Proposed release target: a majority of five guitarists choose FretPad on at least two forms each, with no recurring timing or harmony fault on the third. Keep iterating if the new version only beats the old one. Verify uninterrupted ten-minute playback on desktop and phone.

## Priority 2 — print the entire progression

Ship independently of the audio rebuild. Keep [Print chart](../src/components/progression/PrintChart.tsx) visible in the practice header. Open a preview with the full current progression already selected, even when playback is looping a subset. One Print action opens the browser dialog for paper or Save as PDF. Support Cmd/Ctrl+P from practice with the same default chart.

| Layout | Contents |
| --- | --- |
| Chord chart (default) | Title, tempo, time signature, bar numbers and large chord symbols, four bars per row. Preserve repeated bars, split-bar timing, slash bass and accidentals in the current transposition. |
| Guitar voicings | Every chord in sequence with its selected [chord diagram](../src/components/voicing/ChordDiagram.tsx), including different shapes for repeated symbols. Offer note or interval labels. Keep the chord symbol if a shape is unavailable. |
| Fretboard worksheet | One labeled neck diagram per chord occurrence with current targets and fret range. Offer a compact option for identical diagrams with their bar numbers. |

- Start with the chord chart and voicing sheet. Offer two or four bars per row and optional space for handwritten notes. Add the worksheet next.
- Build print rows from progression data. Do not capture the scrolling screen. Use black on white, vector diagrams, readable symbols without background colors, no controls or active-chord dimming. Keep each diagram with its label and each bar intact. Repeat the title and add page numbers on long charts where supported.
- Test first with 4, 12, 32 and 64 bars, including two chords per bar, altered symbols, repeated chords with different fingerings and a missing voicing. Verify every occurrence in order through the final bar. Inspect A4 and US Letter PDFs in Chromium and Safari for clipping, blank pages and legibility. Aim for one page for a standard 32-bar symbols-only chart.

## Milestone 3 — trade fours on the default ii–V–I

One button alternates a four-bar demonstration and four bars of space to answer. The rhythm section keeps playing. Use the existing Dm7 | G7 | Cmaj7 | Cmaj7 loop, one authored phrase and no microphone dependency.

- Start with a simple phrase that holds F across Dm7 and G7, resolves to E on Cmaj7 and leaves room in bar four. Add a second version with a different rhythm. Let the player repeat the same call until they choose to change it.
- Represent each note or rest by musical position and duration, with explicit octave for pitches. Derive sound, moving fretboard markers and a compact rhythm strip from the same events. Schedule against the existing audio clock. Keep animation out of the timing path.
- Offer Listen, Answer and Hide hints during practice. Make the handoff audible and visible. Let the player stop, restart, change tempo or return to ordinary playback without losing their chart.
- Write failing behavior tests for count-in, the first answer, repeat, tempo change, stop during a sustained note and restart. Check that the demonstration never plays into the answer and backing never drops a beat. Play ten exchanges on desktop and phone at 60, 120 and 180 BPM.

**Why start here?** This tests the hardest shared requirement early. A phrase needs to sound right, fit a guitar and stay synchronized with the band. It is also useful to play before the chart editor, recording or analysis exists.

## Milestone 4 — practice any passage

- Give the chart named sections, repeats and first and second endings. Expand the form to a playback sequence that retains each source bar and visit number. Preserve existing simple progression URLs.
- Select a range on the chart, loop it with optional lead-in, then continue through the rest of the tune. Make range selection usable by touch and keyboard. Keep the active bar visible on a phone.
- Separate a repeated four-bar practice loop from trading through a moving form. In the latter, each answer continues into the next four bars. Display whose turn comes next.
- Verify with a 12-bar blues, a 32-bar AABA chart and a repeated section with alternate endings and split bars. Test selecting the second A, crossing a repeat, and returning to the correct occurrence. Test encoded sharps and align the share guides with the current 40–200 BPM playback range.

## Milestone 5 — turn harmony into playable lines

- Build a path solver over string and fret candidates for each exact pitch. Support fret windows, string sets, fixed anchor notes and alternate fingerings. Penalize awkward shifts and impossible stretches. Show when a requested range has no solution.
- Create a small library of guitarist-reviewed rhythmic and melodic motifs. Use chord roles, guide-tone motion and approach rules to fit them to changes. Keep rhythm when transposing. Let the player pin a phrase, change one ending or compare two routes through the same harmony.
- Add a comping counterpart. Mute the piano, audition shell voicings, keep the top voice smooth, then play the same chart with a different top line. Include the last-to-first transition when optimizing a loop.
- Test pitch preservation, reachable positions, transposition through all keys and unsupported chords. Listen to the result and play it on a real guitar. Passing theory tests alone cannot establish that a line sounds good.

The [constraint ladder](CONSTRAINT_LADDER_EXERCISE_PLAN.md) is worth revising here. Using the repo's chord and scale functions, the proposed levels expose **4 → 7 → 12 → 12** pitch classes on each of Dm7, G7 and Cmaj7. Instead, ask the player to approach one named target, resolve it in time, then repeat the phrase with fewer cues.

## Milestone 6 — hear what you actually played

- Record optional takes locally with explicit start, discard and export controls. Align microphone and backing clocks with a calibration step. Start with replay and A/B comparison. Store takes only when requested.
- For single-note drills, distinguish anticipations, held notes, late arrivals and unknown input. The existing lookback can miss a note first played just after the change. Compare against labeled takes with rests, bends, speaker bleed, headphones and different tempos. Backing alone must never earn a successful drill.
- Offer one concrete retry, such as looping G7 → Cmaj7 with a slower count-in. Use simple rules over repeated observations. Keep improvisation open-ended and avoid grading polyphonic comping with a single-pitch detector.
- Let players save a local practice set with chart, section, tempo, fingering and next action. Reopen it offline after caching the required assets. Test storage limits, deletion and recovery from a missing recording.

## How to use stronger coding models

| Development task | Evidence to require before merging |
| --- | --- |
| Trace the transport, scheduler and rendering paths and propose a shared timeline | Failing tests first, then event traces showing no skipped or duplicated notes at boundaries |
| Explore fingering algorithms and produce difficult musical counterexamples | Compare small cases against exhaustive search and physically play the selected fingerings |
| Prototype competing arrangements and interaction designs | Matched audio renders, phone and desktop walkthroughs, and hands-on guitar practice |
| Build regression tooling for audio, charts, offline use and microphone timing | Repeatable fixtures checked into the repository, with expected results reviewed independently |

Keep the work incremental. Start each slice with an observable failing test, run `pnpm validate` after changes and preserve existing free play. The first review should include an audible three-chorus blues and a printable full chart of the same progression.
