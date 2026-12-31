import { createLuck } from "./luck";
import { Composer, type Mood } from "./music";
import type { Happening } from "./walker";

/** How loud each part is at this moment, from 0 to 1. */
export interface Mix {
  wind: number;
  crickets: number;
  /** The slow chords under everything. */
  chords: number;
  water: number;
  hall: number;
  /** Air that rushes past the ears. */
  rush: number;
  /** From 0 for the night to 1 for the morning. */
  dawn: number;
}

/** What can be heard from where it is. */
export type Source = "shop" | "planet" | "gate" | "meadow";

interface Point {
  x: number;
  y: number;
  z: number;
}

const NIGHT = [73.42, 110, 146.83, 220];
const MORNING = [73.42, 110, 184.99, 277.18, 369.99];
const HALL = [41.2, 61.74, 82.41, 123.47, 185];
const LOUD = 0.8;

/** What somebody walks on. */
export type Surface = "grass" | "stone" | "plank" | "snow" | "water";

interface Playing {
  loud?: number;
  /** How fast, which is also how high. */
  rate?: number;
  after?: number;
  /** How much of the room can be heard. */
  wet?: number;
  /** Nothing above this pitch comes through. */
  soft?: number;
  to?: AudioNode;
}

/**
 * Every sound of the valley. What somebody touches is recorded, and what is far away is worked out: wind, water, birds
 * and crickets follow the hour and the place. The music is written while it plays.
 */
export class Sound {
  private readonly context: BaseAudioContext;
  private readonly out: GainNode;
  private readonly room: ConvolverNode;
  private readonly luck = createLuck(4242);
  private readonly beds: Record<
    "wind" | "crickets" | "birds" | "night" | "morning" | "water" | "hall" | "rush",
    GainNode
  >;
  private readonly breeze: BiquadFilterNode;
  private readonly noise: AudioBuffer;
  private readonly hiss: AudioBuffer;
  private readonly voices: OscillatorNode[] = [];
  private readonly sources = new Map<Source, { loud: GainNode; panner: PannerNode; voices: OscillatorNode[] }>();
  private samples = new Map<string, AudioBuffer>();
  private readonly spoken = new Map<string, number>();
  private readonly composer = new Composer(this.luck);
  private readonly piano: GainNode;
  private rest = 2.5;
  private quiet = false;

  constructor(context: BaseAudioContext) {
    this.context = context;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    limiter.connect(context.destination);
    this.out = this.loud(LOUD, limiter);

    this.room = context.createConvolver();
    this.room.buffer = this.fill(3.6, 2, (t) => (this.luck() * 2 - 1) * Math.exp(-t * 1.7) * Math.min(1, t * 60));
    this.room.connect(this.loud(0.5, this.out));

    let brown = 0;
    this.noise = this.fill(7, 1, () => {
      brown = brown * 0.985 + (this.luck() * 2 - 1) * 0.12;
      return brown;
    });
    this.hiss = this.fill(5, 1, () => (this.luck() * 2 - 1) * 0.4);

    this.piano = this.loud(0, this.out);
    this.piano.connect(this.loud(0.9, this.room));
    // They take a moment. Until then there is only the wind.
    void import("./samples")
      .then(({ readSamples }) => readSamples(context))
      .then((samples) => {
        this.samples = samples;
      })
      .catch((error: unknown) => console.warn("The valley has no recordings.", error));

    const bed = () => this.loud(0, this.out);
    this.beds = {
      wind: bed(),
      crickets: bed(),
      birds: bed(),
      night: bed(),
      morning: bed(),
      water: bed(),
      hall: bed(),
      rush: bed(),
    };
    for (const wet of ["night", "morning", "hall", "birds"] as const) this.beds[wet].connect(this.room);

    this.breeze = this.filter("bandpass", 420, 0.7, this.loud(1.5, this.beds.wind));
    this.loop(this.noise, 1, this.breeze);
    this.loop(this.noise, 0.61, this.filter("bandpass", 150, 0.6, this.loud(0.35, this.beds.wind)));
    this.loop(this.crickets(), 1, this.beds.crickets);
    this.loop(this.birds(), 1, this.beds.birds);
    this.loop(this.lapping(), 1, this.beds.water);
    this.loop(this.hiss, 0.8, this.filter("bandpass", 620, 0.5, this.loud(0.5, this.beds.rush)));
    this.loop(this.workshop(), 1, this.beds.hall);
    this.hold(NIGHT, 0.085, "triangle", 420, this.beds.night);
    this.hold(MORNING, 0.075, "triangle", 700, this.beds.morning);
    this.voices.push(...this.hold(HALL, 0.1, "sawtooth", 300, this.beds.hall));
  }

