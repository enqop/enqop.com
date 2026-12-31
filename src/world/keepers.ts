import { Vector3 } from "three";
import { keepers as lines } from "@/content/lines";
import type { Air } from "./air";
import { type Land, paths } from "./land";
import { createLuck } from "./luck";
import { People, type Person } from "./people";
import type { Thing } from "./thing";
import { turnTo, type Walker } from "./walker";

const COUNT = 26;
const SLOW = 1.15;
/** Closer than this, and they notice. */
const NOTICE = 5.5;
const FORGET = 8.5;

interface Keeper extends Person {
  line: readonly (readonly [number, number])[];
  /** Which part of the road they are on, and how far along it. */
  part: number;
  along: number;
  way: 1 | -1;
  aside: number;
  looks: boolean;
}

/** The agents who take care of the valley. They walk the roads with a piece of it, and stop when somebody is near. */
export class Keepers {
  readonly people: People;
  readonly thing: Thing;
  onSpeak: ((line: string) => void) | undefined;
  private readonly keepers: Keeper[];
  private readonly land: Land;
  private readonly at = new Vector3();
  private near: Keeper | undefined;
  private next: number;

  constructor(shared: Air, land: Land) {
    this.land = land;
    this.people = new People(shared, COUNT, true);
    const luck = createLuck(6240);
    this.next = Math.floor(Math.random() * lines.length);
    this.keepers = Array.from({ length: COUNT }, (_, index) => {
      const line = paths[index < 15 ? 0 : 1 + (index % (paths.length - 1))] ?? [];
      return {
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        awake: 0,
        here: 1,
        carries: luck() < 0.6,
        line,
        part: Math.floor(luck() * (line.length - 1)),
        along: 0,
        way: luck() < 0.5 ? 1 : -1,
        aside: (luck() - 0.5) * 1.8,
        looks: false,
      };
    });
    this.thing = {
      id: "keeper",
      at: this.at,
      reach: 2.8,
      label: () => (this.near ? "Ask what they are doing" : undefined),
      use: () => {
        this.onSpeak?.(lines[this.next] ?? "");
        this.next = (this.next + 1) % lines.length;
      },
    };
  }

  update(delta: number, walker: Walker) {
    let best = NOTICE;
    this.near = undefined;
    for (const [index, keeper] of this.keepers.entries()) {
      const far = Math.hypot(keeper.x - walker.x, keeper.z - walker.z) + Math.abs(keeper.y - walker.y);
      keeper.looks = far < (keeper.looks ? FORGET : NOTICE);
      if (far < best) {
        best = far;
        this.near = keeper;
      }
      const goal = keeper.looks ? Math.atan2(keeper.x - walker.x, keeper.z - walker.z) : this.walk(keeper, delta);
      keeper.awake += ((keeper.looks ? 1 : 0) - keeper.awake) * Math.min(1, delta * 6);
      keeper.yaw += turnTo(keeper.yaw, goal) * Math.min(1, delta * (keeper.looks ? 7 : 3));
      this.people.set(index, keeper);
    }
    if (this.near) this.at.set(this.near.x, this.near.y + 1.3, this.near.z);
  }

  /** Makes room where somebody arrives. */
  clear(x: number, z: number) {
    for (const keeper of this.keepers)
      for (let i = 0; i < 40 && Math.hypot(keeper.x - x, keeper.z - z) < 14; i++) this.walk(keeper, 1);
  }

  private walk(keeper: Keeper, delta: number) {
    const { line, way } = keeper;
    const [a, b] = [line[keeper.part], line[keeper.part + 1]];
    if (!a || !b) return keeper.yaw;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.hypot(dx, dz);
    keeper.along += (delta * SLOW * way) / long;
    if (keeper.along > 1 || keeper.along < 0) {
      const next = keeper.part + way;
      if (next < 0 || next >= line.length - 1) {
        // The road around the lake has no end. The others are walked back.
        const round = line[0]?.[0] === line.at(-1)?.[0] || line === paths[0];
        if (round) keeper.part = way > 0 ? 0 : line.length - 2;
        else keeper.way = way > 0 ? -1 : 1;
        keeper.along = way > 0 ? (round ? 0 : 1) : round ? 1 : 0;
      } else {
        keeper.part = next;
        keeper.along = way > 0 ? 0 : 1;
      }
    }
    const [from, to] = [line[keeper.part] ?? a, line[keeper.part + 1] ?? b];
    keeper.x = from[0] + (to[0] - from[0]) * keeper.along + (dz / long) * keeper.aside;
    keeper.z = from[1] + (to[1] - from[1]) * keeper.along - (dx / long) * keeper.aside;
    keeper.y = this.land.height(keeper.x, keeper.z);
    return Math.atan2(-dx * keeper.way, -dz * keeper.way);
  }
}
