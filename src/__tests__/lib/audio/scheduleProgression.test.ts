import { Note } from "tonal";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toneMock = vi.hoisted(() => {
  const scheduled: Array<{
    callback: (audioTime: number) => void;
    time: string;
  }> = [];

  const transport = {
    schedule: vi.fn((callback: (audioTime: number) => void, time: string) => {
      scheduled.push({ callback, time });
      return scheduled.length;
    }),
    clear: vi.fn(),
  };

  return {
    scheduled,
    transport,
  };
});

vi.mock("tone", () => ({
  Draw: {
    schedule: vi.fn((callback: () => void) => {
      callback();
    }),
  },
  getTransport: () => toneMock.transport,
  now: () => 0,
}));

import { scheduleProgression } from "@/lib/audio";
import { parseTimeToBeats } from "@/lib/audio/scheduler";
import { jazzSwingStyle } from "@/lib/audio/styles/jazzSwing";
import { parseProgression } from "@/lib/theory/progression";

function collectChordEventBeats(progressionText: string): number[] {
  const progression = parseProgression(progressionText);
  expect(progression).not.toBeNull();
  if (!progression) {
    throw new Error(`Expected progression to parse: ${progressionText}`);
  }

  const chordInstrument = {
    dispose: vi.fn(),
    triggerAttackRelease: vi.fn(),
    volume: { value: -16 },
  };
  const bassInstrument = {
    dispose: vi.fn(),
    triggerAttackRelease: vi.fn(),
    volume: { value: -8 },
  };

  scheduleProgression(
    progression,
    jazzSwingStyle,
    {
      bass: bassInstrument,
      chord: chordInstrument,
    },
    vi.fn(),
    {
      bpm: 120,
      compingVariations: true,
    },
  );

  const chordEventBeats: number[] = [];

  for (const scheduledEvent of toneMock.scheduled) {
    const beforeCalls = chordInstrument.triggerAttackRelease.mock.calls.length;
    scheduledEvent.callback(0);
    if (chordInstrument.triggerAttackRelease.mock.calls.length > beforeCalls) {
      chordEventBeats.push(parseTimeToBeats(scheduledEvent.time));
    }
  }

  return chordEventBeats.sort((left, right) => left - right);
}

describe("scheduleProgression comping placement", () => {
  beforeEach(() => {
    toneMock.scheduled.length = 0;
    toneMock.transport.schedule.mockClear();
    toneMock.transport.clear.mockClear();
  });

  it("states each full-bar chord within the first beat of its bar", () => {
    const chordEventBeats = collectChordEventBeats(
      "| Dm7 | G7 | Cmaj7 | Cmaj7 |",
    );

    for (let barIndex = 0; barIndex < 4; barIndex++) {
      const barStartBeat = barIndex * 4;
      const relativeChordBeats = chordEventBeats
        .filter((beat) => beat >= barStartBeat && beat < barStartBeat + 4)
        .map((beat) => beat - barStartBeat);

      expect(relativeChordBeats.length).toBeGreaterThan(0);
      expect(relativeChordBeats[0]).toBeLessThanOrEqual(1);
    }
  });

  it("restarts comping from the top of each half-bar chord slot", () => {
    const chordEventBeats = collectChordEventBeats("| Dm7 G7 | Cmaj7 |");

    const firstHalfRelativeBeats = chordEventBeats
      .filter((beat) => beat >= 0 && beat < 2)
      .map((beat) => beat);
    const secondHalfRelativeBeats = chordEventBeats
      .filter((beat) => beat >= 2 && beat < 4)
      .map((beat) => beat - 2);

    expect(firstHalfRelativeBeats.length).toBeGreaterThan(0);
    expect(secondHalfRelativeBeats.length).toBeGreaterThan(0);
    expect(firstHalfRelativeBeats[0]).toBeLessThanOrEqual(1);
    expect(secondHalfRelativeBeats[0]).toBeLessThanOrEqual(1);
  });
});

it("keeps a walking line in upright range and voices the piano close to middle C", () => {
  const p = parseProgression(
    "Bb7|Eb7|Bb7|Fm7 Bb7|Eb7|Edim7|Bb7|Dm7 G7|Cm7|F7|Bb7 G7|Cm7 F7",
  );
  if (!p) throw Error();
  const renderChorus = (loopIteration: number, compingVariations = true) => {
    toneMock.scheduled.length = 0;
    const bass: number[] = [];
    const piano: number[][] = [];
    const drums: string[] = [];
    scheduleProgression(
      p,
      jazzSwingStyle,
      {
        bass: {
          volume: { value: 0 },
          dispose: vi.fn(),
          triggerAttackRelease: (note) => bass.push(Note.midi(note) ?? 0),
        },
        chord: {
          volume: { value: 0 },
          dispose: vi.fn(),
          triggerAttackRelease: (notes) =>
            piano.push(notes.map((n) => Note.midi(n) ?? 0)),
        },
        drums: {
          setVolume: vi.fn(),
          dispose: vi.fn(),
          trigger: (sound) => drums.push(sound),
        },
      },
      vi.fn(),
      { bpm: 120, loopIteration, compingVariations },
    );
    for (const e of toneMock.scheduled) e.callback(1);
    return { bass, piano, drums };
  };
  const first = renderChorus(0);
  expect(first.bass).toHaveLength(48);
  // Bb7 to Eb7, stepwise opening then broken chord and chromatic resolution.
  expect(first.bass.slice(0, 5)).toEqual([34, 36, 38, 40, 39]);
  expect(renderChorus(1).bass.slice(0, 5)).toEqual([34, 38, 41, 40, 39]);
  expect(renderChorus(0, false)).toEqual(renderChorus(2, false));

  expect(first.bass.every((m) => m >= 28 && m <= 50)).toBe(true);
  expect(
    first.bass.every((m, i) => Math.abs(m - (first.bass[i - 1] ?? m)) <= 7),
  ).toBe(true);
  expect(first.piano.flat().every((m) => m >= 48 && m <= 76)).toBe(true);
  expect(first.piano.length).toBeLessThan(renderChorus(1).piano.length);
  expect(renderChorus(2).drums).toContain("hihatOpen");
  expect(renderChorus(0)).toEqual(first);
});

