import { DM_Serif_Display } from "next/font/google";
import { cookies } from "next/headers";
import { Studio } from "./Studio";

const type = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--studio-serif",
});
export const metadata = {
  title: "Lead Sheet · Practice studio",
  robots: { index: false },
};

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; chords?: string; shift?: string }>;
}) {
  const [{ view, chords, shift }, preferences] = await Promise.all([
    searchParams,
    cookies(),
  ]);
  const theme = preferences.get("fretpad-studio-theme")?.value;
  return (
    <div className={type.variable}>
      <Studio
        initialTheme={theme === "light" || theme === "dark" ? theme : undefined}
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
