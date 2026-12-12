import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { trioSamples } from "@/lib/audio/instruments/trio";
import { jazzSwingStyle } from "@/lib/audio/styles/jazzSwing";

it("ships playable local acoustic banks and a sampled kit", () => {
  expect(jazzSwingStyle.instruments.drums?.type).toBe("sample");
  for (const bank of Object.values(trioSamples)) {
    expect(Object.keys(bank).length).toBeGreaterThanOrEqual(10);
    for (const file of Object.values(bank)) {
      expect(file).toMatch(/^\/samples\//);
      expect(readFileSync(`public${file}`).length).toBeGreaterThan(5000);
    }
  }
});
