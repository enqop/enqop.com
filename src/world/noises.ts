import type { Pace } from "./pace";

/** One list of samples for each ear, or only one for both. */
export type Recording = readonly Float32Array<ArrayBuffer>[];

/** What every recording needs: how many samples a second has, its luck, and a turn for everybody else now and then. */
export interface Studio {
  rate: number;
  luck: () => number;
  pace: Pace;
}

/** Samples between two looks at the clock. */
const PIECE = 4096;

const silence = (rate: number, seconds: number, channels: number) =>
  Array.from({ length: channels }, () => new Float32Array(Math.round(seconds * rate)));

/** Every sample after the other. */
async function record({ rate, pace }: Studio, seconds: number, channels: number, sample: (time: number) => number) {
  const recording = silence(rate, seconds, channels);
  for (const data of recording)
    for (let i = 0; i < data.length; i++) {
      if (i % PIECE === 0) await pace();
      data[i] = sample(i / rate);
    }
  return recording;
}

/** What a clap leaves behind between the mountains. */
export const echo = (studio: Studio) =>
  record(studio, 3.6, 2, (t) => (studio.luck() * 2 - 1) * Math.exp(-t * 1.7) * Math.min(1, t * 60));

export function rumble(studio: Studio) {
  let brown = 0;
  return record(studio, 7, 1, () => {
    brown = brown * 0.985 + (studio.luck() * 2 - 1) * 0.12;
    return brown;
  });
}

export const hiss = (studio: Studio) => record(studio, 5, 1, () => (studio.luck() * 2 - 1) * 0.4);

/** Water at a shore: noise that comes and goes, never twice at the same time. */
export function lapping(studio: Studio) {
  let soft = 0;
  return record(studio, 12, 2, (t) => {
    soft += ((studio.luck() * 2 - 1) * 0.6 - soft) * 0.11;
    const swell =
      Math.max(0, Math.sin((t * Math.PI) / 2)) ** 3 + 0.7 * Math.max(0, Math.sin((t * Math.PI) / 3 + 2)) ** 4;
    return soft * (0.1 + swell * 0.6);
  });
}

/** Five crickets. They sing the same six seconds again and again. */
export async function crickets({ rate, luck, pace }: Studio) {
  const insects = Array.from({ length: 5 }, () => ({
    pitch: 3900 + luck() * 1100,
    every: 6 / Math.round(5 + luck() * 6),
    late: luck(),
    loud: 0.25 + luck() * 0.75,
    side: luck(),
  }));
  const recording = silence(rate, 6, 2);
  for (const { pitch, every, late, loud, side } of insects)
    for (const [channel, data] of recording.entries()) {
      const share = loud * (channel ? side : 1 - side);
      for (let i = 0; i < data.length; i++) {
        if (i % PIECE === 0) await pace();
        const t = i / rate;
        const beat = ((t / every + late) % 1) * every;
        if (beat > 0.2) continue;
        const chirp = Math.sin((beat / 0.2) * Math.PI) * Math.max(0, Math.sin(beat * Math.PI * 2 * 34)) ** 2;
        data[i] = (data[i] ?? 0) + Math.sin(t * Math.PI * 2 * pitch) * chirp * share * 0.2;
      }
    }
  return recording;
}

/** Many hands at work behind a wall: soft knocks, and none of them is sharp. */
export async function workshop({ rate, luck, pace }: Studio) {
  const recording = silence(rate, 8, 2);
  const [left, right] = recording as [Float32Array, Float32Array];
  const pitches = [164.81, 220, 246.94, 329.63, 369.99, 493.88];
  for (let i = 0; i < 260; i++) {
    await pace();
    const start = Math.floor(luck() * left.length);
    const pitch = pitches[Math.floor(luck() * pitches.length)] ?? 220;
    const [side, loud] = [luck(), luck() ** 2 * 0.07 + 0.008];
    const length = Math.floor(rate * (0.12 + luck() * 0.2));
    for (let j = 0; j < length; j++) {
      const swell = Math.min(1, j / (rate * 0.012)) * Math.exp((-j / length) * 5);
      const sample = Math.sin((j / rate) * Math.PI * 2 * pitch) * swell * loud;
      const at = (start + j) % left.length;
      left[at] = (left[at] ?? 0) + sample * (1 - side);
      right[at] = (right[at] ?? 0) + sample * side;
    }
  }
  return recording;
}

/** Four birds that answer each other, for the day. */
export async function birds({ rate, luck, pace }: Studio) {
  const long = 17;
  const recording = silence(rate, long, 2);
  for (let bird = 0; bird < 4; bird++) {
    const [base, side, loud] = [2300 + luck() * 1500, luck(), 0.05 + luck() * 0.09];
    const shape = Array.from({ length: 2 + Math.floor(luck() * 4) }, () => [
      luck() * 900 - 300,
      luck() * 1000 - 500,
      0.05 + luck() * 0.09,
    ]);
    for (let call = 0; call < 3; call++) {
      let start = (call + luck() * 0.8) * (long / 3.4) + bird * 0.7;
      for (const [up = 0, bend = 0, lasts = 0.08] of shape) {
        await pace();
        let turn = 0;
        for (let i = 0; i < lasts * rate; i++) {
          const t = i / (lasts * rate);
          turn += (base + up + bend * t + 90 * Math.sin(t * 40)) / rate;
          const sample = Math.sin(turn * Math.PI * 2) * Math.sin(t * Math.PI) ** 2 * loud;
          const at = Math.floor(start * rate) + i;
          for (const [channel, data] of recording.entries())
            if (at < data.length) data[at] = (data[at] ?? 0) + sample * (channel ? side : 1 - side);
        }
        start += lasts + 0.03 + luck() * 0.05;
      }
    }
  }
  return recording;
}