function compingAt(
  bpm: number,
  changes = "Dm7|G7|Cmaj7|Cmaj7",
  compingVariations = false,
  loopIteration = 0,
) {
  const progression = parseProgression(changes);
  if (!progression) throw Error(changes);
  toneMock.scheduled.length = 0;
  const hits: {
    beat: number;
    length: number;
    notes: number[];
    velocity: number;
  }[] = [];
  const ride: number[] = [];
  scheduleProgression(
    progression,
    jazzSwingStyle,
    {
      bass: {
        volume: { value: 0 },
        dispose: vi.fn(),
        triggerAttackRelease: vi.fn(),
      },
      chord: {
        volume: { value: 0 },
        dispose: vi.fn(),
        triggerAttackRelease: (notes, duration, beat, velocity) =>
          hits.push({
            beat: Number(beat),
            velocity: velocity ?? 1,
            length: parseTimeToBeats(String(duration)),
            notes: notes.map((n) => Note.midi(n) ?? 0),
          }),
      },
      drums: {
        setVolume: vi.fn(),
        dispose: vi.fn(),
        trigger: (sound, t) => {
          if (sound === "ride") ride.push(t);
        },
      },
    },
    vi.fn(),
    { bpm, compingVariations, loopIteration },
  );
  for (const { callback, time } of toneMock.scheduled)
    callback(parseTimeToBeats(time));
  return { hits, ride };
}

it.each([
  80, 120, 160, 200,
])("locks the piano answer to the ride skip at %i bpm", (bpm) => {
  const { hits, ride } = compingAt(bpm);
  const skip = ride.find((t) => t > 1.3 && t < 1.9);
  const answer = hits.find((h) => h.beat > 1.3 && h.beat < 1.9);
  if (!skip || !answer) throw Error("Missing Charleston response");
  expect((Math.abs(answer.beat - skip) * 60000) / bpm).toBeLessThan(30);
  expect(answer.length).toBeGreaterThan(hits[0]?.length ?? 0);
});
it("holds common tones and resolves both guide tones through a major ii–V–I", () => {
  const { hits } = compingAt(120);
  const shapes = [0, 4, 8].map(
    (start) => hits.find((h) => h.beat >= start && h.beat < start + 1)?.notes,
  );
  expect(shapes).toEqual([
    [53, 57, 60, 64],
    [53, 57, 59, 64],
    [52, 55, 59, 62],
  ]);
});
it("releases the piano before the next change, including split bars", () => {
  const { hits } = compingAt(120, "Dm7 G7|Cmaj7 Am7");
  for (const hit of hits)
    expect(hit.beat + hit.length).toBeLessThan(
      (Math.floor(hit.beat / 2) + 1) * 2,
    );
});
it("keeps a softer recurring piano figure and answers on all four bars", () => {
  for (const loop of [0, 1, 2]) {
    const { hits } = compingAt(120, undefined, true, loop);
    const bars = [0, 4, 8, 12].map((start) =>
      hits.filter((h) => h.beat >= start && h.beat < start + 4),
    );
    for (const bar of bars) {
      expect(bar.length).toBeGreaterThanOrEqual(2);
      expect(bar.some((h) => h.length >= 0.9)).toBe(true);
      expect(bar.every((h) => h.velocity < 0.36)).toBe(true);
    }
    for (const i of [0, 2]) {
      const attacks = bars[i]?.map((h) => Math.round((h.beat - 4 * i) * 3));
      expect(attacks?.slice(0, 2)).toEqual([0, 5]);
    }
  }
});

it("answers a dominant with a step from the thirteenth to the fifth over steady guide tones", () => {
  const { hits } = compingAt(120, "Bb7|Eb7|Bb7|Bb7", true);
  const opening = hits.filter((h) => h.beat < 4);
  expect(opening.map((h) => h.notes.at(-1))).toEqual([67, 65]);
  for (const hit of opening) {
    expect(hit.notes.map((n) => n % 12)).toEqual(
      expect.arrayContaining([2, 8]),
    );
  }
});

