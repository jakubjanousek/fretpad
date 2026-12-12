import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { pianoStrike, trioSamples } from "@/lib/audio/instruments/trio";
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

it("uses separate recordings for soft and accented piano strikes at the same pitch", () => {
  const soft = pianoStrike(0.2, true).bank;
  const accent = pianoStrike(0.32, true).bank;
  expect(Object.keys(soft)).toEqual(Object.keys(accent));
  for (const midi of Object.keys(soft)) {
    const quiet = soft[Number(midi)];
    const loud = accent[Number(midi)];
    expect(quiet).toBeTruthy();
    expect(loud).toBeTruthy();
    expect(quiet).not.toEqual(loud);
  }
});

it("keeps gentle notes intact and eases into accents without flattening the top line", () => {
  expect(pianoStrike(0.22, false).velocity).toBeCloseTo(0.22 * 0.94);
  expect(pianoStrike(0.22, true).velocity).toBeCloseTo(0.22 * 1.12);
  expect(pianoStrike(0.31, false).bank).toBe(trioSamples.soft);
  const lead = pianoStrike(0.31, true);
  expect(lead.bank).toBe(trioSamples.accent);
  expect(lead.velocity).toBeGreaterThan(pianoStrike(0.31, false).velocity);
  expect(pianoStrike(0.36, true).velocity).toBeGreaterThan(lead.velocity);
  expect(pianoStrike(0.36, true).velocity).toBeLessThan(0.32);
});

import { nightKit } from "@/lib/audio/instruments/sampleDrumInstrument";

it("ships the brush sweep, two snare articulations, pedal and soft kick locally", () => {
  for (const sound of ["sweep", "snare", "edge", "hihat", "kick"] as const) {
    const path = nightKit[sound]?.[0]?.url;
    expect(path).toMatch(/^\/samples\//);
    expect(readFileSync(`public${path}`).length).toBeGreaterThan(1000);
  }
});
it("keeps the Yamaha on the soft recording even at the crest of a Late Night phrase", () => {
  expect(pianoStrike(0.35, true, true).bank).toBe(trioSamples.soft);
});
