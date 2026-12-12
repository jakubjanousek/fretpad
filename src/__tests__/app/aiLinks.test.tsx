import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Guide from "@/app/for-ai/page";
import Share from "@/app/share/page";
import sitemap from "@/app/sitemap";
import { readChart } from "@/app/studio/chart";
import { SITE_URL } from "@/lib/config";

vi.mock("next/font/google", () => ({
  DM_Serif_Display: () => ({ variable: "serif" }),
}));
vi.mock("next/headers", () => ({ cookies: async () => new Map() }));
it("exposes a crawlable guide with playable examples in all three views", async () => {
  expect(sitemap().map((item) => item.url)).toContain(`${SITE_URL}/for-ai`);
  expect(renderToStaticMarkup(<Share />)).toContain('href="/for-ai"');
  const text = readFileSync("public/llms.txt", "utf8");
  expect(text).toContain("https://fretpad.com/for-ai");
  const html = renderToStaticMarkup(await Guide());
  expect(html).toContain("%23");
  expect(html).toContain('aria-label="FretPad"');
  expect(html).toContain("C/E");
  expect(html).toContain("Fmaj7#11");
  const views = new Set();
  for (const [, href = ""] of html.matchAll(/href="([^"]*\/studio\?[^"]*)"/g)) {
    const params = new URL(href.replaceAll("&amp;", "&"), SITE_URL)
      .searchParams;
    expect(readChart(params.get("chords") ?? "").progression).toBeDefined();
    views.add(params.get("view"));
  }
  expect(views).toEqual(new Set(["chords", "fretboard", "guide-lines"]));
});
