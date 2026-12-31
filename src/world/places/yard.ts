import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { problems, wrong } from "@/content/yard";
import { skin } from "../air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";
import { Chess } from "./chess";
import { Hoop } from "./hoop";

const COLORS = [0xff5a48, 0x58b6ff, 0xffc93a] as const;

interface Board {
  halves: readonly [Mesh, Mesh];
  at: Vector3;
  /** Seconds since it broke. */
  broken: number | undefined;
  /** The foot is on its way. */
  kicked: number | undefined;
}

/** Behind the cabin: what Enrique does when nothing has to be shipped. Everything in it can be used. */
export class Yard implements Place {
  readonly group = new Group();
  readonly solids: Solid[];
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly chess: Chess;
  private readonly hoop: Hoop;
  private readonly boards: Board[];
  private readonly balloons: Mesh[];
  private readonly strings: LineSegments;
  private readonly desk: Vector3;
  private readonly screen: Sign;
  private solved = 0;
  private penalty = 0;
  private time = 0;
  private rebuilt = 0;

  constructor(host: Host, solved: boolean, materials: Materials) {
    this.host = host;
    const { shared } = host;
    const { iron, wood, pale, dark, brass } = materials;
    const { x, y, z } = spots.yard;
    const kit = new Kit();

    const ring = { x: x + 12.6, z: z + 4.4 };
    kit.box([11.6, 0.2, 9.6], dark, ring.x - 4.4, y - 0.14, ring.z, 0, 0.04);
    kit.solids.push({ x: ring.x - 4.4, z: ring.z, wide: 5.8, deep: 4.8, bottom: y - 1, top: y + 0.06 });
    this.hoop = new Hoop(host, ring.x, y, ring.z, kit, materials);
    this.chess = new Chess(host, x + 1.4, y, z - 9.2, kit, materials);

    // Three boards to break, each a little higher than the one before.
    const line = { x: x - 6.6, z: z + 1.6 };
    kit.box([6.4, 0.1, 3], wood, line.x, y - 0.06, line.z + 0.7, 0, 0.03);
    const grain = wood.clone();
    grain.onBeforeCompile = wood.onBeforeCompile;
    grain.customProgramCacheKey = wood.customProgramCacheKey;
    grain.color.setHex(0xc79a62);
    this.boards = [0.78, 0.98, 1.18].map((up, index) => {
      const at = new Vector3(line.x - 2 + index * 2, y + up, line.z);
      for (const side of [-1, 1]) {
        kit.block([0.09, up + 0.28, 0.09], iron, at.x + side * 0.46, y, at.z);
        kit.box([0.16, 0.07, 0.5], iron, at.x + side * 0.46, y, at.z);
      }
      const half = (side: number) => {
        const mesh = new Mesh(new BoxGeometry(0.42, 0.34, 0.035), grain);
        mesh.position.set(at.x + side * 0.21, at.y, at.z);
        mesh.castShadow = true;
        this.group.add(mesh);
        return mesh;
      };
      return { halves: [half(-1), half(1)] as const, at, broken: undefined, kicked: undefined };
    });

    // A desk as in a programming contest: one computer for the whole team, and a balloon for every problem.
    this.desk = new Vector3(x - 5.4, y, z + 9.4);
    const { desk } = this;
    kit.block([2.1, 0.07, 0.8], wood, desk.x, y + 0.76, desk.z);
    for (const side of [-1, 1]) kit.box([0.07, 0.78, 0.7], iron, desk.x + side * 0.96, y, desk.z);
    kit.box([0.86, 0.62, 0.08], dark, desk.x, y + 0.96, desk.z + 0.1, 0, 0.03);
    kit.box([0.3, 0.16, 0.2], dark, desk.x, y + 0.82, desk.z + 0.12);
    kit.box([0.62, 0.03, 0.2], pale, desk.x, y + 0.83, desk.z - 0.22);
    this.solved = solved ? problems.length : 0;
    this.screen = new Sign(
      shared,
      0.78,
      0.54,
      ({ context, width, height, write }) => {
        context.fillStyle = "#04070a";
        context.fillRect(0, 0, width, height);
        write("Contest", 0.05, 0.035, 0.05, { mono: true, color: "#8a94a4" });
        write(`${this.solved} of ${problems.length}`, 0.05, 0.13, 0.13, { mono: true, bold: true, color: "#8fe3ba" });
        write(this.penalty ? `penalty ${this.penalty} min` : "solved", 0.05, 0.36, 0.055, {
          mono: true,
          color: this.penalty ? "#ff9d90" : "#c3ccda",
        });
      },
      { clear: false, density: 700 },
    ).at(desk.x, y + 1.27, desk.z + 0.055, Math.PI);
    const shape = new SphereGeometry(0.3, 24, 18).scale(1, 1.2, 1);
    this.balloons = COLORS.map((color, index) => {
      const rubber = skin(
        new MeshStandardMaterial({ color, roughness: 0.32, emissive: color, emissiveIntensity: 0.22 }),
        shared,
      );
      const mesh = new Mesh(shape, rubber);
      mesh.position.set(desk.x - 0.8 + index * 0.25, y, desk.z);
      mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    });
    const threads = new BufferGeometry();
    threads.setAttribute("position", new Float32BufferAttribute(new Float32Array(COLORS.length * 6), 3));
    this.strings = new LineSegments(threads, skin(new LineBasicMaterial({ color: 0x9aa5b5 }), shared));
    this.strings.frustumCulled = false;

    // Four poles, and a line of small lights between them.
    const poles = [
      [x - 15.6, z + 2.6],
      [x + 7.4, z - 14.4],
      [x + 15.2, z - 2],
      [x + 2, z + 12.6],
      [x - 11.6, z + 8.4],
    ] as const;
    const bulb = createGlow(shared, 0xffc27a, 2.3);
    const small = new Kit();
    poles.forEach(([px, pz], index) => {
      const ground = host.land.height(px, pz);
      kit.block([0.12, y + 4.6 - ground, 0.12], iron, px, ground - 0.1, pz);
      const [qx, qz] = poles[(index + 1) % poles.length] ?? [px, pz];
      const many = Math.round(Math.hypot(qx - px, qz - pz) / 1.5);
      for (let i = 0; i <= many; i++) {
        const t = i / many;
        const sag = 4 * t * (1 - t) * 1.1;
        small.add(new SphereGeometry(0.055, 8, 6), bulb, px + (qx - px) * t, y + 4.42 - sag, pz + (qz - pz) * t);
      }
      this.glows.push({ at: new Vector3((px + qx) / 2, y + 3.4, (pz + qz) / 2), strength: 0.62, bare: true });
    });
    small.build(this.group);

    const sign = new Sign(shared, 3.1, 0.86, ({ write }) => {
      write("The yard", 0.05, 0.04, 0.27, { bold: true, color: "#fff3dc" });
      write("For when nothing has to be shipped", 0.05, 0.47, 0.15, { color: "#d9c8ae" });
    });
    const gate = { x: x - 11.4, z: z - 9 };
    const facing = Math.atan2(-11, -3);
    const under = host.land.height(gate.x, gate.z);
    sign.at(gate.x + Math.sin(facing) * 0.05, under + 1.9, gate.z + Math.cos(facing) * 0.05, facing);
    kit.box([3.3, 0.96, 0.07], wood, gate.x, under + 1.42, gate.z, facing, 0.03);
    for (const side of [-1, 1])
      kit.block(
        [0.1, 2.5, 0.1],
        wood,
        gate.x + Math.cos(facing) * side * 1.5,
        under - 0.1,
        gate.z - Math.sin(facing) * side * 1.5 - 0.06,
        facing,
      );
    kit.add(new CylinderGeometry(0.02, 0.02, 0.7, 6), brass, desk.x - 0.9, y + 1.1, desk.z + 0.2);
    kit.build(this.group);
    this.group.add(this.chess.group, this.hoop.group, this.screen.mesh, this.strings, sign.mesh);
    this.solids = [...kit.solids, ...this.chess.solids];

    this.things = [
      ...this.hoop.things,
      ...this.chess.things,
      ...this.boards.map((board, index) => ({
        id: `board-${index}`,
        at: board.at
          .clone()
          .setY(y + 1)
          .setZ(board.at.z + 0.7),
        reach: 1,
        label: () => (board.broken === undefined && board.kicked === undefined ? "Break it" : undefined),
        use: () => this.kick(board),
      })),
      this.contest(),
    ];
  }

