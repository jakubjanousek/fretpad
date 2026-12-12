#!/usr/bin/env node
// Run with node scripts/generate-icons.mjs. ImageMagick 7 packs the ICO frames.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const paper = "#eae8de";
const logo = `${root}src/components/brand/swing.svg`;

// The first 256 units of the lockup contain just the tilted cat.
const cat = await sharp(logo, { density: 288 })
  .extract({ left: 0, top: 0, width: 1024, height: 1024 })
  .png()
  .toBuffer();

for (const [name, size, inset] of [
  ["icon-192", 192, 32],
  ["icon-512", 512, 86],
  ["apple-touch-icon-180", 180, 30],
  ["maskable-icon-512", 512, 110],
]) {
  await sharp(cat)
    .resize(size - 2 * inset)
    .extend({
      top: inset,
      bottom: inset,
      left: inset,
      right: inset,
      background: paper,
    })
    .flatten({ background: paper })
    .toFile(`${root}public/icons/${name}.png`);
}

const mark = await sharp(logo).resize(840).png().toBuffer();
await sharp({
  create: { width: 1200, height: 630, channels: 3, background: paper },
})
  .composite([{ input: mark }])
  .png()
  .toFile(`${root}src/app/opengraph-image.png`);

// Level whiskers stay a full pixel wide at 16px.
const tab = await sharp(`${root}src/components/brand/tab.svg`)
  .resize(16)
  .flatten({ background: paper })
  .png()
  .toBuffer();
execFileSync(
  "magick",
  [
    "png:-",
    "(",
    "public/icons/icon-512.png",
    "-shave",
    "64x64",
    "-resize",
    "32x32",
    ")",
    "(",
    "public/icons/icon-512.png",
    "-shave",
    "64x64",
    "-resize",
    "48x48",
    ")",
    "src/app/favicon.ico",
  ],
  { cwd: root, input: tab },
);
