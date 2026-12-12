import sharp from "sharp";
import { expect, it } from "vitest";
import manifest from "@/app/manifest.json";

it.each([
  ...manifest.icons.map(({ src, sizes }) => ({
    file: `public${src.split("?")[0]}`,
    sizes,
  })),
  { file: "public/icons/apple-touch-icon-180.png", sizes: "180x180" },
  { file: "src/app/opengraph-image.png", sizes: "1200x630" },
])("renders the green mark on opaque paper at the advertised size in $file", async ({
  file,
  sizes,
}) => {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(`${info.width}x${info.height}`).toBe(sizes);
  expect([...data.subarray(0, 4)]).toEqual([234, 232, 222, 255]);
  expect(data.includes(Buffer.from([52, 89, 79, 255]))).toBe(true);
});
