import type { Metadata } from "next";
import Link from "next/link";
import s from "@/app/studio/studio.module.css";
import { savedTheme, sheetFont } from "@/app/studio/theme";
import { Logo } from "@/components/brand/Logo";

export const metadata: Metadata = {
  title: "Make a guitar practice link with AI",
  description:
    "Turn a chord progression into a playable FretPad Studio link with a swing backing track, a fretboard and a printable exercise.",
  alternates: { canonical: "/for-ai" },
};

const brief =
  "Make one clickable Markdown link to https://fretpad.com/studio?view=fretboard&chords=Am7,D7,Gmaj7,Gmaj7&tempo=85 using the player's actual chords and tempo (whole number 40–200 BPM). Use view=fretboard for soloing, view=guide-lines for voice leading or view=chords for comping. Separate bars with commas, repeat every bar explicitly, and put + between two equal chords in a bar. For a single split bar, wrap the pair in %7C on each side. Use ASCII b for flats. Encode sharps as %23, slash as %2F and a literal plus as %2B. Encode each value once. Add task= with a short, concrete playing instruction when helpful. Keep private details out of URLs. The player presses Play.";
const examples = [
  [
    "Solo over a ii–V–I in D",
    "https://fretpad.com/studio?view=fretboard&chords=Em7,A7,Dmaj7,Dmaj7&tempo=92&task=Play+G+over+Em7+and+A7+then+resolve+to+F%23+over+Dmaj7",
  ],
  [
    "Comp two chords in the first bar",
    "https://fretpad.com/studio?view=chords&chords=F%23m7+B7,Emaj7&tempo=108",
  ],
  [
    "Follow two voices in B♭",
    "https://fretpad.com/studio?view=guide-lines&chords=Bbmaj7,G7,Cm7,F7&tempo=76",
  ],
];

export default async function Guide() {
  return (
    <div className={sheetFont.variable}>
      <main className={s.studio} data-theme={await savedTheme()}>
        <header className={s.header}>
          <Link className={s.brand} href="/">
            <Logo />
          </Link>
          <Link href="/share">Sharing guide</Link>
        </header>
        <article className="mx-auto max-w-2xl space-y-8 py-10 text-base leading-relaxed">
          <h1
            className="text-4xl leading-tight sm:text-5xl"
            style={{ fontFamily: "var(--serif)" }}
          >
            Turn chord changes into a practice link
          </h1>
          <p>
            Ask your AI assistant for a short exercise and a FretPad link. Open
            the link, check the bars and press Play for a looping swing backing
            track.
          </p>
          <blockquote className="border-l-2 border-current pl-5 text-lg italic">
            How can I solo over Em7 | A7 | Dmaj7 | Dmaj7? Give me one note to
            aim for on each change and a FretPad link at 92 BPM.
          </blockquote>
          <section>
            <h2 className="mb-3 text-xl font-semibold">
              Copy these instructions into your chat
            </h2>
            <p className="select-all rounded-lg bg-[var(--wash)] p-5 [overflow-wrap:anywhere]">
              {brief}
            </p>
            <p className="mt-4">
              Studio uses 4/4. Each bar takes one chord or two chords of two
              beats each. Ask for clarification if the rhythm is unclear. Omit a
              link if it would change the music. Anyone with the link can read
              the task, including on the printed worksheet.
            </p>
          </section>
          <section>
            <h2 className="mb-3 text-xl font-semibold">
              Write the chord symbols
            </h2>
            <p>
              Use chord names such as Am7, D7, Gmaj7 or Bbmaj7. Write a slash
              bass like C/E as <code>C%2FE</code> and Fmaj7#11 as{" "}
              <code>Fmaj7%2311</code>. A single bar of Dm7 and G7 becomes{" "}
              <code>%7CDm7+G7%7C</code>. Keep the task to 240 characters or
              fewer and use + for spaces.
            </p>
          </section>
          <section>
            <h2 className="mb-3 text-xl font-semibold">Try a generated link</h2>
            {examples.map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="block border-t border-[var(--line)] py-4 text-[var(--accent)] underline underline-offset-4"
              >
                {label} →
                <code className="mt-1 block text-xs text-[var(--muted)] [overflow-wrap:anywhere]">
                  {href}
                </code>
              </a>
            ))}
          </section>
          <p>
            For more examples, see the{" "}
            <a href="/llms.txt" className="underline">
              plain-text reference
            </a>
            .
          </p>
        </article>
      </main>
    </div>
  );
}
