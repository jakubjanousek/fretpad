// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useAudition } from "@/app/studio/useAudition";
import { trioSamples } from "@/lib/audio/instruments/trio";

const audio = vi.hoisted(() => ({
  banks: vi.fn(),
  attack: vi.fn(),
  release: vi.fn(),
  fallback: vi.fn(),
  dispose: vi.fn(),
  loaded: true,
}));

vi.mock("tone", () => {
  class Node {
    volume = { value: 0 };
    chain() {}
    connect() {}
    dispose() {}
    toDestination() {
      return this;
    }
  }
  return {
    Destination: new Node(),
    Volume: Node,
    Gain: Node,
    Filter: Node,
    Panner: Node,
    Reverb: Node,
    Sampler: class extends Node {
      constructor({ urls }: { urls: Record<number, string> }) {
        super();
        audio.banks(urls);
      }
      get loaded() {
        return audio.loaded;
      }
      triggerAttack = audio.attack;
      releaseAll = audio.release;
      dispose = audio.dispose;
    },
    Synth: Node,
    PolySynth: class extends Node {
      triggerAttackRelease = audio.fallback;
      releaseAll() {}
    },
    Frequency: (midi: number) => ({
      toFrequency: () => 440 * 2 ** ((midi - 69) / 12),
    }),
    now: () => 0,
    getContext: () => ({ state: "running" }),
  };
});

afterEach(() => {
  cleanup();
  audio.loaded = true;
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("plays the exact pitches on the soft Yamaha without loading the rest of the trio", async () => {
  const { result, unmount } = renderHook(useAudition);
  await result.current([57, 69]);
  expect(audio.banks.mock.calls).toEqual([[trioSamples.soft]]);
  expect(audio.attack.mock.calls.map(([pitch]) => pitch)).toEqual([220, 440]);
  expect(audio.fallback).not.toHaveBeenCalled();
  unmount();
  expect(audio.dispose).toHaveBeenCalledOnce();
});

it("keeps a slow or unavailable piano audible and switches to samples once ready", async () => {
  audio.loaded = false;
  const { result } = renderHook(useAudition);
  await result.current([69]);
  expect(audio.fallback).toHaveBeenCalledOnce();
  expect(audio.attack).not.toHaveBeenCalled();
  audio.loaded = true;
  await result.current([57]);
  expect(audio.attack).toHaveBeenCalledOnce();
  expect(audio.fallback).toHaveBeenCalledOnce();
});

it("releases the previous chord on a new tap and lets the new one ring for its full duration", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const { result } = renderHook(useAudition);
  await result.current([57]);
  vi.advanceTimersByTime(400);
  audio.release.mockClear();
  await result.current([69]);
  expect(audio.release).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(300);
  expect(audio.release).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(350);
  expect(audio.release).toHaveBeenCalledTimes(2);
});
