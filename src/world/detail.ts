export interface Quality {
  /** Pixels for each point of the screen. */
  density: number;
  /** Lights that bleed. */
  bloom: boolean;
  /** Samples for smooth edges. */
  smooth: number;
  /** Share of the grass. */
  grass: number;
}

/** From the best picture to the quickest: pixels for each point, lights that bleed, smooth edges, share of the grass. */
const LEVELS: readonly Quality[] = [
  { density: 2, bloom: true, smooth: 4, grass: 1 },
  { density: 1.5, bloom: true, smooth: 4, grass: 0.8 },
  { density: 1.15, bloom: true, smooth: 2, grass: 0.55 },
  { density: 0.9, bloom: false, smooth: 0, grass: 0.4 },
  { density: 0.65, bloom: false, smooth: 0, grass: 0.25 },
];
/** The same for a phone. It has few points but very small ones, so it needs more pixels for each, and less grass. */
const HANDHELD: readonly Quality[] = [
  { density: 2.5, bloom: true, smooth: 4, grass: 0.7 },
  { density: 2, bloom: true, smooth: 4, grass: 0.55 },
  { density: 1.6, bloom: true, smooth: 2, grass: 0.4 },
  { density: 1.3, bloom: false, smooth: 2, grass: 0.3 },
  { density: 1, bloom: false, smooth: 0, grass: 0.2 },
];
/** Slower than this for a while, in seconds a frame, and the picture becomes simpler. */
const SLOW = 1 / 40;
/** A phone that saves its battery shows 30 pictures a second, whatever is in them. */
const SAVING = 1 / 27;
/** Frames until a simpler picture has shown what it is good for, and how much of the time it has to save. */
const TRIAL = 25;
const WORTH = 0.12;
/** Seconds of slow frames before that happens. One frame counts for this much at most: anything can stop once. */
const PATIENCE = 1.1;
const HICCUP = 0.12;
/** From this level on, the shadows are drawn only every third time. */
const LAZY = 3;
/** This many good frames in a row, and it can have more detail. */
const EASY = 80;
const QUICK = 1 / 50;
/** So many of them, and what was too much is tried again, once. */
const LONG = 600;
/** Where everybody begins, so that no graphics card gets everything at once. */
const FIRST = 2;
const FIRST_HANDHELD = 1;

/** Finds the best picture that a computer or a phone can draw without getting slow. */
export class Detail {
  private readonly levels: readonly Quality[];
  private level: number;
  private limit: number;
  /** How long the frames take, more or less. */
  private usual = 0;
  /** What was given up last, how long the frames took then, and how many there were since. */
  private trial: { level: number; usual: number; frames: number } | undefined;
  /** The best level that is still worth trying. */
  private best = 0;
  private slow = 0;
  private watched = 0;
  private again = false;
  private quick = 0;

  constructor(handheld: boolean, gentle = false) {
    this.levels = handheld ? HANDHELD : LEVELS;
    this.level = handheld ? FIRST_HANDHELD : FIRST;
    this.limit = handheld ? SAVING : SLOW;
    if (gentle) this.level = this.best = this.levels.length - 1;
  }

  get quality() {
    return this.levels[this.level] as Quality;
  }

  /** The shadows can wait. */
  get lazy() {
    return this.level >= LAZY;
  }

  /** It has found the best one. */
  get settled() {
    return this.level <= this.best;
  }

  /** Hears how long a frame took, in seconds. True when the picture has to change. */
  watch(passed: number): boolean {
    // The first ones still wait for this and that.
    if (++this.watched < 40) return false;
    const last = this.levels.length - 1;
    this.usual += (Math.min(passed, HICCUP) - this.usual) * 0.15;
    if (this.trial && ++this.trial.frames > TRIAL) {
      const { level, usual } = this.trial;
      this.trial = undefined;
      // Something else sets the pace, such as a battery that is saved. Then a good picture costs nothing.
      if (this.usual > usual * (1 - WORTH)) {
        this.limit = Math.max(this.limit, usual * 1.2);
        this.best = level;
        return this.change(level);
      }
    }
    this.slow = Math.max(0, this.slow + (passed > this.limit ? Math.min(passed, HICCUP) : -2 * passed));
    this.quick = passed < QUICK ? this.quick + 1 : 0;
    // Perhaps it was busy with something else then. It gets one more chance.
    if (this.quick === LONG && this.best > 0 && !this.again) {
      this.again = true;
      this.best = 0;
    }
    const worse = this.slow >= PATIENCE && this.level < last && !this.trial;
    const better = this.quick >= EASY && this.level > this.best;
    if (worse) {
      this.trial = { level: this.level, usual: this.usual, frames: 0 };
      // Far too slow goes down two steps, so that nobody waits for the relief.
      this.best = Math.min(last, this.level + (passed > 0.09 ? 2 : 1));
      return this.change(this.best);
    }
    return better && this.change(this.level - 1);
  }

  private change(level: number): boolean {
    this.level = level;
    this.slow = this.quick = 0;
    return true;
  }
}