  /** Something that hums at its place in the valley. */
  place(source: Source, { x, y, z }: Point) {
    const { context } = this;
    const panner = context.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 9;
    panner.rolloffFactor = 1.35;
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
    panner.connect(this.out);
    panner.connect(this.loud(0.3, this.room));
    const loud = this.loud(0.5, panner);
    const voices =
      source === "shop"
        ? this.hold([110, 146.83, 220], 0.12, "triangle", 420, loud)
        : source === "planet"
          ? this.hold([329.63, 493.88, 659.25, 987.77], 0.075, "sine", 2400, loud)
          : source === "gate"
            ? this.hold([46.25, 69.3, 92.5], 0.16, "triangle", 260, loud)
            : this.hold([880, 1108.73, 1318.51], 0.03, "sine", 3000, loud);
    this.sources.set(source, { loud, panner, voices });
  }

  /** `tune` in hundredths of a half tone, for something that is not well. */
  adjust(source: Source, loud: number, tune = 0) {
    const found = this.sources.get(source);
    if (!found) return;
    const now = this.context.currentTime;
    found.loud.gain.setTargetAtTime(loud, now, 0.3);
    for (const voice of found.voices) voice.detune.setTargetAtTime(tune, now, 0.6);
  }

  listen({ x, y, z }: Point, ahead: Point) {
    const { listener } = this.context;
    // An older browser still sets all of it at once.
    if (!listener.positionX) return listener.setPosition(x, y, z);
    listener.positionX.value = x;
    listener.positionY.value = y;
    listener.positionZ.value = z;
    listener.forwardX.value = ahead.x;
    listener.forwardY.value = ahead.y;
    listener.forwardZ.value = ahead.z;
  }

  private loud(value: number, to: AudioNode) {
    const gain = this.context.createGain();
    gain.gain.value = value;
    gain.connect(to);
    return gain;
  }

  private filter(type: BiquadFilterType, frequency: number, sharp: number, to: AudioNode) {
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = sharp;
    filter.connect(to);
    return filter;
  }

  private tone(type: OscillatorType, frequency: number, to: AudioNode, detune = 0) {
    const tone = this.context.createOscillator();
    tone.type = type;
    tone.frequency.value = frequency;
    tone.detune.value = detune;
    tone.connect(to);
    tone.start();
    return tone;
  }

  private fill(seconds: number, channels: number, sample: (time: number) => number) {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(channels, Math.round(seconds * sampleRate), sampleRate);
    for (let channel = 0; channel < channels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = sample(i / sampleRate);
    }
    return buffer;
  }

  private loop(buffer: AudioBuffer, rate: number, to: AudioNode) {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(to);
    source.start();
  }

  /** A chord that does not end. Every note is two that are not quite the same. */
  private hold(notes: readonly number[], loud: number, type: OscillatorType, bright: number, to: AudioNode) {
    const soft = this.filter("lowpass", bright, 0.5, to);
    return notes.flatMap((note, index) =>
      [1, 1.0032].map((off) => this.tone(type, note * off, this.loud(loud / (1 + index * 0.45), soft))),
    );
  }

