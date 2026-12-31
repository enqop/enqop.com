import { sha256 } from "./sha256";

export interface Block {
  text: string;
  /** The hash of the block before, as it was written down. */
  before: string;
  /** What the sum over this block gives now. */
  hash: string;
  /** Whether this block still follows from the one before it. */
  holds: boolean;
}

const START = "0".repeat(64);
const sum = (index: number, text: string, before: string) => sha256(`${index}\n${text}\n${before}`);

/** A chain of notes. Changing one of them breaks every link after it, and there is no way to hide that. */
export class Chain {
  private readonly texts: string[];
  /** Written down once, when nobody had changed anything. */
  private readonly links: readonly string[];

  constructor(texts: readonly string[]) {
    this.texts = [...texts];
    let before = START;
    this.links = texts.map((text, index) => {
      const link = before;
      before = sum(index, text, before);
      return link;
    });
  }

  write(index: number, text: string) {
    if (index in this.texts) this.texts[index] = text;
  }

  get blocks(): readonly Block[] {
    return this.texts.map((text, index) => {
      const before = this.links[index] ?? START;
      const last = this.texts[index - 1];
      const holds = last === undefined || sum(index - 1, last, this.links[index - 1] ?? START) === before;
      return { text, before, hash: sum(index, text, before), holds };
    });
  }

  /** The first block whose sum is not what the next one remembers. */
  get broken() {
    const next = this.blocks.findIndex(({ holds }) => !holds);
    return next < 0 ? undefined : next - 1;
  }
}
