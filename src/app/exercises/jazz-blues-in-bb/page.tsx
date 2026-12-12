import type { Metadata } from "next";
import { formatChart } from "@/app/studio/chart";
import { savedTheme, sheetFont } from "@/app/studio/theme";
import { buildStudioUrl } from "@/lib/studioUrl";
import { PRESET_PROGRESSIONS } from "@/lib/theory/presets";
import { BluesChart } from "./BluesChart";

const title = "Jazz Blues in B♭ – Guitar Chords & Backing Track";
const description =
  "Hear the guitar voicings in a 12-bar B♭ jazz blues, loop the last four bars and play along with piano, bass and drums in Studio.";
const url = "/exercises/jazz-blues-in-bb";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: { title, description, url },
};

export default async function JazzBlues() {
  const blues = PRESET_PROGRESSIONS["Jazz Blues"];
  const tempo = 90;
  return (
    <div className={sheetFont.variable}>
      <BluesChart
        initialTheme={await savedTheme()}
        progression={blues}
        tempo={tempo}
        fullUrl={buildStudioUrl({
          view: "chords",
          tempo,
          name: "Jazz blues in B♭",
          chords: formatChart(blues),
          task: "Strum each chord once. In bars 4, 8, 11 and 12, play on beats 1 and 3.",
        })}
        turnaroundUrl={buildStudioUrl({
          view: "chords",
          tempo,
          name: "B♭ blues turnaround",
          chords: formatChart({ ...blues, bars: blues.bars.slice(8) }),
          task: "Hold Cm7 and F7 for four beats each. In the last two bars, change chords on beats 1 and 3.",
        })}
      />
    </div>
  );
}
