import { DM_Serif_Display } from "next/font/google";
import { cookies } from "next/headers";

export const sheetFont = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  variable: "--studio-serif",
});

export async function savedTheme() {
  const preferences = await cookies();
  const theme =
    preferences.get("fretpad-theme")?.value ??
    preferences.get("fretpad-studio-theme")?.value;
  return theme === "light" || theme === "dark" ? theme : undefined;
}
