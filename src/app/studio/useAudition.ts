import { useCallback, useEffect, useRef } from "react";
import * as Tone from "tone";
import { createPiano, pianoStrike } from "@/lib/audio/instruments/trio";

function createPreview() {
  const piano = createPiano(true);
  piano.volume.value = -12;
  let fallback: Tone.PolySynth | undefined;
  let release: ReturnType<typeof setTimeout> | undefined;

  return {
    play(midi: number[], time?: number, velocity = 1) {
      clearTimeout(release);
      fallback?.releaseAll(time);
      if (!midi.length) {
        piano.soft.releaseAll(time);
        return;
      }
      const notes = midi.map((n) => Tone.Frequency(n, "midi").toFrequency());

      // Keep timed string exercises on the beat even on a slow connection.
      if (!piano.soft.loaded) {
        if (!fallback) {
          fallback = new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: "triangle" },
            envelope: {
              attack: 0.008,
              decay: 0.36,
              sustain: 0.12,
              release: 0.3,
            },
          }).toDestination();
          fallback.volume.value = -13;
        }
        if (time === undefined) fallback.triggerAttackRelease(notes, 0.65);
        else fallback.triggerAttack(notes, time, velocity);
        return;
      }

      const now = time ?? Tone.now();
      piano.soft.releaseAll(now);
      const top = Math.max(...notes);
      for (const note of notes) {
        const strike = pianoStrike(0.25, note === top, true);
        piano.soft.triggerAttack(note, now, strike.velocity * velocity);
      }
      if (time === undefined)
        release = setTimeout(() => piano.soft.releaseAll(), 650);
    },
    dispose() {
      clearTimeout(release);
      piano.dispose();
      fallback?.dispose();
    },
  };
}

// A separate piano lets taps release their own notes without cutting off the trio.
export function useAudition() {
  const preview = useRef<ReturnType<typeof createPreview> | null>(null);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) preview.current ??= createPreview();
    });
    return () => {
      cancelled = true;
      preview.current?.dispose();
      preview.current = null;
    };
  }, []);

  return useCallback((midi: number[], time?: number, velocity?: number) => {
    preview.current ??= createPreview();
    const voice = preview.current;
    const play = () => {
      if (preview.current === voice) voice.play(midi, time, velocity);
    };
    if (Tone.getContext().state === "running") play();
    else void Tone.start().then(play);
  }, []);
}
