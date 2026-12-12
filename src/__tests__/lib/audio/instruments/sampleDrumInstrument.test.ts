import { beforeEach, describe, expect, it, vi } from "vitest";

const buffers: Array<{ url: string; dispose: ReturnType<typeof vi.fn> }> = [];
const hits: Array<{
  buffer: { url: string };
  start: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
}> = [];
vi.mock("tone", () => ({
  ToneAudioBuffer: class {
    url = "";
    dispose = vi.fn();
    async load(url: string) {
      this.url = url;
      buffers.push(this);
    }
  },
  ToneBufferSource: class {
    buffer: { url: string };
    start = vi.fn();
    dispose = vi.fn();
    connect() {
      return this;
    }
    constructor({ url }: { url: { url: string } }) {
      this.buffer = url;
      hits.push(this);
    }
  },
  Gain: class {
    gain = { value: 1 };
    chain = vi.fn();
    connect = vi.fn().mockReturnValue(this);
    dispose = vi.fn();
  },
  Filter: class {
    dispose = vi.fn();
  },
  Reverb: class {
    dispose = vi.fn();
  },
  Compressor: class {
    dispose = vi.fn();
  },
  Destination: {},
  loaded: vi.fn().mockResolvedValue(undefined),
  now: vi.fn(() => 0),
  dbToGain: vi.fn((db: number) => 10 ** (db / 20)),
}));

import { createSampleDrumInstrument } from "@/lib/audio/instruments/sampleDrumInstrument";

beforeEach(() => {
  buffers.length = 0;
  hits.length = 0;
});

describe("sampleDrumInstrument", () => {
  it("returns an object with trigger, setVolume, and dispose", async () => {
    const drum = await createSampleDrumInstrument(-8);

    expect(drum).toHaveProperty("trigger");
    expect(drum).toHaveProperty("setVolume");
    expect(drum).toHaveProperty("dispose");
    expect(typeof drum.trigger).toBe("function");
    expect(typeof drum.setVolume).toBe("function");
    expect(typeof drum.dispose).toBe("function");
  });

  it("loads samples for all drum sounds with velocity layers", async () => {
    await createSampleDrumInstrument(-8);

    // 5 sounds (kick, snare, hihat, hihatOpen, ride) x 2 velocity layers = 10 players
    expect(buffers.length).toBe(10);
  });

  it("trigger calls start on the correct velocity layer player", async () => {
    const drum = await createSampleDrumInstrument(-8);
    const time = 5.0;

    // Soft hit — should use soft layer
    drum.trigger("ride", time, 0.3);

    // Hard hit — should use hard layer
    drum.trigger("ride", time, 0.9);

    expect(hits.map((hit) => hit.buffer.url.split("/").pop())).toEqual([
      "ride-soft.mp3",
      "ride-hard.mp3",
    ]);
    expect(hits[0]?.start).toHaveBeenCalledWith(
      time,
      0,
      undefined,
      expect.any(Number),
    );
  });
  it("releases samples and ringing tails", async () => {
    const drum = await createSampleDrumInstrument(-8);
    drum.trigger("ride", 2, 0.3);
    drum.dispose();
    for (const resource of [...buffers, ...hits])
      expect(resource.dispose).toHaveBeenCalled();
  });
  it("lets successive cymbal hits ring out", async () => {
    const drums = await createSampleDrumInstrument(-8);
    drums.trigger("ride", 1, 0.3);
    drums.trigger("ride", 1.3, 0.35);
    expect(hits).toHaveLength(2);
    expect(hits[0]?.dispose).not.toHaveBeenCalled();
  });
});
it("voices a beat-one ride accent differently from a skip note at swing velocities", async () => {
  const kit = await createSampleDrumInstrument(-8);
  kit.trigger("ride", 0, 0.48);
  kit.trigger("ride", 0.32, 0.18);
  expect(hits[0]?.buffer.url).not.toEqual(hits[1]?.buffer.url);
});
it("keeps the cymbals behind the snare at equal strike velocity", async () => {
  const kit = await createSampleDrumInstrument(-8);
  for (const sound of ["snare", "ride", "hihat", "hihatOpen"] as const)
    kit.trigger(sound, 1, 0.35);
  const levels = hits.map((hit) => Number(hit.start.mock.calls[0]?.[3]));
  for (const cymbal of levels.slice(1))
    expect(cymbal).toBeLessThan(levels[0] ?? 0);
});
