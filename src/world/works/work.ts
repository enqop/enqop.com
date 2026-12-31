import type { Object3D } from "three";

/** Something that can be ordered. It is told what the agents do with it, and how far they are. */
export interface Work {
  readonly group: Object3D;
  /** `act` is the word from the order, and `share` how much of that step is over. */
  update(delta: number, act: string, share: number): void;
  /** It has been finished before. */
  finish(): void;
}

export const ease = (t: number) => {
  const s = Math.max(0, Math.min(1, t));
  return s * s * (3 - 2 * s);
};
