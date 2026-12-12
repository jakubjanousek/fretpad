import { DEFAULT_SHARE_MODE } from "@/lib/modes";
import { decodeStateFromUrl } from "@/lib/persistence";

export type BookmarkQuery = {
  chords?: string;
  name?: string;
  tempo?: string;
  p?: string;
};

export function practiceBookmark({ chords, name, tempo, p }: BookmarkQuery) {
  const path = `/practice/${DEFAULT_SHARE_MODE}`;
  if (chords) {
    const params = new URLSearchParams({ chords });
    if (name) params.set("name", name);
    if (tempo) params.set("tempo", tempo);
    return `${path}?${params}`;
  }
  if (p && decodeStateFromUrl(p)) {
    return `${path}?p=${encodeURIComponent(p)}`;
  }
  return null;
}
