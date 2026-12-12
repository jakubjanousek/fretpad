import { redirect } from "next/navigation";
import { DEFAULT_SHARE_MODE } from "@/lib/modes";
import { type BookmarkQuery, practiceBookmark } from "./bookmark";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<BookmarkQuery>;
}) {
  redirect(
    practiceBookmark(await searchParams) ?? `/practice/${DEFAULT_SHARE_MODE}`,
  );
}
