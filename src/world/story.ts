import { type CheckId, checks } from "@/content/checks";
import { type FindId, finds } from "@/content/finds";

const KEY = "valley";

interface Saved {
  passed: CheckId[];
  found: FindId[];
  /** The day somebody approved the morning. */
  approved?: string;
}

function load(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
    const passed = checks.map(({ id }) => id).filter((id) => saved.passed?.includes(id));
    const found = finds.map(({ id }) => id).filter((id) => saved.found?.includes(id));
    return { passed, found, ...(saved.approved && { approved: String(saved.approved) }) };
  } catch {
    // Without storage it is always the first night.
    return { passed: [], found: [] };
  }
}

/** Long enough to read a sentence, in seconds. */
export const reading = (line: string) => Math.max(2.6, 1.3 + line.split(" ").length * 0.33);

/** What has happened so far, and what is being said. Remembers it for the next visit, in this browser only. */
export class Story {
  readonly passed: Set<CheckId>;
  readonly found: Set<FindId>;
  approved: string | undefined;
  /** Whether somebody was here before. */
  readonly again: boolean;
  /** What is being said now. */
  line: string | undefined;
  /** Called when a line begins. */
  onLine: ((line: string) => void) | undefined;
  private readonly notes = new Map<string, string>();
  private queue: string[] = [];
  private left = 0;

  constructor() {
    const { passed, found, approved } = load();
    this.passed = new Set(passed);
    this.found = new Set(found);
    this.approved = approved;
    this.again = passed.length + found.length > 0;
  }

  /** Whatever was going to be said is not important any more. */
  say(...lines: string[]) {
    this.queue = lines;
    this.left = 0;
  }

  get quiet() {
    return this.line === undefined && this.queue.length === 0;
  }

  update(delta: number) {
    this.left -= delta;
    if (this.left > 0) return;
    this.line = this.queue.shift();
    if (this.line === undefined) return;
    this.left = reading(this.line);
    this.onLine?.(this.line);
  }

  /** Whether this is the first time that it passes. */
  pass(check: CheckId) {
    if (this.passed.has(check)) return false;
    this.passed.add(check);
    this.save();
    return true;
  }

  /** Whether this is the first time that it is found. */
  find(find: FindId) {
    if (this.found.has(find)) return false;
    this.found.add(find);
    this.save();
    return true;
  }

  get ready() {
    return this.passed.size === checks.length;
  }

  approve(day: string) {
    this.approved = day;
    this.save();
  }

  /** For the end: what somebody did, in the order in which they did it. */
  note(key: string, sentence: string) {
    if (!this.notes.has(key)) this.notes.set(key, sentence);
  }

  get facts() {
    return [...this.notes.values()];
  }

  /** Everything as it was on the first night. */
  forget() {
    this.passed.clear();
    this.found.clear();
    this.approved = undefined;
    this.notes.clear();
    this.save();
  }

  private save() {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ passed: [...this.passed], found: [...this.found], approved: this.approved }),
      );
    } catch {
      // They will be new here again next time.
    }
  }
}
