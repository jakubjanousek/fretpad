import { Studio } from "./Studio";
import { savedTheme, sheetFont } from "./theme";

export const metadata = {
  title: "Lead Sheet · Practice studio",
  robots: { index: false },
};

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    edit?: string;
    chords?: string;
    shift?: string;
  }>;
}) {
  const [{ view, chords, shift, edit }, theme] = await Promise.all([
    searchParams,
    savedTheme(),
  ]);
  return (
    <div className={sheetFont.variable}>
      <Studio
        initialTheme={theme}
        initialEdit={edit === "1"}
        initialMode={
          view === "chords"
            ? "Chords"
            : view === "fretboard"
              ? "Fretboard"
              : "Guide Lines"
        }
        initialChords={typeof chords === "string" ? chords : undefined}
        initialShift={Number(shift)}
      />
    </div>
  );
}
