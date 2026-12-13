"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as Tone from "tone";
import {
  type BassInstrument,
  type ChordInstrument,
  clearScheduledEvents,
  createBassInstrument,
  createChordInstrument,
  createDrumInstrument,
  createMetronomeInstrument,
  createSampleDrumInstrument,
  type DrumInstrument,
  type MetronomeInstrument,
  scheduleCountIn,
  scheduleProgression,
} from "@/lib/audio";
import { nightKit } from "@/lib/audio/instruments/sampleDrumInstrument";
import { createAcousticPair } from "@/lib/audio/instruments/trio";
import { beatsToTime } from "@/lib/audio/scheduler";
import type {
  BackingTrackConfig,
  MetronomeConfig,
  Progression,
  StyleDefinition,
  TempoRampConfig,
} from "@/lib/types";
import { useAppStore } from "@/state/useAppStore";

type AudioContextState = "suspended" | "running" | "closed";

let activeAudioEngineGeneration = 0;

interface UseAudioEngineOptions {
  progression: Progression;
  tempo: number;
  style: StyleDefinition;
  metronome: MetronomeConfig;
  backingTrack: BackingTrackConfig;
  tempoRamp: TempoRampConfig;
  onChordChange: (barIndex: number, chordIndex: number) => void;
  onLoop: () => void;
  onStop: () => void;
}

export interface SoloPlayback {
  once: boolean;
  events: { beat: number; audio: (time: number) => void; draw: () => void }[];
  onEnd: () => void;
}

interface AudioEngineReturn {
  start: (solo?: SoloPlayback) => Promise<void>;
  stop: () => void;
  resume: () => Promise<void>;
  isReady: boolean;
  fallback: boolean;
  audioContextState: AudioContextState;
}

/**
 * Audio engine hook using Tone.js for playback control.
 * Schedules backing track patterns based on the progression, style, and tempo.
 */
