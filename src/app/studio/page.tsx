import { parseStudioUrl, type StudioQuery } from "@/lib/studioUrl";
import { transposeProgression } from "@/lib/theory/transpose";
import { readChart, studioTitle } from "./chart";
import { Studio } from "./Studio";
import { makeStudy } from "./study";
import { savedTheme, sheetFont } from "./theme";

type Props = { searchParams: Promise<StudioQuery> };

export async function generateMetadata({ searchParams }: Props) {
  const { chords, key, shift, name, tempo } = parseStudioUrl(
    await searchParams,
  );
  const original =
    chords === undefined
      ? makeStudy(key).progression
      : readChart(chords).progression;
  const chart =
    original && chords && shift
      ? transposeProgression(original, shift)
      : original;
  return {
    title: {
      absolute: chart
        ? studioTitle(chart, name, tempo)
        : "Edit progression · FretPad",
    },
    robots: { index: false },
  };
}

export default async function StudioPage({ searchParams }: Props) {
  const [query, theme] = await Promise.all([searchParams, savedTheme()]);
  const exercise = parseStudioUrl(query);
  return (
    <div className={sheetFont.variable}>
      <Studio
        key={JSON.stringify(query)}
        initialTheme={theme}
        resumed={query.resume === "1"}
        initialEdit={query.edit === "1"}
        initialExercise={exercise}
      />
    </div>
  );
}