it("leaves a light pickup into bar three and space at the end of the phrase", () => {
  const { hits } = compingAt(120, undefined, true);
  const second = hits.filter((h) => h.beat >= 4 && h.beat < 8);
  expect(second.map((h) => Math.round(h.beat * 3))).toEqual([14, 18, 21]);
  expect(second[2]?.velocity).toBeLessThan(second[0]?.velocity ?? 0);
  expect(hits.filter((h) => h.beat >= 12)).toHaveLength(2);
});

import { lateNightStyle } from "@/lib/audio/styles/lateNight";

describe("Late Night trio", () => {
  function play(
    chart: string,
    bpm: number,
    loopIteration = 0,
    comping?: "steady" | "spacious" | "alternating",
  ) {
    toneMock.scheduled.length = 0;
    const chord = vi.fn(),
      bass = vi.fn(),
      drums = vi.fn();
    const instrument = { volume: { value: 0 }, dispose: vi.fn() };
    const progression = parseProgression(chart);
    if (!progression) throw Error(chart);
    scheduleProgression(
      progression,
      lateNightStyle,
      {
        chord: { ...instrument, triggerAttackRelease: chord },
        bass: { ...instrument, triggerAttackRelease: bass },
        drums: { trigger: drums, setVolume: vi.fn(), dispose: vi.fn() },
      },
      vi.fn(),
      { bpm, loopIteration, comping },
    );
    for (const event of toneMock.scheduled)
      event.callback(parseTimeToBeats(event.time));
    return {
      keys: chord.mock.calls,
      low: bass.mock.calls,
      kit: drums.mock.calls,
    };
  }
  it.each([
    66, 88, 120, 190,
  ])("plays the soft rootless phrase over brushed time at %i bpm", (bpm) => {
    const { keys, low, kit } = play("Dm7 | G7 | Cmaj7 | A7#5", bpm);
    expect(
      keys
        .filter((k) => k[2] % 4 < 0.1)
        .map((k) => k[0].map((n: string) => Note.midi(n))),
    ).toEqual([
      [53, 60, 64],
      [53, 59, 64],
      [52, 59, 62],
      [55, 61, 65],
    ]);
    expect(keys[1]?.[2]).toBeGreaterThan(1.5);
    expect(keys.every((k) => k[3] < 0.3)).toBe(true);
    expect(
      low.slice(0, 3).map((k) => [Note.midi(k[0]), Math.round(k[2])]),
    ).toEqual([
      [38, 0],
      [33, 2],
      [32, 3],
    ]);
    expect(kit.filter((k) => k[0] === "sweep")).toHaveLength(16);
    expect(kit.some((k) => k[0] === "ride")).toBe(false);
  });
  it("leaves space on the next long chorus and follows both half-bar roots", () => {
    const chart = "Dm7 G7 | Cmaj7 | Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7";
    const { keys, low } = play(chart, 88, 1);
    expect(low.slice(0, 4).map((k) => Math.round(k[2]))).toEqual([0, 1, 2, 3]);
    expect(Note.midi(low[2]?.[0])).toBe(31);
    expect(keys.some((k) => k[2] >= 2 && k[2] < 3)).toBe(true);
    expect(parseTimeToBeats(keys[2]?.[1])).toBeGreaterThan(1.5);
    expect(keys).not.toEqual(play(chart, 88).keys);
  });
  it("alternates the brush answers between consecutive bars", () => {
    const { kit } = play("Dm7 | G7 | Cmaj7 | A7", 88);
    const skips = kit.filter((k) => k[1] % 1 > 0.4 && k[1] % 1 < 0.8);
    expect(skips.slice(0, 2).map((k) => [k[0], Math.floor(k[1])])).toEqual([
      ["snare", 1],
      ["edge", 7],
    ]);
  });
  it("locks just the piano pattern while keeping the rhythm section on the same chorus", () => {
    const chart = "Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | Cmaj7";
    for (const loop of [0, 1, 2]) {
      const steady = play(chart, 88, loop, "steady");
      const spacious = play(chart, 88, loop, "spacious");
      expect(parseTimeToBeats(steady.keys[0]?.[1])).toBeLessThan(1);
      expect(parseTimeToBeats(spacious.keys[0]?.[1])).toBeGreaterThan(2);
      expect(steady.low).toEqual(spacious.low);
      expect(steady.kit).toEqual(spacious.kit);
      expect(play(chart, 88, loop, "alternating")).toEqual(
        loop % 2 ? spacious : steady,
      );
      expect(play(chart, 88, loop)).toEqual(
        play(chart, 88, loop, "alternating"),
      );
    }
  });
  it.each([
    [120, 2],
    [180, 3],
    [60, 1],
  ])("gives each piano feel at least 16 seconds on a four-bar loop at %i bpm", (bpm, passes) => {
    const chart = "Dm7 | G7 | Cmaj7 | Cmaj7";
    for (let loop = 0; loop <= 2 * passes; loop++) {
      const feel = loop >= passes && loop < 2 * passes ? "spacious" : "steady";
      expect(play(chart, bpm, loop)).toEqual(play(chart, bpm, loop, feel));
    }
  });
});
