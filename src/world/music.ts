/** Notes in hertz: two low ones for the ground, and the ones above it that a melody may use. */
interface Chord {
  low: readonly number[];
  high: readonly number[];
}

const pitch = (key: number) => 440 * 2 ** ((key - 69) / 12);
const chord = (low: number[], high: number[]): Chord => ({ low: low.map(pitch), high: high.map(pitch) });

/** Four chords for each season. They go around, and nothing in them is ever in a hurry. */
export const harmony = {
  nothing: [
    chord([38, 45], [66, 69, 73, 76, 78]),
    chord([35, 42], [62, 66, 69, 73, 78]),
    chord([31, 43], [62, 66, 69, 71, 74]),
    chord([33, 45], [64, 69, 71, 74, 76]),
  ],
  petals: [
    chord([41, 48], [64, 67, 69, 72, 76]),
    chord([43, 47], [62, 67, 71, 74, 79]),
    chord([40, 47], [64, 67, 71, 74, 76]),
    chord([38, 45], [65, 69, 72, 76, 77]),
  ],
  leaves: [
    chord([33, 45], [60, 64, 67, 71, 72]),
    chord([41, 48], [60, 65, 69, 72, 76]),
    chord([36, 43], [64, 67, 72, 74, 76]),
    chord([40, 47], [62, 67, 71, 74, 76]),
  ],
  snow: [
    chord([40, 47], [71, 75, 78, 80, 83]),
    chord([37, 44], [68, 71, 75, 80, 83]),
    chord([33, 45], [68, 73, 76, 80, 83]),
    chord([35, 42], [66, 71, 75, 78, 83]),
  ],
} as const satisfies Record<string, readonly Chord[]>;
export type Mood = keyof typeof harmony;

export interface Note {
  /** Seconds from now. */
  after: number;
  pitch: number;
  loud: number;
}
export interface Phrase {
  low: Note[];
  high: Note[];
  /** Seconds until the next one. */
  rest: number;
}

/** A few notes that belong together, and then a long rest. It is written while it is played, so it never repeats. */
export class Composer {
  mood: Mood = "nothing";
  private bar = 0;
  private last = 2;
  private readonly luck: () => number;

  constructor(luck: () => number) {
    this.luck = luck;
  }

  get chord(): Chord {
    const chords = harmony[this.mood];
    return chords[this.bar % chords.length] ?? chords[0];
  }

  next(): Phrase {
    const { luck, chord } = this;
    const beat = 0.82 + luck() * 0.2;
    const low = chord.low.map((pitch, index) => ({ after: index * beat * 0.5, pitch, loud: 0.34 - index * 0.08 }));
    const high: Note[] = [];
    const count = 2 + Math.floor(luck() * 4);
    let after = beat * (luck() < 0.5 ? 1 : 1.5);
    for (let i = 0; i < count; i++) {
      // Mostly to a neighbour, so that it can be sung.
      const step = luck() < 0.8 ? (luck() < 0.5 ? -1 : 1) : 2;
      this.last = Math.min(chord.high.length - 1, Math.max(0, this.last + step));
      high.push({ after, pitch: chord.high[this.last] ?? 440, loud: 0.2 + luck() * 0.12 });
      after += beat * (luck() < 0.62 ? 1 : 2);
    }
    this.bar++;
    return { low, high, rest: after + 3.5 + luck() * 6 };
  }
}
