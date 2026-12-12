import type { Metadata } from "next";
import { makeStudy } from "@/app/studio/study";
import { savedTheme, sheetFont } from "@/app/studio/theme";
import { StringStudy } from "../StringStudy";

const title = "ii–V–I in C – Jazz Guitar Exercise & Backing Track";
const description =
  "Play Dm7, G7 and Cmaj7 on guitar. Hear two one-string melodies, find the notes at the first fret and play along with a jazz backing track.";
const url = "/exercises/ii-v-i-in-c";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url },
};

export default async function TwoFiveOne() {
  const { progression, lines } = makeStudy("C");
  return (
    <div className={sheetFont.variable}>
      <StringStudy
        slug="ii-v-i-in-c"
        initialTheme={await savedTheme()}
        progression={progression}
        lines={lines}
        title={
          <>
            ii–V–I <em>in C</em>
          </>
        }
        intro="In C major, Dm7 is the ii, G7 is the V and Cmaj7 is the I. Tap a chord or note, then play one string at a time."
        studio={{ view: "fretboard", key: "C", name: "ii–V–I in C", tempo: 90 }}
        tasks={[
          "Hold F at fret 1 on the high E string through Dm7 and G7. Release to open E for both bars of Cmaj7.",
          "Play C at fret 1 on the B string over Dm7. Release to open B for G7 and hold it through Cmaj7.",
        ]}
        drill="Let one note ring"
      >
        On the high E string, F stays still while Dm7 becomes G7. On the B
        string, C moves down to B. Now let the high E ring open over Cmaj7. Try
        the same movement in another key using Studio’s key selector.
      </StringStudy>
    </div>
  );
}
