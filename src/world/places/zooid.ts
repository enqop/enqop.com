import { CatmullRomCurve3, Group, type Matrix3, Vector3 } from "three";
import { tour } from "@/content/lines";
import { Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import type { Host, Place, Thing } from "../thing";
import { turnTo, type Walker } from "../walker";
import { Zooid } from "../zooid";

/** Where the pier begins and where it ends. */
const SHORE = { x: 31.5, z: 59.5 };
const END = { x: 22, z: 41.5 };
const DECK = 0.85;
/** The way it takes over the valley, and what there is to say on it. It comes back to where it began. */
const way = new CatmullRomCurve3(
  (
    [
      [END.x, 19, END.z],
      [0, 30, 68],
      [-46, 34, 92],
      [-92, 33, 62],
      [-104, 32, 14],
      [-88, 38, -44],
      [-52, 50, -88],
      [4, 50, -104],
      [58, 42, -90],
      [92, 37, -48],
      [86, 32, 4],
      [42, 34, 2],
      [30, 31, -26],
      [-14, 33, -34],
      [-34, 31, 6],
      [-12, 26, 36],
    ] as const
  ).map(([x, y, z]) => new Vector3(x, y, z)),
  true,
  "centripetal",
);
const LONG = way.getLength();
const FAST = 15.5;
/** How near somebody has to be to the pier before it comes. */
const CALL = 46;

/** The pier, and zooid above it: a creature made of everybody who stars it. It takes people along. */
export class Pier implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  readonly zooid: Zooid;
  /** The eye of the camera, so that it can look back. */
  view: Matrix3 | undefined;
  private readonly host: Host;
  private readonly hand = new Vector3();
  private readonly goal = new Vector3();
  private readonly step = new Vector3();
  private readonly seen = new Vector3();
  private riding = false;
  /** Meters since the pier. */
  private gone = 0;
  private speed = 0;
  private told = 0;
  private time = 0;
  private hold = 0;
  /** Seconds since it came back to the pier. */
  private back = 0;

  constructor(host: Host, { wood, dark }: Materials) {
    this.host = host;
    const { shared } = host;
    const kit = new Kit();
    const [dx, dz] = [END.x - SHORE.x, END.z - SHORE.z];
    const long = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const planks = Math.round(long / 0.62);
    for (let i = 0; i <= planks; i++) {
      const t = i / planks;
      kit.box([3.1, 0.1, 0.54], wood, SHORE.x + dx * t, DECK - 0.1, SHORE.z + dz * t, yaw, 0.02);
      if (i % 5) continue;
      for (const side of [-1, 1]) {
        const [px, pz] = [SHORE.x + dx * t + Math.cos(yaw) * side * 1.5, SHORE.z + dz * t - Math.sin(yaw) * side * 1.5];
        kit.box([0.16, 6, 0.16], dark, px, DECK - 5.3, pz, yaw);
      }
    }
    kit.solids.push({
      x: (SHORE.x + END.x) / 2,
      z: (SHORE.z + END.z) / 2,
      wide: 1.6,
      deep: long / 2 + 0.3,
      yaw,
      bottom: DECK - 0.4,
      top: DECK,
    });
    const sign = new Sign(shared, 2.7, 1.2, ({ write }) => {
      write("zooid", 0.08, 0.06, 0.32, { bold: true });
      write("One living creature, made of everyone who stars it.", 0.08, 0.5, 0.19, { color: "#c3ccda", wide: 2.5 });
    });
    const beside = { x: SHORE.x - Math.cos(yaw) * 2.6, z: SHORE.z + Math.sin(yaw) * 2.6 };
    kit.box([2.9, 1.35, 0.1], dark, beside.x, DECK + 0.65, beside.z, yaw + Math.PI, 0.03);
    sign.at(beside.x - Math.sin(yaw) * 0.06, DECK + 1.32, beside.z - Math.cos(yaw) * 0.06, yaw + Math.PI);
    this.group.add(sign.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      { at: new Vector3(beside.x, DECK + 3, beside.z + 0.6), strength: 0.7, bare: true },
      { at: new Vector3(END.x - 1.4, DECK + 1.5, END.z), strength: 0.5 },
    );
    this.zooid = new Zooid(shared);
    this.zooid.group.position.set(18, 23, 34);
    this.zooid.heading = Math.PI;
    this.group.add(this.zooid.group);
    this.things = [
      {
        id: "zooid",
        at: new Vector3(END.x, DECK + 1, END.z),
        reach: 5,
        label: () => (this.riding ? undefined : "Take its arm"),
        use: () => this.take(),
      },
      {
        id: "let-go",
        at: this.hand,
        reach: 9,
        label: () => (this.riding && this.hold > 1.6 ? "Let go" : undefined),
        use: () => this.leave(),
      },
    ];
  }

  /** Whether somebody is on their way with it. */
  get rides() {
    return this.riding;
  }

  private take() {
    const { host } = this;
    this.riding = true;
    this.gone = this.speed = this.hold = this.told = this.back = 0;
    host.sound?.sing();
    host.note("cell", "You became one of its lights. Yours is the orange one.");
    host.say("Hold on. One of its lights is yours now, the orange one. That is all it takes: one star, one cell.");
  }

  /** They fall from here, and can glide. */
  leave() {
    const { host } = this;
    if (!this.riding || this.hold < 1) return;
    this.riding = false;
    host.walker.drop();
    host.sound?.fly();
    if (!host.passed("zooid")) {
      host.say("Will anybody care? If they are a part of it, they will. That was zooid.");
      host.pass("zooid");
    }
  }

  /** They went somewhere else. */
  cancel() {
    this.riding = false;
  }

  private ride(delta: number, walker: Walker) {
    const { zooid, step, goal, host } = this;
    this.hold += delta;
    // First it comes down to the hand, and then it leaves.
    const ready = this.hold > 1.5;
    // At the end it slows down, and puts them back where it found them.
    const left = LONG - this.gone;
    const fast = Math.min(FAST, 1.5 + left * 0.35);
    this.speed += ((ready ? fast : 0) - this.speed) * Math.min(1, delta * (left < 45 ? 2 : 0.5));
    this.gone += this.speed * delta;
    const share = this.gone / LONG;
    way.getPointAt(Math.min(1, share), goal);
    way.getTangentAt(Math.min(1, share), step);
    zooid.velocity.lerp(
      step.multiplyScalar(this.speed).add(goal.sub(zooid.group.position).multiplyScalar(0.7)),
      Math.min(1, delta * 1.8),
    );
    if (this.speed > 2) zooid.heading += turnTo(zooid.heading, Math.atan2(-step.x, -step.z)) * Math.min(1, delta * 0.9);
    zooid.hand(this.hand);
    const near = Math.min(1, this.hold / 1.1);
    const ease = near * near * (3 - 2 * near);
    const to = this.goal.set(this.hand.x, this.hand.y - 1.42, this.hand.z);
    if (share >= 1) {
      this.back = Math.min(1, this.back + delta / 1.6);
      to.lerp(this.step.set(END.x, DECK + 0.05, END.z), this.back * this.back * (3 - 2 * this.back));
    }
    walker.carry(
      walker.x + (to.x - walker.x) * ease,
      walker.y + (to.y - walker.y) * ease,
      walker.z + (to.z - walker.z) * ease,
      delta,
    );
    walker.heading += turnTo(walker.heading, zooid.heading) * Math.min(1, delta * 2);
    const line = tour[this.told];
    if (line && share > line.at) {
      this.told++;
      host.say(line.text);
    }
    if (this.back === 1) this.leave();
  }

  update(delta: number) {
    const { zooid, goal, host, step } = this;
    const { walker } = host;
    this.time += delta;
    zooid.mine = Math.min(1, this.hold * 0.7);
    if (this.riding) this.ride(delta, walker);
    else {
      const near = Math.hypot(walker.x - END.x, walker.z - END.z) < CALL && walker.y < 20;
      const { time } = this;
      if (near) goal.set(END.x + 1.4, 19 + Math.sin(time * 0.7) * 0.5, END.z - 3);
      else goal.set(17 + Math.sin(time * 0.13) * 6, 23 + Math.sin(time * 0.4) * 1.5, 26 + Math.cos(time * 0.13) * 13);
      const far = goal.sub(zooid.group.position).length();
      step.copy(goal).setLength(Math.min(far * 0.55, 9));
      zooid.velocity.lerp(step, Math.min(1, delta * 1.1));
      // It looks at people. That is most of what it does.
      const { x, z } = zooid.group.position;
      const turn = far > 25 ? Math.atan2(-step.x, -step.z) : Math.atan2(-(walker.x - x), -(walker.z - z));
      zooid.heading += turnTo(zooid.heading, turn) * Math.min(1, delta * 0.9);
    }
    this.seen.set(walker.x, walker.y + 1, walker.z);
    if (this.view) zooid.update(delta, this.seen, this.view);
  }
}
