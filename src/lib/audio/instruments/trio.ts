import * as Tone from "tone";
import type { BassInstrument } from "./bassInstrument";
import type { ChordInstrument } from "./chordInstrument";

// Both banks keep transposition within a semitone.
function bank(
  name: string,
  first: number,
  last: number,
  step: number,
): Record<number, string> {
  const urls: Record<number, string> = {};
  for (let midi = first; midi <= last; midi += step)
    urls[midi] = `/samples/trio/${name}-${midi}.mp3`;
  return urls;
}
export const trioSamples = {
  bass: bank("bass", 28, 50, 2),
  soft: bank("holm-4", 48, 75, 3),
  accent: bank("holm-8", 48, 75, 3),
};

export function pianoStrike(
  chordVelocity: number,
  top: boolean,
  night = false,
) {
  const raw = chordVelocity * (top ? 1.12 : 0.94);
  // Ease the strongest accents toward 0.32 after weighting the top note.
  // Reserve the brighter recording for deliberate accents.
  const velocity =
    raw <= 0.26 ? raw : 0.26 + 0.06 * Math.tanh((raw - 0.26) / 0.06);
  return {
    velocity,
    bank: night || velocity < 0.295 ? trioSamples.soft : trioSamples.accent,
  };
}

export function createPiano(night: boolean) {
  const soft = new Tone.Sampler({
    urls: trioSamples.soft,
    attack: night ? 0.015 : 0,
    release: night ? 0.32 : 0.38,
  });
  const accent = night
    ? undefined
    : new Tone.Sampler({ urls: trioSamples.accent, release: 0.38 });
  const piano = new Tone.Volume();
  soft.connect(piano);
  accent?.connect(piano);
  const room = new Tone.Reverb({
    decay: 1.15,
    preDelay: 0.014,
    wet: night ? 0.135 : 0.075,
  });
  const pan = new Tone.Panner(-0.15);
  // Match the quieter piano bank to the upright at the default mixer levels.
  const pianoGain = new Tone.Gain(night ? 31 : 11.8);
  const felt = night ? new Tone.Filter(2200, "lowpass") : undefined;
  if (felt) piano.connect(felt);
  (felt ?? piano).chain(pan, room, pianoGain, Tone.Destination);
  return {
    soft,
    accent,
    volume: piano.volume,
    dispose() {
      piano.dispose();
      soft.dispose();
      accent?.dispose();
      felt?.dispose();
      pan.dispose();
      room.dispose();
      pianoGain.dispose();
    },
  };
}

export function createAcousticPair(night = false) {
  const bass = new Tone.Sampler({
    urls: trioSamples.bass,
    release: night ? 0.21 : 0.09,
  });
  const warmth = new Tone.Filter(night ? 1550 : 3400, "lowpass");
  const bassGain = new Tone.Gain(3.2);
  bass.chain(warmth, bassGain, Tone.Destination);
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
  const piano = createPiano(night);
  const { soft, accent } = piano;
  const keys: ChordInstrument = {
    volume: piano.volume,
    triggerAttackRelease(notes, duration, time = Tone.now(), velocity = 0.4) {
      const onset = Tone.Time(time).toSeconds();

      // A small spread gives the top voice a distinct attack.
      notes.forEach((note, i) => {
        const strike = pianoStrike(velocity, i === notes.length - 1, night);
        const layer =
          strike.bank === trioSamples.soft ? soft : (accent ?? soft);
        layer.triggerAttackRelease(
          note,
          duration,
          onset + i * (night ? 0.011 : 0.003),
          strike.velocity,
        );
      });
    },
    dispose: piano.dispose,
  };
  return {
    bass: upright,
    chord: keys,
    loaded: () => bass.loaded && soft.loaded && (!accent || accent.loaded),
  };
}