  /** Water at a shore: noise that comes and goes, never twice at the same time. */
  private lapping() {
    let soft = 0;
    return this.fill(12, 2, (t) => {
      soft += ((this.luck() * 2 - 1) * 0.6 - soft) * 0.11;
      const swell =
        Math.max(0, Math.sin((t * Math.PI) / 2)) ** 3 + 0.7 * Math.max(0, Math.sin((t * Math.PI) / 3 + 2)) ** 4;
      return soft * (0.1 + swell * 0.6);
    });
  }

  /** Five crickets. They sing the same six seconds again and again. */
  private crickets() {
    const insects = Array.from({ length: 5 }, () => ({
      pitch: 3900 + this.luck() * 1100,
      every: 6 / Math.round(5 + this.luck() * 6),
      late: this.luck(),
      loud: 0.25 + this.luck() * 0.75,
      side: this.luck(),
    }));
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(2, 6 * sampleRate, sampleRate);
    for (const { pitch, every, late, loud, side } of insects)
      for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        const share = loud * (channel ? side : 1 - side);
        for (let i = 0; i < data.length; i++) {
          const t = i / sampleRate;
          const beat = ((t / every + late) % 1) * every;
          if (beat > 0.2) continue;
          const chirp = Math.sin((beat / 0.2) * Math.PI) * Math.max(0, Math.sin(beat * Math.PI * 2 * 34)) ** 2;
          data[i] = (data[i] ?? 0) + Math.sin(t * Math.PI * 2 * pitch) * chirp * share * 0.2;
        }
      }
    return buffer;
  }

  /** Many hands at work behind a wall: soft knocks, and none of them is sharp. */
  private workshop() {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(2, 8 * sampleRate, sampleRate);
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    const pitches = [164.81, 220, 246.94, 329.63, 369.99, 493.88];
    for (let i = 0; i < 260; i++) {
      const start = Math.floor(this.luck() * left.length);
      const pitch = pitches[Math.floor(this.luck() * pitches.length)] ?? 220;
      const [side, loud] = [this.luck(), this.luck() ** 2 * 0.07 + 0.008];
      const length = Math.floor(sampleRate * (0.12 + this.luck() * 0.2));
      for (let j = 0; j < length; j++) {
        const swell = Math.min(1, j / (sampleRate * 0.012)) * Math.exp((-j / length) * 5);
        const sample = Math.sin((j / sampleRate) * Math.PI * 2 * pitch) * swell * loud;
        const at = (start + j) % left.length;
        left[at] = (left[at] ?? 0) + sample * (1 - side);
        right[at] = (right[at] ?? 0) + sample * side;
      }
    }
    return buffer;
  }

  /** Four birds that answer each other, for the day. */
  private birds() {
    const { sampleRate } = this.context;
    const long = 17;
    const buffer = this.context.createBuffer(2, long * sampleRate, sampleRate);
    for (let bird = 0; bird < 4; bird++) {
      const [base, side, loud] = [2300 + this.luck() * 1500, this.luck(), 0.05 + this.luck() * 0.09];
      const shape = Array.from({ length: 2 + Math.floor(this.luck() * 4) }, () => [
        this.luck() * 900 - 300,
        this.luck() * 1000 - 500,
        0.05 + this.luck() * 0.09,
      ]);
      for (let call = 0; call < 3; call++) {
        let start = (call + this.luck() * 0.8) * (long / 3.4) + bird * 0.7;
        for (const [up = 0, bend = 0, lasts = 0.08] of shape) {
          let turn = 0;
          for (let i = 0; i < lasts * sampleRate; i++) {
            const t = i / (lasts * sampleRate);
            turn += (base + up + bend * t + 90 * Math.sin(t * 40)) / sampleRate;
            const sample = Math.sin(turn * Math.PI * 2) * Math.sin(t * Math.PI) ** 2 * loud;
            const at = Math.floor(start * sampleRate) + i;
            for (let channel = 0; channel < 2; channel++) {
              const data = buffer.getChannelData(channel);
              if (at < data.length) data[at] = (data[at] ?? 0) + sample * (channel ? side : 1 - side);
            }
          }
          start += lasts + 0.03 + this.luck() * 0.05;
        }
      }
    }
    return buffer;
  }

  /** Follows the valley. Called in every frame. */
  update(delta: number, mix: Mix) {
    const now = this.context.currentTime;
    const { beds } = this;
    const gust = 0.55 + 0.3 * Math.sin(now * 0.37) + 0.15 * Math.sin(now * 0.91 + 1);
    beds.wind.gain.setTargetAtTime(mix.wind * gust * 0.5, now, 0.12);
    beds.rush.gain.setTargetAtTime(mix.rush * 0.3, now, 0.1);
    beds.crickets.gain.setTargetAtTime(mix.crickets * (1 - mix.dawn) * 0.17, now, 0.2);
    beds.birds.gain.setTargetAtTime(mix.crickets * mix.dawn * 0.5, now, 0.6);
    beds.water.gain.setTargetAtTime(mix.water * 0.7, now, 0.3);
    beds.night.gain.setTargetAtTime(mix.chords * (1 - mix.dawn) * 0.17, now, 0.8);
    beds.morning.gain.setTargetAtTime(mix.chords * mix.dawn * 0.17, now, 1.2);
    beds.hall.gain.setTargetAtTime(mix.hall * 0.5, now, mix.hall ? 0.5 : 0.1);
    this.breeze.frequency.setTargetAtTime(280 + gust * 420, now, 0.4);

    this.piano.gain.setTargetAtTime(Math.max(mix.chords, mix.hall * 0.7), now, 0.8);
    this.rest -= delta;
    if (this.rest <= 0 && this.samples.size && Math.max(mix.chords, mix.hall) > 0.2) this.compose();
  }

  /** The next few notes. Under them, somebody draws a bow over a piece of metal. */
  private compose() {
    const { composer, luck } = this;
    const [root = 440] = composer.chord.high;
    const { low, high, rest } = composer.next();
    for (const { after, pitch, loud } of [...low, ...high])
      this.pitched("piano", pitch, { after: after + luck() * 0.03, loud: loud * 0.62, to: this.piano });
    if (luck() < 0.55) this.pitched("bow", root, { loud: 0.075, after: 0.4, soft: 1800, to: this.piano });
    this.rest = rest;
  }

  set mood(mood: Mood) {
    this.composer.mood = mood;
  }

  private play(name: string, { loud = 0.5, rate = 1, after = 0, wet = 0.15, soft, to = this.out }: Playing = {}) {
    const buffer = this.samples.get(name);
    if (!buffer) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.loud(loud, to);
    if (wet && to === this.out) gain.connect(this.loud(wet, this.room));
    source.connect(soft ? this.filter("lowpass", soft, 0.4, gain) : gain);
    source.start(this.context.currentTime + after);
    source.onended = () => gain.disconnect();
  }

  /** One of several recordings of the same thing, and never the same one twice. */
  private any(kind: string, count: number, playing: Playing = {}) {
    const last = this.spoken.get(kind) ?? 0;
    const next = (last + 1 + Math.floor(this.luck() * (count - 1))) % count;
    this.spoken.set(kind, next);
    this.play(`${kind}-${next}`, { ...playing, rate: (playing.rate ?? 1) * (0.94 + this.luck() * 0.12) });
  }

  /** An instrument on any note, from the recording that is nearest to it. */
  private pitched(instrument: "piano" | "vibe" | "bow" | "wood", note: number, playing: Playing = {}) {
    let best = 0;
    for (const name of this.samples.keys()) {
      if (!name.startsWith(`${instrument}-`)) continue;
      const pitch = Number(name.slice(instrument.length + 1));
      // The knocks on wood have small numbers, and are no notes.
      if (pitch < 20) continue;
      if (!best || Math.abs(Math.log(pitch / note)) < Math.abs(Math.log(best / note))) best = pitch;
    }
    if (best) this.play(`${instrument}-${best}`, { ...playing, rate: note / best });
  }

  /** A soft mallet on metal. */
  private ring(note: number, loud: number, _seconds = 1, after = 0) {
    this.pitched("vibe", Math.min(note, 1400), { loud: loud * 2.6, after, wet: 0.5, soft: 2600 });
  }

  /** A piece of noise, for everything that is touched. */
  private touch(
    type: BiquadFilterType,
    [from, to]: readonly [number, number],
    loud: number,
    seconds: number,
    { after = 0, sharp = 1, attack = 0.004, wet = 0.4 } = {},
  ) {
    const start = this.context.currentTime + after;
    const source = this.context.createBufferSource();
    source.buffer = this.hiss;
    const gain = this.loud(0, this.out);
    gain.connect(this.loud(wet, this.room));
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + seconds);
    const filter = this.filter(type, from, sharp, gain);
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + attack + seconds);
    source.connect(filter);
    source.start(start, this.luck() * 4);
    source.stop(start + attack + seconds + 0.1);
  }

  private thump(from: number, to: number, loud: number, seconds: number) {
    const start = this.context.currentTime;
    const gain = this.loud(0, this.out);
    gain.gain.setValueAtTime(loud, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    const tone = this.tone("sine", from, gain);
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + seconds * 0.5);
    tone.stop(start + seconds);
  }

  happen(what: Happening, force: number, ground: Surface) {
    const strength = Math.min(1.2, force);
    const vary = 0.85 + this.luck() * 0.3;
    switch (what) {
      case "step":
        if (ground === "water") break;
        this.any(ground, 5, {
          loud: ({ grass: 0.2, stone: 0.17, plank: 0.2, snow: 0.26 } as const)[ground] * (0.75 + strength * 0.5) * vary,
          wet: ground === "stone" ? 0.12 : 0.05,
          soft: ground === "stone" ? 3400 : 5200,
        });
        break;
      case "jump":
        this.touch("bandpass", [420, 900], 0.1, 0.2, { attack: 0.05, wet: 0.06 });
        break;
      case "leap":
        this.touch("bandpass", [500, 1500], 0.15, 0.34, { attack: 0.06, wet: 0.15 });
        this.ring(739.99, 0.03);
        break;
      case "land":
        // Cloth and boots, and the ground they come down on. There is no voice in it.
        this.any("soft", 3, { loud: 0.1 + strength * 0.24, rate: 0.9, soft: 1500, wet: 0.05 });
        if (ground !== "water")
          this.any(ground, 5, { loud: 0.16 + strength * 0.22, rate: 0.88, soft: 4200, wet: 0.08 });
        break;
      case "glide":
        this.touch("bandpass", [240, 700], 0.3, 0.5, { attack: 0.16, wet: 0.2 });
        break;
      case "splash":
        this.touch("bandpass", [1200, 340], 0.26 + strength * 0.3, 0.8, { attack: 0.02, wet: 0.3 });
        this.touch("lowpass", [300, 90], 0.4, 0.35, { wet: 0.1 });
        break;
      case "stroke":
        this.touch("bandpass", [900, 420], 0.16, 0.5, { attack: 0.14, wet: 0.15 });
    }
  }

  /** Somebody has something to say. */
  chirp() {
    const note = [523.25, 587.33, 659.25][Math.floor(this.luck() * 3)] ?? 587.33;
    this.pitched("wood", note, { loud: 0.07, soft: 1900, wet: 0.2 });
  }

  /** A switch goes over. */
  tick(on: boolean) {
    this.any("wood", 2, { loud: 0.12, rate: on ? 1.3 : 1.05, soft: 3000, wet: 0.1 });
    this.pitched("wood", on ? 880 : 587.33, { loud: 0.12, soft: 2600, wet: 0.2 });
  }

  /** Something small that can be pressed. */
  tap() {
    this.pitched("wood", 659.25, { loud: 0.1, soft: 2200, wet: 0.12 });
  }

  ask() {
    this.pitched("wood", 587.33, { loud: 0.14, soft: 2400, wet: 0.25 });
    this.pitched("wood", 880, { loud: 0.12, soft: 2400, wet: 0.3, after: 0.13 });
  }

  fail() {
    for (const [index, note] of [220, 207.65].entries())
      this.pitched("piano", note, { loud: 0.34, after: index * 0.16, soft: 1200, wet: 0.4 });
    this.any("soft", 3, { loud: 0.2, rate: 0.7, soft: 900 });
  }

  /** Something very heavy falls over. */
  topple() {
    this.any("rock", 2, { loud: 0.75, rate: 0.55, soft: 2400, wet: 0.4 });
    this.any("heavy", 2, { loud: 0.7, rate: 0.6, soft: 1200, wet: 0.35, after: 0.03 });
    this.touch("lowpass", [360, 60], 0.6, 1.5, { wet: 0.4 });
  }

  /** A large animal says something. */
  sing() {
    for (const [index, note] of [146.83, 220, 293.66, 440].entries())
      this.pitched("bow", note, { loud: 0.2, after: index * 0.3, soft: 1500, wet: 0.7 });
  }

  /** Any note, for whatever plays one. */
  note(note: number, loud = 0.07, _seconds = 0.8) {
    this.pitched("vibe", note, { loud: loud * 3, soft: 3200, wet: 0.35 });
  }

  /** Something new comes over the whole valley. */
  bloom() {
    const { high } = this.composer.chord;
    this.touch("bandpass", [180, 1400], 0.34, 3.4, { attack: 1.1, wet: 0.7, sharp: 0.7 });
    for (const [index, note] of [...high, (high[0] ?? 440) * 2].entries())
      this.pitched("vibe", note, { loud: 0.2 - index * 0.015, after: 0.1 + index * 0.17, soft: 3200, wet: 0.7 });
    this.pitched("bow", high[0] ?? 440, { loud: 0.16, soft: 1700, wet: 0.7 });
    // The melody waits until it is over.
    this.rest = Math.max(this.rest, 5);
  }

  /** It becomes day, or night. */
  sun(day: boolean) {
    const notes = day ? [293.66, 369.99, 440, 587.33, 739.99] : [587.33, 440, 369.99, 293.66, 220];
    for (const [index, note] of notes.entries())
      this.pitched("piano", note, { loud: 0.26, after: index * 0.16, wet: 0.6, soft: 3600 });
    this.touch("bandpass", day ? [240, 1500] : [1100, 200], 0.2, 1.9, { attack: 0.7, wet: 0.5 });
    this.rest = Math.max(this.rest, 4.5);
  }

  /** A ball on a hard floor. */
  bounce(strength: number) {
    this.any("ball", 3, { loud: 0.4 * strength, rate: 1.1, soft: 2200, wet: 0.15 });
  }

  /** A ball through a net. */
  swish() {
    this.touch("bandpass", [2200, 4200], 0.2, 0.32, { attack: 0.05, wet: 0.2 });
    this.ring(587.33, 0.06, 1, 0.1);
    this.ring(880, 0.05, 1, 0.22);
  }

  /** Dry wood, in two. */
  crack() {
    this.any("crack", 2, { loud: 0.5, rate: 1.1, soft: 5200, wet: 0.25 });
  }

  /** Two hard things touch. The larger they are, the lower it sounds. */
  clack(size: number) {
    if (size > 1.4) this.any("rock", 2, { loud: Math.min(0.7, 0.16 + size * 0.08), rate: 1.5 / size, soft: 2800 });
    else this.any("wood", 2, { loud: 0.12 + size * 0.16, rate: 1.5 - size * 0.5, soft: 3600, wet: 0.15 });
  }

  /** A shot at a goal. */
  shoot(strength = 1) {
    this.any("ball", 3, { loud: 0.5 * strength, rate: 0.85, soft: 2600, wet: 0.12 });
    this.touch("bandpass", [600, 1800], 0.14 * strength, 0.4, { attack: 0.05, wet: 0.2 });
  }

  /** Many people who like what they see. */
  crowd(strength = 1) {
    this.touch("bandpass", [700, 1050], 0.2 * strength, 2.2, { attack: 0.4, sharp: 0.6, wet: 0.8 });
    for (const [index, note] of [440, 587.33, 739.99, 1174.66].entries())
      this.pitched("vibe", note, { loud: 0.2 * strength, after: index * 0.085, soft: 3800, wet: 0.45 });
  }

  /** A picture is taken. */
  shutter() {
    this.any("wood", 2, { loud: 0.2, rate: 1.9, wet: 0.05 });
    this.any("glass", 2, { loud: 0.08, rate: 1.5, after: 0.07, wet: 0.2, soft: 5200 });
  }

  /** Somebody works with metal. */
  weld() {
    this.any("metal", 2, { loud: 0.04 + this.luck() * 0.03, rate: 1.3 + this.luck() * 0.4, soft: 3600, wet: 0.2 });
  }

  mend() {
    for (const [index, note] of [329.63, 493.88, 659.25, 987.77].entries()) this.ring(note, 0.06, 2, index * 0.1);
  }

  sweep() {
    this.touch("bandpass", [300, 2600], 0.16, 2.6, { attack: 0.7, sharp: 1, wet: 0.7 });
  }

  /** One of the checks has passed. */
  pass() {
    for (const [index, note] of [293.66, 440, 587.33, 739.99, 880].entries())
      this.ring(note, 0.075, 3.4, 0.2 + index * 0.13);
    this.pitched("bow", 587.33, { loud: 0.12, soft: 1800, wet: 0.6, after: 0.2 });
    this.rest = Math.max(this.rest, 5);
  }

  fly() {
    this.touch("bandpass", [220, 760], 0.34, 1.7, { attack: 0.6, sharp: 0.7, wet: 0.4 });
  }

  /** Something in the world goes wrong for a moment. */
  slip(strength = 1) {
    this.any("glass", 2, { loud: 0.09 * strength, rate: 0.6, soft: 2400, wet: 0.5 });
    this.touch("bandpass", [1800, 500], 0.1 * strength, 0.3, { attack: 0.02, wet: 0.4 });
  }

  /** All of them stop at once. */
  stop() {
    const now = this.context.currentTime;
    for (const voice of this.voices) {
      voice.detune.setValueAtTime(0, now);
      voice.detune.linearRampToValueAtTime(-2600, now + 1.1);
    }
  }

  /** And turn around at once. */
  turn() {
    this.thump(78, 27, 0.8, 3.2);
    this.touch("bandpass", [300, 1700], 0.45, 0.5, { attack: 0.16, wet: 1 });
    this.touch("lowpass", [900, 60], 0.55, 1.8, { after: 0.2, wet: 1 });
    for (const voice of this.voices) voice.detune.setValueAtTime(-1200, this.context.currentTime + 2);
  }

  /** The sun comes up. */
  rise() {
    for (const [index, note] of [130.81, 196, 329.63, 493.88, 659.25, 987.77, 1318.51].entries())
      this.pitched("piano", note, { loud: 0.4, after: index * 0.34, wet: 0.7 });
  }

  get muted() {
    return this.quiet;
  }

  set muted(quiet: boolean) {
    this.quiet = quiet;
    this.out.gain.setTargetAtTime(quiet ? 0 : LOUD, this.context.currentTime, 0.06);
  }

  /** The browser only lets a page sound after somebody has pressed something. */
  resume() {
    if (this.context instanceof AudioContext) void this.context.resume();
  }

  pause() {
    if (this.context instanceof AudioContext) void this.context.suspend();
  }

  dispose() {
    if (this.context instanceof AudioContext) void this.context.close();
  }
}
