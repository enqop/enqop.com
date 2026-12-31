import { BoxGeometry, EdgesGeometry, Group, LineBasicMaterial, LineSegments } from "three";
import { changes } from "@/content/lines";
import type { Forest, Tree } from "./plants";
import type { Walker } from "./walker";

export interface Change {
  number: number;
  what: string;
  state: string;
  /** Whether it stayed. */
  live: boolean;
}

/** How long a pine is between two versions, in seconds. */
const LONG = 1.5;

/** Changes to the valley go live while somebody walks through it. They can watch it happen. */
export class Glitches {
  readonly group = new Group();
  onChange: ((change: Change) => void) | undefined;
  /** Something visible begins. */
  onSlip: (() => void) | undefined;
  /** From 0 to 1: how much of the morning is there. It never stays. */
  morning = 0;
  private readonly forest: Forest;
  private readonly frame = new LineSegments(
    new EdgesGeometry(new BoxGeometry(1, 1, 1)),
    new LineBasicMaterial({ color: 0x7fd0ff }),
  );
  private number = 48_211;
  private next = 16;
  private turn = 0;
  private pine: { index: number; from: Tree; to: Tree; time: number } | undefined;
  private rise: number | undefined;

  constructor(forest: Forest) {
    this.forest = forest;
    this.frame.visible = false;
    this.group.add(this.frame);
  }

  /** The morning is being torn away again. */
  get torn() {
    return this.rise !== undefined && this.rise > 2.6;
  }

  update(delta: number, walker: Walker, yaw: number, quiet: boolean) {
    this.next -= delta;
    if (this.next <= 0 && quiet) {
      // The second one is the morning, and then every fifth.
      if (this.turn % 5 === 1) this.tryMorning();
      else this.tryPine(walker, yaw);
      this.turn++;
      this.next = 15 + Math.random() * 14;
    }
    this.drawPine(delta);
    if (this.rise === undefined) return;
    this.rise += delta;
    const t = this.rise;
    this.morning = t < 2.6 ? 0.42 * (t / 2.6) ** 2 : 0;
    // It is not switched off at once. It tears.
    if (t >= 2.6 && t < 3.1) this.morning = Math.sin(t * 90) > 0 ? 0.3 : 0;
    if (t < 3.1) return;
    this.rise = undefined;
    this.morning = 0;
    this.tell("morning", false);
  }

  private tell(what: keyof typeof changes, live: boolean) {
    this.number += 1 + Math.floor(Math.random() * 9);
    this.onChange?.({ number: this.number, live, ...changes[what] });
  }

  tryMorning() {
    this.rise = 0;
    this.onSlip?.();
  }

  private tryPine({ x, z }: Walker, yaw: number) {
    const { trees } = this.forest;
    let [best, found] = [Number.POSITIVE_INFINITY, -1];
    for (const [index, tree] of trees.entries()) {
      const [dx, dz] = [tree.x - x, tree.z - z];
      const far = Math.hypot(dx, dz);
      const ahead = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / far;
      if (far < 11 || far > 48 || ahead < 0.86) continue;
      const score = far + (1 - ahead) * 90;
      if (score < best) [best, found] = [score, index];
    }
    const from = trees[found];
    if (!from) return;
    const to = { ...from, size: from.size > 1.05 ? 0.72 : 1.45, yaw: from.yaw + 2 };
    this.pine = { index: found, from, to, time: 0 };
    this.onSlip?.();
  }

  private drawPine(delta: number) {
    const { pine, forest, frame } = this;
    if (!pine) return;
    pine.time += delta;
    const share = pine.time / LONG;
    const beat = Math.floor(pine.time * 15);
    if (share >= 1) {
      forest.trees[pine.index] = pine.to;
      forest.set(pine.index, pine.to);
      frame.visible = false;
      this.pine = undefined;
      this.tell("pine", true);
      return;
    }
    const now = (beat * 7) % 10 < share * 10 ? pine.to : pine.from;
    const slip = ((beat * 0.618) % 1) - 0.5;
    forest.set(pine.index, { ...now, x: now.x + slip * 0.9, y: now.y + (beat % 3 === 0 ? 0.6 : 0) });
    const tall = Math.max(pine.from.size, pine.to.size) * 9.6;
    frame.visible = beat % 4 !== 0;
    frame.scale.set(tall * 0.46, tall, tall * 0.46);
    frame.position.set(now.x, pine.from.y + tall / 2, now.z);
  }
}
