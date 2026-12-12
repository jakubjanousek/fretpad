import { redirect } from "next/navigation";
import { LandingPage } from "@/components/landing/LandingPage";
import { type BookmarkQuery, practiceBookmark } from "./practice/bookmark";
import { savedTheme, sheetFont } from "./studio/theme";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<BookmarkQuery>;
}) {
  const bookmark = practiceBookmark(await searchParams);
  if (bookmark) redirect(bookmark);

  return (
    <div className={sheetFont.variable}>
      <LandingPage initialTheme={await savedTheme()} />
    </div>
  );
}
