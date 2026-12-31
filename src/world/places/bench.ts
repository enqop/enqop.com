import {
  BoxGeometry,
  type BufferGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  Vector3,
} from "three";
import { bench as lines } from "@/content/lines";
import { SUN, skin } from "../air";
import { Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { People, type Person } from "../people";
import { Sparks } from "../sparks";
import type { Host, Place, Thing } from "../thing";
import { turnTo } from "../walker";

export const BENCH = { x: 9.6, z: 125.2 };
/** Where the sun would come up. Whoever sits here looks at it. */
const FACES = Math.atan2(-SUN.x, -SUN.z);
/** Seconds for one part. */
const EACH = 6.4;
const SEAT = 0.44;

/** Every part in the order in which it is built: its size, where its middle is, and if it is made of iron. */
const parts: readonly {
  size: readonly [number, number, number];
  at: readonly [number, number, number];
  iron?: true;
}[] = [
  { size: [0.1, 0.4, 0.5], at: [-0.95, 0.2, 0], iron: true },
  { size: [0.1, 0.4, 0.5], at: [0.95, 0.2, 0], iron: true },
  { size: [2.2, 0.05, 0.14], at: [0, 0.42, -0.2] },
  { size: [2.2, 0.05, 0.14], at: [0, 0.42, -0.03] },
  { size: [2.2, 0.05, 0.14], at: [0, 0.42, 0.14] },
  { size: [0.09, 0.62, 0.08], at: [-0.95, 0.72, 0.27], iron: true },
  { size: [0.09, 0.62, 0.08], at: [0.95, 0.72, 0.27], iron: true },
  { size: [2.2, 0.13, 0.045], at: [0, 0.66, 0.24] },
  { size: [2.2, 0.13, 0.045], at: [0, 0.84, 0.25] },
  { size: [2.2, 0.13, 0.045], at: [0, 1.02, 0.26] },
];
/** Parts that a review sends back the first time. */
const REFUSED = new Set([3, 8]);

/** A place on the hill where three agents build something that nobody asked them for. */
export class Bench implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  readonly people: People;
  private readonly host: Host;
  private readonly made: { mesh: Mesh; plan: LineSegments }[];
  private readonly site = new Group();
  private readonly sign: Sign;
  private readonly sparks: Sparks;
  private readonly agents: Person[];
  private readonly good = new LineBasicMaterial({ color: 0x64b8ff });
  private readonly bad = new LineBasicMaterial({ color: 0xff5a48 });
  private built = 0;
  private time = 0;
  private refused = new Set<number>();
  private told = false;
  private sat: boolean;

  constructor(host: Host, sat: boolean, { wood, iron, dark }: Materials) {
    this.host = host;
    this.sat = sat;
    const { shared, land } = host;
    const { x, z } = BENCH;
    const y = land.height(x, z);
    this.site.position.set(x, y, z);
    this.site.rotation.y = FACES;
    this.made = parts.map(({ size, at, iron: metal }) => {
      const box: BufferGeometry = new BoxGeometry(...size);
      const mesh = new Mesh(box, metal ? iron : wood);
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      const plan = new LineSegments(new EdgesGeometry(box), skin(this.good, shared));
      plan.position.copy(mesh.position);
      mesh.visible = false;
      this.site.add(mesh, plan);
      return { mesh, plan };
    });
    this.site.updateMatrixWorld(true);
    const local = (u: number, up: number, v: number) => this.site.localToWorld(new Vector3(u, up, v));

    const kit = new Kit();
    // What is left to be built lies next to it.
    const pile = local(2.9, 0, 0.6);
    for (let i = 0; i < 5; i++)
      kit.box([1.5, 0.07, 0.14], i % 2 ? wood : dark, pile.x, pile.y + i * 0.075, pile.z, FACES + (i - 2) * 0.09);
    const board = local(-2.5, 0, 0.5);
    this.sign = new Sign(
      shared,
      2.3,
      1.55,
      ({ context, width, height, write }) => {
        context.fillStyle = "#07090c";
        context.fillRect(0, 0, width, height);
        context.fillStyle = this.sat ? "#59d99a" : "#8fd8ff";
        context.fillRect(0, 0, 0.045, height);
        write("Spec", 0.17, 0.09, 0.11, { mono: true, color: "#9aa5b5" });
        write("Somewhere to sit down", 0.17, 0.27, 0.145, { bold: true });
        const all = this.built >= parts.length;
        const lines_ = [...lines.spec, lines.last];
        lines_.forEach((line, index) => {
          const done = index === lines.spec.length ? this.sat : all || this.built > (index + 1) * 3;
          write(done ? "✓" : "○", 0.17, 0.57 + index * 0.215, 0.115, { color: done ? "#8fe3ba" : "#8a94a4" });
          write(line, 0.37, 0.57 + index * 0.215, 0.115, { color: done ? "#e9ecf2" : "#aeb8c7" });
        });
      },
      { clear: false, density: 260 },
    );
    const facing = Math.atan2(1.5 - board.x, 136.9 - board.z);
    this.sign.at(board.x, board.y + 1.5, board.z, facing);
    for (const side of [-1, 1])
      kit.box(
        [0.06, 2.3, 0.06],
        iron,
        board.x + Math.cos(facing) * side * 1.18,
        board.y - 0.05,
        board.z - Math.sin(facing) * side * 1.18,
        facing,
      );
    kit.build(this.group);
    const seat = { x, z, wide: 1.1, deep: 0.27, yaw: FACES, bottom: y - 1, top: y + SEAT, gone: true };
    this.solids = [seat];

    this.people = new People(shared, 3, true);
    this.agents = [0, 1, 2].map((i) => {
      const at = local([1.6, -0.5, 0.4][i] ?? 0, 0, [0.7, -1.1, 1.7][i] ?? 0);
      return { x: at.x, y: at.y, z: at.z, yaw: 0, awake: 0, here: 1, carries: i === 2 };
    });
    this.sparks = new Sparks(shared);
    this.group.add(this.site, this.sign.mesh, this.people.mesh, this.sparks.points);
    this.glows.push({ at: local(-0.6, 2.5, -1.4), strength: 0.42, bare: true });
    this.things = [
      {
        id: "bench",
        at: new Vector3(x, y + 0.8, z),
        reach: 1.9,
        label: () => (this.built >= parts.length ? "Sit down" : undefined),
        use: () => this.sit(),
      },
    ];
    if (sat) {
      this.built = parts.length;
      this.show();
    }
  }

  private sit() {
    const { host } = this;
    host.walker.place(BENCH.x, BENCH.z, FACES);
    host.sit();
    if (this.sat) return;
    this.sat = true;
    this.sign.write();
    host.sound?.mend();
    host.say(...lines.sat);
    host.find("bench");
  }

  private show() {
    this.made.forEach(({ mesh, plan }, index) => {
      mesh.visible = index < this.built;
      plan.visible = !mesh.visible;
      plan.material = this.good;
    });
    const [seat] = this.solids;
    if (seat) seat.gone = this.built < 5;
  }

  /** Where each of them is while a part is on its way, from 0 to 1. */
  private direct(delta: number, share: number) {
    const part = parts[Math.min(this.built, parts.length - 1)];
    if (!part) return;
    const done = this.built >= parts.length;
    const carry = Math.min(1, share / 0.42);
    const [u] = part.at;
    const spots = done
      ? [
          [2.3, 1.5],
          [-0.9, 2.1],
          [0.8, 2.5],
        ]
      : [
          share < 0.42 ? [2.7 + (u * 0.5 - 2.7) * carry, 1.1 - carry * 0.35] : [2.7 * (share - 0.42) + u * 0.5, 0.95],
          [u * 0.8 - 0.35, -0.75],
          [0.2 + u * 0.3, share > 0.72 ? 0.8 : 1.9],
        ];
    const { walker } = this.host;
    this.agents.forEach((agent, i) => {
      const [a = 0, b = 0] = spots[i] ?? [];
      const at = this.site.localToWorld(new Vector3(a, 0, b));
      const step = Math.min(1, delta * 3.2);
      agent.x += (at.x - agent.x) * step;
      agent.z += (at.z - agent.z) * step;
      agent.y = this.host.land.height(agent.x, agent.z);
      const near = Math.hypot(walker.x - agent.x, walker.z - agent.z) < (done && !this.sat ? 9 : 2.6);
      agent.awake += ((near ? 1 : 0) - agent.awake) * Math.min(1, delta * 5);
      const to = near ? walker : i === 0 && share < 0.1 && !done ? at : BENCH;
      agent.yaw += turnTo(agent.yaw, Math.atan2(agent.x - to.x, agent.z - to.z)) * Math.min(1, delta * 6);
      agent.carries = i === 2 || (i === 0 && !done && share < 0.42);
      this.people.set(i, agent);
    });
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.time += delta;
    this.sparks.update(delta);
    const { host, built } = this;
    const share = this.time / EACH;
    this.direct(delta, share);
    const now = this.made[built];
    const part = parts[built];
    if (!now || !part) return;
    const refused = REFUSED.has(built) && !this.refused.has(built);
    now.mesh.visible = share > 0.44 && !(refused && share > 0.9);
    now.plan.visible = !now.mesh.visible || share > 0.74;
    now.plan.material = refused && share > 0.74 ? this.bad : this.good;
    if (share > 0.46 && share < 0.7 && !this.sparks.busy) {
      const at = this.site.localToWorld(new Vector3(part.at[0] * 0.8, part.at[1], part.at[2]));
      this.sparks.at(at.x, at.y, at.z, 0.25 + Math.random() * 0.3);
      if (Math.hypot(host.walker.x - BENCH.x, host.walker.z - BENCH.z) < 16) host.sound?.weld();
    }
    if (share < 1) return;
    this.time = 0;
    if (refused) {
      this.refused.add(built);
      return;
    }
    this.built++;
    this.show();
    this.sign.write();
    if (this.built < parts.length || this.told) return;
    this.told = true;
    if (Math.hypot(host.walker.x - BENCH.x, host.walker.z - BENCH.z) < 20) host.say(lines.done);
  }
}
