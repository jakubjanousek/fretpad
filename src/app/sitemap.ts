import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: `${SITE_URL}/for-ai` },
    {
      url: SITE_URL,
      lastModified,
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/exercises/jazz-blues-in-bb`,
    },
    { url: `${SITE_URL}/exercises/ii-v-i-in-c` },
    { url: `${SITE_URL}/exercises/guide-tones-guitar` },
    {
      url: `${SITE_URL}/share`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];
}
