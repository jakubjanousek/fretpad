import * as Tone from "tone";
import type { BassInstrument } from "./bassInstrument";
import type { ChordInstrument } from "./chordInstrument";

// Whole-tone spacing keeps transposition within one semitone.
function bank(
  name: string,
  first: number,
  last: number,
): Record<number, string> {
  const urls: Record<number, string> = {};
  for (let midi = first; midi <= last; midi += 2)
    urls[midi] = `/samples/trio/${name}-${midi}.mp3`;
  return urls;
}
export const trioSamples = {
  bass: bank("bass", 28, 50),
  piano: bank("piano", 48, 76),
};

export function createAcousticPair() {
  const bass = new Tone.Sampler({ urls: trioSamples.bass, release: 0.09 });
  const piano = new Tone.Sampler({
    urls: trioSamples.piano,
    attack: 0.012,
    release: 0.34,
  });
  // The bank has one recorded dynamic per pitch. Soften the hammer
  // transient on lighter strikes without moving the mixer fader.
  const touch = new Tone.Filter({ frequency: 2400, type: "lowpass", Q: 0.55 });
  const warmth = new Tone.Filter(3400, "lowpass");
  const room = new Tone.Reverb({ decay: 1.15, preDelay: 0.014, wet: 0.075 });
  const pan = new Tone.Panner(-0.15);
  const bassGain = new Tone.Gain(3.2);
  // Match the quieter piano bank to the upright at the default mixer levels.
  const pianoGain = new Tone.Gain(27);
  bass.chain(warmth, bassGain, Tone.Destination);
  piano.chain(touch, pan, room, pianoGain, Tone.Destination);
  const upright: BassInstrument = {
    volume: bass.volume,
    triggerAttackRelease(note, duration, time, velocity) {
      bass.triggerAttackRelease(note, duration, time, velocity);
    },
    dispose() {
      bass.dispose();
      warmth.dispose();
      bassGain.dispose();
    },
  };
  const keys: ChordInstrument = {
    volume: piano.volume,
    triggerAttackRelease(notes, duration, time = Tone.now(), velocity = 0.4) {
      const onset = Tone.Time(time).toSeconds();
      touch.frequency.setTargetAtTime(1300 + velocity * 4000, onset, 0.008);
      // A small spread gives the top voice a distinct attack.
      notes.forEach((note, i) => {
        piano.triggerAttackRelease(
          note,
          duration,
          onset + i * 0.003,
          velocity * (i === notes.length - 1 ? 1.12 : 0.94),
        );
      });
    },
    dispose() {
      piano.dispose();
      touch.dispose();
      pan.dispose();
      room.dispose();
      pianoGain.dispose();
    },
  };
  return {
    bass: upright,
    chord: keys,
    loaded: () => bass.loaded && piano.loaded,
  };
}
