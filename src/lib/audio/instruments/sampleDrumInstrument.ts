import * as Tone from "tone";
import type { DrumSound } from "@/lib/types";
import type { DrumInstrument } from "./drumInstrument";

interface VelocityLayer {
  buffer: Tone.ToneAudioBuffer;
  maxVelocity: number;
}

type SampleMap = Partial<
  Record<DrumSound, Array<{ url: string; maxVelocity: number }>>
>;
function brush(name: string) {
  return [{ url: `/samples/drums/night/${name}.mp3`, maxVelocity: 1 }];
}
export const nightKit: SampleMap = {
  sweep: brush("sweep"),
  kick: brush("kick"),
  snare: brush("snare"),
  edge: brush("edge"),
  hihat: brush("hihat"),
};

/** Per-sound volume offsets in dB (relative to master), matching synth drum balance */
const SOUND_VOLUME_OFFSETS: Record<DrumSound, number> = {
  edge: -6,
  sweep: 0,
  kick: -8,
  snare: -6,
  hihat: -10,
  hihatOpen: -14,
  ride: -8,
};

const BRUSH_SAMPLES: SampleMap = {
  kick: [
    { url: "/samples/drums/brushes/kick-soft.mp3", maxVelocity: 0.6 },
    { url: "/samples/drums/brushes/kick-hard.mp3", maxVelocity: 1.0 },
  ],
  snare: [
    { url: "/samples/drums/brushes/snare-soft.mp3", maxVelocity: 0.6 },
    { url: "/samples/drums/brushes/snare-hard.mp3", maxVelocity: 1.0 },
  ],
  hihat: [
    { url: "/samples/drums/brushes/hihat-soft.mp3", maxVelocity: 0.6 },
    { url: "/samples/drums/brushes/hihat-hard.mp3", maxVelocity: 1.0 },
  ],
  hihatOpen: [
    { url: "/samples/drums/brushes/hihat-open-soft.mp3", maxVelocity: 0.6 },
    { url: "/samples/drums/brushes/hihat-open-hard.mp3", maxVelocity: 1.0 },
  ],
  ride: [
    { url: "/samples/drums/brushes/ride-soft.mp3", maxVelocity: 0.43 },
    { url: "/samples/drums/brushes/ride-hard.mp3", maxVelocity: 1.0 },
  ],
};

/**
 * Creates a sample-based drum kit instrument.
 * Uses multi-velocity audio samples for a natural sound.
 * Returns the same DrumInstrument interface as the synth version.
 */
export async function createSampleDrumInstrument(
  volume: number,
  sampleKit: SampleMap = BRUSH_SAMPLES,
): Promise<DrumInstrument> {
  const drumBus = new Tone.Gain();
  const highCut = new Tone.Filter(12500, "lowpass");
  const room = new Tone.Reverb({
    decay: 0.9,
    wet: 0.15,
    preDelay: 0.01,
  });
  const compressor = new Tone.Compressor(-24, 4);

  drumBus.chain(highCut, compressor, room, Tone.Destination);

  const layers: Record<string, VelocityLayer[]> = {};
  const active = new Set<Tone.ToneBufferSource>();
  const dispose = () => {
    for (const source of active) source.dispose();
    active.clear();
    for (const layer of Object.values(layers).flat()) layer.buffer.dispose();
    drumBus.dispose();
    highCut.dispose();
    compressor.dispose();
    room.dispose();
  };
  try {
    await Promise.all(
      Object.entries(sampleKit).map(async ([sound, samples]) => {
        layers[sound] = samples.map(({ maxVelocity }) => ({
          buffer: new Tone.ToneAudioBuffer(),
          maxVelocity,
        }));
        await Promise.all(
          layers[sound].map(({ buffer }, i) =>
            buffer.load(samples[i]?.url ?? ""),
          ),
        );
        layers[sound].sort((a, b) => a.maxVelocity - b.maxVelocity);
      }),
    );
  } catch (error) {
    dispose();
    throw error;
  }

  // Set initial volume
  drumBus.gain.value = Tone.dbToGain(volume);

  let sweepIndex = 0;
  return {
    trigger: (sound: DrumSound, time: number, velocity: number) => {
      const soundLayers = layers[sound];
      if (!soundLayers) return;

      // Pick the velocity layer: first one where velocity <= maxVelocity
      const layer =
        soundLayers.find((l) => velocity <= l.maxVelocity) ??
        soundLayers[soundLayers.length - 1];
      if (!layer) return;

      // Each strike owns a source so the next ride hit never cuts its tail.
      const source = new Tone.ToneBufferSource({
        url: layer.buffer,
        fadeIn: sound === "sweep" ? 0.09 : 0,
        fadeOut: sound === "sweep" ? 0.11 : 0,
      }).connect(drumBus);
      active.add(source);
      source.onended = () => {
        active.delete(source);
        source.dispose();
      };
      // Crossfade successive strokes at the transport tempo. Move the
      // start through the recording so the texture never clicks or flams.
      if (sound === "sweep") {
        source.start(
          time,
          0.12 + (sweepIndex++ % 5) * 0.37,
          Tone.Time("4n").toSeconds(),
          velocity * 0.54,
        );
        return;
      }
      if (sampleKit === nightKit) {
        source.start(time, 0, undefined, velocity * 0.9);
        return;
      }
      // The hard ride recording is about 7 dB louder. Match the two
      // layers at the crossover while retaining a little accent.
      const trim = sound === "ride" && layer.maxVelocity === 1 ? -2 : 0;
      const gain =
        Tone.dbToGain(SOUND_VOLUME_OFFSETS[sound] + trim + 3.5) *
        Math.sqrt(velocity / layer.maxVelocity);
      source.start(time, 0, undefined, gain);
    },
    setVolume: (newVolume: number) => {
      drumBus.gain.value = Tone.dbToGain(newVolume);
    },
    dispose,
  };
}