export function useAudioEngine({
  progression,
  tempo,
  style,
  metronome,
  backingTrack,
  onChordChange,
  onLoop,
  onStop,
}: UseAudioEngineOptions): AudioEngineReturn {
  const bassRef = useRef<BassInstrument | null>(null);
  const chordRef = useRef<ChordInstrument | null>(null);
  const drumsRef = useRef<DrumInstrument | null>(null);
  const metronomeRef = useRef<MetronomeInstrument | null>(null);
  const countInEventIdsRef = useRef<number[]>([]);
  const scheduledEventsRef = useRef<number[]>([]);
  const [sound, setSound] = useState<"loading" | "acoustic" | "fallback">(
    "loading",
  );
  const isPlayingRef = useRef(false);
  const loopIterationRef = useRef(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const engineGenerationRef = useRef(0);
  const [audioContextState, setAudioContextState] =
    useState<AudioContextState>("suspended");
  // Counter that increments when instruments are recreated, triggering volume effect
  const [instrumentVersion, setInstrumentVersion] = useState(0);

  const setIsInterrupted = useAppStore((state) => state.setIsInterrupted);

  if (engineGenerationRef.current === 0) {
    engineGenerationRef.current = ++activeAudioEngineGeneration;
  }

  // Track audio context state and detect interruptions
  useEffect(() => {
    const updateState = () => {
      const context = Tone.getContext();
      const newState = context.state as AudioContextState;
      setAudioContextState(newState);

      // Detect interruption: context suspended/interrupted while we were playing
      if (
        (newState === "suspended" || newState === ("interrupted" as string)) &&
        isPlayingRef.current
      ) {
        setIsInterrupted(true);
      }
    };

    // Update on mount
    updateState();

    // Listen for state changes
    const context = Tone.getContext();
    context.rawContext.addEventListener("statechange", updateState);

    return () => {
      context.rawContext.removeEventListener("statechange", updateState);
    };
  }, [setIsInterrupted]);

  // Re-acquire wake lock when tab becomes visible again (Safari releases it on background)
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;

    const onVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        isPlayingRef.current &&
        (!wakeLockRef.current || wakeLockRef.current.released)
      ) {
        navigator.wakeLock.request("screen").then(
          (sentinel) => {
            wakeLockRef.current = sentinel;
          },
          () => {},
        );
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  // Commit one complete ensemble before playback. Mixer changes never rebuild it.
  useEffect(() => {
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout>;
    setSound("loading");
    metronomeRef.current = createMetronomeInstrument(-12);
    function fallback() {
      if (cancelled || bassRef.current) return;
      bassRef.current = createBassInstrument(style.instruments.bass);
      chordRef.current = createChordInstrument(style.instruments.chord);
      drumsRef.current = createDrumInstrument(-8);
      setSound("fallback");
      setInstrumentVersion((v) => v + 1);
    }
    async function prepare() {
      if (cancelled) return;
      if (style.instruments.drums?.type !== "sample") {
        fallback();
        return;
      }
      timeout = setTimeout(fallback, 6500);
      const night = style.ensemble === "lateNight";
      const pair = createAcousticPair(night);
      let kit: DrumInstrument | undefined;
      try {
        kit = await createSampleDrumInstrument(
          -8,
          night ? nightKit : undefined,
        );
        await Tone.loaded();
        if (!pair.loaded()) throw Error("Incomplete sound bank");
        if (cancelled || bassRef.current) return;
        bassRef.current = pair.bass;
        chordRef.current = pair.chord;
        drumsRef.current = kit;
        setSound("acoustic");
        setInstrumentVersion((v) => v + 1);
      } catch {
        fallback();
      } finally {
        clearTimeout(timeout);
        if (bassRef.current !== pair.bass) {
          pair.bass.dispose();
          pair.chord.dispose();
          kit?.dispose();
        }
      }
    }
    queueMicrotask(prepare);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
      bassRef.current?.dispose();
      chordRef.current?.dispose();
      drumsRef.current?.dispose();
      metronomeRef.current?.dispose();
      bassRef.current = null;
      chordRef.current = null;
      drumsRef.current = null;
      metronomeRef.current = null;
    };
  }, [style]);

  useEffect(() => {
    metronomeRef.current?.setVolume(metronome.volume);
  }, [metronome.volume]);

  useEffect(() => {
    const engineGeneration = engineGenerationRef.current;

    return () => {
      if (engineGeneration === activeAudioEngineGeneration) {
        const transport = Tone.getTransport();
        transport.stop();
        transport.cancel();
      }
    };
  }, []);

  // Handle style/metronome change during playback - reschedule events
  const rescheduleProgression = useCallback(
    (loopIteration: number) => {
      if (!bassRef.current || !chordRef.current) return null;

      clearScheduledEvents(scheduledEventsRef.current);
      scheduledEventsRef.current = [];

      const { eventIds, totalBars } = scheduleProgression(
        progression,
        style,
        {
          bass: bassRef.current,
          chord: chordRef.current,
          metronome: metronomeRef.current ?? undefined,
          drums: drumsRef.current ?? undefined,
        },
        onChordChange,
        {
          metronomeConfig: metronome,
          countInBars: metronome.countIn,
          loopIteration,
          bpm: tempo,
          comping: backingTrack.comping,
          compingVariations: backingTrack.compingVariations,
        },
      );

      scheduledEventsRef.current = eventIds;
      return totalBars;
    },
    [
      progression,
      style,
      onChordChange,
      metronome,
      tempo,
      backingTrack.comping,
      backingTrack.compingVariations,
    ],
  );

  useEffect(() => {
    if (!isPlayingRef.current || !bassRef.current || !chordRef.current) return;

    const transport = Tone.getTransport();

    // Save current position before rescheduling
    const currentPosition = transport.position;

    const totalBars = rescheduleProgression(loopIterationRef.current);
    if (totalBars === null) return;

    // Update loop end if needed
    transport.loopEnd = `${metronome.countIn + totalBars}:0:0`;

    // Restore position
    transport.position = currentPosition;
  }, [metronome.countIn, rescheduleProgression]);

  // Update tempo when it changes (no reschedule needed - Tone.js handles this)
  useEffect(() => {
    Tone.getTransport().bpm.value = tempo;
  }, [tempo]);

  // Handle loop event for tempo ramp
  const onLoopRef = useRef(onLoop);
  onLoopRef.current = onLoop;

  useEffect(() => {
    const transport = Tone.getTransport();
    const handler = () => {
      if (!isPlayingRef.current) return;
      loopIterationRef.current += 1;
      rescheduleProgression(loopIterationRef.current);
      onLoopRef.current();
    };
    transport.on("loop", handler);

    return () => {
      transport.off("loop", handler);
    };
  }, [rescheduleProgression]);

  // Disable Transport.swing — swing is applied per-instrument in the scheduler
  useEffect(() => {
    Tone.getTransport().swing = 0;
  }, []);

  // Update backing track volume and mute state dynamically
  // Also runs when instrumentVersion changes (after instrument recreation)
  // biome-ignore lint/correctness/useExhaustiveDependencies: instrumentVersion is intentionally included to trigger re-run after instrument recreation
  useEffect(() => {
    if (bassRef.current) {
      bassRef.current.volume.value = backingTrack.bassMuted
        ? -Infinity
        : backingTrack.bassVolume;
    }
    if (chordRef.current) {
      chordRef.current.volume.value = backingTrack.chordMuted
        ? -Infinity
        : backingTrack.chordVolume;
    }
    if (drumsRef.current) {
      drumsRef.current.setVolume(
        backingTrack.drumsMuted ? -Infinity : backingTrack.drumsVolume,
      );
    }
  }, [
    instrumentVersion,
    backingTrack.bassVolume,
    backingTrack.chordVolume,
    backingTrack.drumsVolume,
    backingTrack.bassMuted,
    backingTrack.chordMuted,
    backingTrack.drumsMuted,
  ]);

  const start = useCallback(
    async (solo?: SoloPlayback) => {
      if (!bassRef.current || !chordRef.current) return;

      // Ensure audio context is started (required for browser autoplay policy)
      await Tone.start();

      const transport = Tone.getTransport();

      // Stop and reset if already playing
      transport.stop();
      transport.cancel();
      transport.position = 0;
      loopIterationRef.current = 0;

      // Clear previously scheduled events
      clearScheduledEvents(countInEventIdsRef.current);
      countInEventIdsRef.current = [];
      clearScheduledEvents(scheduledEventsRef.current);
      scheduledEventsRef.current = [];

      const beatsPerBar = progression.timeSignature.numerator;
      const countInBars = metronome.countIn;

      // Schedule count-in if enabled and metronome exists
      if (countInBars > 0 && metronomeRef.current) {
        const countInEventIds = scheduleCountIn(
          transport,
          countInBars,
          beatsPerBar,
          metronomeRef.current,
          metronome.accentDownbeat,
        );
        countInEventIdsRef.current = countInEventIds;
      }

      const totalBars = rescheduleProgression(0);
      if (totalBars === null) return;

      // Set up looping - loop only covers the progression, not count-in
      transport.loop = !solo?.once;
      transport.loopStart = `${countInBars}:0:0`;
      transport.loopEnd = `${countInBars + totalBars}:0:0`;

      // Use the backing clock, including tempo changes. These events survive
      // comping reschedules and are removed by transport.cancel() on stop.
      if (solo) {
        for (const event of solo.events) {
          transport.schedule(
            (time) => {
              if (!isPlayingRef.current || loopIterationRef.current % 2 !== 0)
                return;
              event.audio(time);
              Tone.Draw.schedule(event.draw, time);
            },
            beatsToTime(countInBars * beatsPerBar + event.beat),
          );
        }
        if (solo.once) {
          transport.schedule(
            (time) => Tone.Draw.schedule(solo.onEnd, time),
            transport.loopEnd,
          );
        }
      }

      // Trigger first chord immediately (or after count-in delay)
      if (countInBars === 0) {
        onChordChange(0, 0);
      } else {
        // Schedule first chord change after count-in
        transport.schedule((time) => {
          Tone.Draw.schedule(() => {
            onChordChange(0, 0);
          }, time);
        }, `${countInBars}:0:0`);
      }

      // Mark as playing
      isPlayingRef.current = true;

      // Request wake lock to prevent screen dimming during practice
      if ("wakeLock" in navigator) {
        navigator.wakeLock.request("screen").then(
          (sentinel) => {
            wakeLockRef.current = sentinel;
          },
          () => {
            // Fail silently — wake lock not available or denied
          },
        );
      }

      // Start playback
      transport.start();
    },
    [progression, onChordChange, metronome, rescheduleProgression],
  );

  const resume = useCallback(async () => {
    // Resume the AudioContext after iOS interruption
    await Tone.start();
    await Tone.getContext().resume();

    const transport = Tone.getTransport();

    // If transport was playing before interruption, restart it
    if (isPlayingRef.current && transport.state !== "started") {
      transport.start();
    }

    // Re-acquire wake lock
    if ("wakeLock" in navigator) {
      navigator.wakeLock.request("screen").then(
        (sentinel) => {
          wakeLockRef.current = sentinel;
        },
        () => {},
      );
    }

    setIsInterrupted(false);
  }, [setIsInterrupted]);

  const stop = useCallback(() => {
    const transport = Tone.getTransport();
    transport.stop();
    transport.cancel();
    transport.position = 0;
    loopIterationRef.current = 0;

    // Mark as not playing
    isPlayingRef.current = false;

    // Clear interruption state
    setIsInterrupted(false);

    // Release wake lock
    wakeLockRef.current?.release();
    wakeLockRef.current = null;

    // Clear scheduled events
    clearScheduledEvents(countInEventIdsRef.current);
    countInEventIdsRef.current = [];
    clearScheduledEvents(scheduledEventsRef.current);
    scheduledEventsRef.current = [];

    // Reset to first chord
    onStop();
  }, [onStop, setIsInterrupted]);

  return {
    start,
    stop,
    resume,
    isReady: sound !== "loading",
    fallback: sound === "fallback",
    audioContextState,
  };
}
