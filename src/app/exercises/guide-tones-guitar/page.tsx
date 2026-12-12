import type { Metadata } from "next";
import { formatChart } from "@/app/studio/chart";
import { savedTheme, sheetFont } from "@/app/studio/theme";
import { createProgression } from "@/lib/theory/progression";
import { StringStudy } from "../StringStudy";

const title = "Guide Tones on Guitar – Connect 3rds and 7ths";
const description =
  "Follow the thirds and sevenths of G7, C7, F7 and B♭7 on two strings. Hear each guide-tone line and practise moving down one fret per chord.";
const url = "/exercises/guide-tones-guitar";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url },
};

export default async function GuideTones() {
  const progression = createProgression(["G7", "C7", "F7", "Bb7"]);
  if (!progression) throw Error("Invalid guide-tone progression");
  return (
    <div className={sheetFont.variable}>
      <StringStudy
        slug="guide-tones-guitar"
        initialTheme={await savedTheme()}
        progression={progression}
        title={
          <>
            Guide tones <em>on guitar</em>
          </>
        }
        intro="Guide tones are the 3rd and 7th of each chord. Tap a note to hear it, then move down one fret per chord."
        studio={{
          view: "guide-lines",
          chords: formatChart(progression),
          name: "Guide tones on guitar",
          tempo: 90,
        }}
        tasks={[
          "Start on fret 7 of the high E string. Move down one fret per chord, playing B, B♭, A and A♭. Return to fret 7 for G7.",
          "Start on fret 6 of the B string. Move down one fret per chord, playing F, E, E♭ and D. Return to fret 6 for G7.",
        ]}
        drill="Move the pair together"
      >
        On G7, B is the 3rd and F is the 7th. Slide both fingers down one fret
        for C7. Now B♭ is the 7th and E is the 3rd. Keep sliding for F7 and B♭7,
        then jump back to G7.
      </StringStudy>
    </div>
  );
}
