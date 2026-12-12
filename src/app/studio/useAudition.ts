import { useCallback, useEffect, useRef } from "react";
import * as Tone from "tone";

// A separate, short pluck so inspecting a fingering never resets the trio.
export function useAudition() {
  const synth = useRef<Tone.PolySynth | null>(null);
  useEffect(
    () => () => {
      synth.current?.dispose();
      synth.current = null;
    },
    [],
  );
  return useCallback((midi: number[]) => {
    if (!synth.current) {
      synth.current = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: "triangle" },
        envelope: { attack: 0.008, decay: 0.36, sustain: 0.12, release: 0.3 },
      }).toDestination();
      synth.current.volume.value = -13;
    }
    const voice = synth.current;
    const play = () => {
      if (synth.current !== voice) return;
      voice.releaseAll();
      voice.triggerAttackRelease(
        midi.map((n) => Tone.Frequency(n, "midi").toFrequency()),
        0.65,
      );
    };
    if (Tone.getContext().state === "running") play();
    else void Tone.start().then(play);
  }, []);
}