  private contest(): Thing {
    const now = () => problems[this.solved];
    const answer = (index: number) => {
      const problem = now();
      if (!problem) return;
      const { host } = this;
      host.act("press");
      if (index !== problem.right) {
        this.penalty += 20;
        this.screen.write();
        host.sound?.tick(false);
        host.say(wrong);
        return;
      }
      this.solved++;
      this.screen.write();
      host.sound?.mend();
      host.say(problem.why);
      if (this.solved < problems.length) return;
      host.act("cheer");
      host.find("balloons");
    };
    return {
      id: "contest",
      at: new Vector3(this.desk.x, this.desk.y + 1, this.desk.z - 0.6),
      reach: 1.7,
      label: () => now()?.answers[0],
      detail: () => now()?.ask,
      use: () => answer(0),
      other: { label: () => now()?.answers[1] ?? "", use: () => answer(1) },
    };
  }

  private kick(board: Board) {
    const { host } = this;
    host.walker.heading = Math.atan2(host.walker.x - board.at.x, host.walker.z - board.at.z);
    host.act("kick");
    board.kicked = 0.24;
  }

  private snap(board: Board) {
    const { host } = this;
    board.kicked = undefined;
    board.broken = 0;
    host.sound?.crack();
    if (this.boards.some(({ broken }) => broken === undefined)) return;
    host.say("Three. Enrique practised Taekwondo. You learn to aim at what is behind the board.");
    host.find("boards");
    this.rebuilt = 22;
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.time += delta;
    const { time, desk } = this;
    this.hoop.update(delta);
    this.chess.update(delta, time);
    for (const board of this.boards) {
      if (board.kicked !== undefined) {
        board.kicked -= delta;
        if (board.kicked <= 0) this.snap(board);
      }
      if (board.broken === undefined) continue;
      board.broken += delta;
      const t = Math.min(board.broken, 1.3);
      board.halves.forEach((half, index) => {
        const side = index ? 1 : -1;
        const floor = spots.yard.y + 0.09;
        const high = board.at.y + 1.3 * t - 5.2 * t * t;
        half.position.set(board.at.x + side * (0.21 + 0.85 * t), Math.max(floor, high), board.at.z - 1.5 * t);
        if (high > floor) half.rotation.set(-7 * t, side * 3 * t, side * 4 * t);
        else half.rotation.set(-Math.PI / 2, side * 0.6, 0);
      });
    }
    if (this.rebuilt > 0) {
      this.rebuilt -= delta;
      if (this.rebuilt <= 0)
        for (const board of this.boards) {
          board.broken = undefined;
          board.halves.forEach((half, index) => {
            half.position.set(board.at.x + (index ? 0.21 : -0.21), board.at.y, board.at.z);
            half.rotation.set(0, 0, 0);
          });
        }
    }
    const threads = this.strings.geometry.getAttribute("position");
    this.balloons.forEach((balloon, index) => {
      const here = index < this.solved;
      const [bx, bz] = [desk.x - 0.9, desk.z + 0.2];
      const up = here ? 2.5 + index * 0.42 : 0.9;
      const goal = desk.y + up + Math.sin(time * 1.1 + index * 2) * 0.05;
      balloon.position.x = bx + (index - 1) * 0.42 + Math.sin(time * 0.7 + index) * 0.1;
      balloon.position.z = bz + Math.cos(time * 0.6 + index * 2) * 0.12;
      balloon.position.y += (goal - balloon.position.y) * Math.min(1, delta * 1.6);
      const size = here ? Math.min(1, balloon.scale.x + delta * 1.3) : 0.001;
      balloon.scale.setScalar(size);
      threads.setXYZ(index * 2, bx, desk.y + 1.42, bz);
      threads.setXYZ(
        index * 2 + 1,
        here ? balloon.position.x : bx,
        here ? balloon.position.y - 0.35 * size : desk.y + 1.42,
        here ? balloon.position.z : bz,
      );
    });
    threads.needsUpdate = true;
  }
}
