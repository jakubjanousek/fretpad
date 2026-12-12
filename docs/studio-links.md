# Studio link trial · 12 December 2026

One existing Codex conversation working on FretPad exercises received this prompt. It already had project context. No tools were used for generation. The five unmodified URLs are regression fixtures in `src/__tests__/studio.test.tsx`. Test with `pnpm vitest run src/__tests__/studio.test.tsx -t 'generated link'`.

Using only the following reference, answer each of five independent requests with one numbered Markdown link. Do not use any tools or check the links.

Make one clickable Markdown link to https://fretpad.com/studio?view=fretboard&chords=Am7,D7,Gmaj7,Gmaj7&tempo=85 using the player's actual chords and tempo (whole number 40–200 BPM). Use view=fretboard for soloing, view=guide-lines for voice leading or view=chords for comping. Separate bars with commas, repeat every bar explicitly, and put + between two equal chords in a bar. For a single split bar, wrap the pair in %7C on each side. Use ASCII b for flats. Encode sharps as %23, slash as %2F and a literal plus as %2B. Encode each value once. Add task= with a short, concrete playing instruction when helpful. Keep private details out of URLs. The player presses Play.

1. Solo over Em7 | A7 | Dmaj7 | Dmaj7 at 92. Include a target-note task.
2. Comp two bars at 108, F#m7 and B7 sharing bar one, Emaj7 in bar two.
3. Voice leading over B♭maj7 | G7 | Cm7 | F7 at 76.
4. Solo over C/E | Fmaj7#11 | G7 | Cmaj7 at 100.
5. Comp a single bar shared by Dm7 and G7 at 84.

## Observations

All five matched the expected chart, bar boundaries, view and tempo when rendered through the Studio page. The first task resolved to F♯ as requested by the generated link. Playback was tested at the audio hook boundary. This trial did not measure audio quality, independent discovery or cross-model reliability.

For a discovery check after deployment, use new chats and ask “How can I solo over Em7 | A7 | Dmaj7 | Dmaj7 at 92 BPM? Give me a playable backing track.” Record whether a link was volunteered. In separate chats repeat with the guide, then compare the decoded progression and settings. Keep the two results separate.
