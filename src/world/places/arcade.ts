import {
  BoxGeometry,
  Color,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Shape,
  SphereGeometry,
  Vector3,
} from "three";
import { type GameId, games } from "@/content/arcade";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { luckOf } from "../luck";
import type { Host, Place, Thing } from "../thing";
import { Dominoes } from "./dominoes";
import { Doors } from "./doors";
import { Follower } from "./follower";
import { FreeKick } from "./freekick";

const [WIDE, TALL] = [1.24, 0.94];
/** They are larger than the real ones. Whoever stands in front of them is a child. */
const LARGE = 1.45;

type Draw = (context: CanvasRenderingContext2D, color: string, time: number) => void;
const disc = (c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, flat = 1) => {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, r, r * flat, 0, 0, 7);
  c.fill();
};
const shape = (c: CanvasRenderingContext2D, color: string, ...points: readonly (readonly [number, number])[]) => {
  c.fillStyle = color;
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.fill();
};

/** A picture for each cabinet, in meters on its screen. None of them is a screenshot. */
const pictures: Record<GameId, Draw> = {
  piano(c, color, t) {
    c.fillStyle = "#3a2b52";
    for (let i = 0; i < 9; i++) c.fillRect(i * 0.14, 0.86 - i * 0.085, 1.3, 0.09);
    c.save();
    const slip = Math.max(0, Math.sin(t * 0.9)) ** 6;
    c.translate(0.66 - slip * 0.24, 0.4 + slip * 0.17);
    c.rotate(-0.54 + Math.sin(t * 7) * 0.02 - slip * 0.3);
    shape(c, color, [-0.26, 0], [-0.26, -0.13], [-0.05, -0.2], [0.1, -0.14], [0.26, -0.1], [0.26, 0]);
    c.fillStyle = "#fff";
    c.fillRect(-0.32, -0.03, 0.12, 0.035);
    c.restore();
    disc(c, 0.36 - slip * 0.2, 0.55 + slip * 0.12 + Math.abs(Math.sin(t * 5)) * 0.015, 0.05, "#ffe2c4");
  },
  eyes(c, color, t) {
    const zoom = (t * 0.35) % 1;
    for (let i = 0; i < 7; i++) {
      const r = Math.min(0.9, 0.44 * 0.66 ** (i - zoom * 2));
      const x = 0.62 + Math.sin(t * 0.8) * 0.03 * i;
      disc(c, x, 0.47, r, i % 2 ? "#0a1420" : i === 0 ? "#f4f7fb" : color, i === 0 ? 0.72 : 1);
    }
    disc(c, 0.7, 0.38, 0.03, "#fff");
  },
  stamp(c, color, t) {
    c.fillStyle = "#11161d";
    c.fillRect(0.18, 0.1, 0.88, 0.7);
    for (let i = 0; i < 7; i++) {
      c.fillStyle = i === 2 || i === 4 ? "#ff6b5e" : i === 3 || i === 5 ? "#59d99a" : "#7d8a9c";
      c.fillRect(0.25, 0.18 + i * 0.085, 0.28 + luckOf(i, 4) * 0.42, 0.03);
    }
    c.save();
    const hit = 1 + Math.max(0, 1 - ((t * 0.7) % 1) * 5) * 0.8;
    c.translate(0.76, 0.52);
    c.rotate(-0.24);
    c.scale(hit, hit);
    c.strokeStyle = color;
    c.lineWidth = 0.03;
    c.strokeRect(-0.24, -0.1, 0.48, 0.2);
    c.fillStyle = color;
    c.scale(0.01, 0.01);
    c.font = '700 14px "Mona Sans Variable", sans-serif';
    c.textAlign = "center";
    c.fillText("SHIP IT", 0, 5);
    c.restore();
  },
  lift(c, color, t) {
    c.fillStyle = "#2a1216";
    c.fillRect(0.2, 0.08, 0.84, 0.78);
    c.fillStyle = "#ffdf9e";
    c.fillRect(0.46, 0.18, 0.32, 0.68);
    for (let i = 0; i < 5; i++) disc(c, 0.5 + i * 0.06, 0.5 + (i % 2) * 0.07, 0.035, "#3a1a1f");
    c.fillStyle = "#3a1a1f";
    c.fillRect(0.47, 0.6, 0.3, 0.26);
    disc(c, 0.62, 0.34, 0.05, "#0c0507");
    const open = Math.sin(t * 1.4) > -0.6 ? 0.009 : 0.001;
    disc(c, 0.605, 0.335, open, color);
    disc(c, 0.637, 0.335, open, color);
    c.fillStyle = color;
    c.fillRect(0.5, 0.11, 0.24, 0.04);
  },
  cats(c, color, t) {
    c.strokeStyle = color;
    c.lineWidth = 0.022;
    c.beginPath();
    c.ellipse(0.62, 0.52, 0.5, 0.33, 0, 0.3, 6.4);
    c.stroke();
    for (const [x_, y_, tone] of [
      [0.42, 0.45, "#ff9d5c"],
      [0.68, 0.38, "#c8ccd6"],
      [0.62, 0.66, "#3b3f4b"],
      [0.86, 0.58, "#f3e3c3"],
    ] as const) {
      const [x, y] = [x_ + Math.sin(t * 1.3 + x_ * 20) * 0.05, y_ + Math.cos(t * 1.7 + y_ * 20) * 0.03];
      disc(c, x, y, 0.075, tone);
      for (const side of [-1, 1])
        shape(c, tone, [x + side * 0.07, y - 0.02], [x + side * 0.065, y - 0.115], [x + side * 0.01, y - 0.065]);
      for (const side of [-1, 1]) disc(c, x + side * 0.028, y - 0.005, 0.011, "#0a0d12");
    }
  },
  bonk(c, color, t) {
    c.fillStyle = "#1e1430";
    c.fillRect(0, 0.62, 1.3, 0.4);
    for (let i = 0; i < 6; i++) {
      const x = 0.14 + i * 0.19;
      disc(c, x, 0.56, 0.065, "#f0c9a8");
      disc(c, x, 0.58, 0.026, "#3b1422", 0.4 + Math.abs(Math.sin(t * 4 + i * 1.1)));
      shape(c, i % 2 ? "#e8e2f4" : color, [x - 0.09, 0.86], [x - 0.06, 0.63], [x + 0.06, 0.63], [x + 0.09, 0.86]);
    }
    for (const [x, y] of [
      [0.33, 0.36],
      [0.72, 0.2],
      [1.05, 0.3],
    ] as const)
      disc(c, x, y + Math.abs(Math.sin(t * 2.2 + x * 6)) * 0.2 - 0.06, 0.045, "#d8f24a");
  },
  kick(c, color, t) {
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? "#2f9a50" : "#38a95b";
      c.fillRect(0, 0.34 + i * 0.12, 1.3, 0.13);
    }
    c.strokeStyle = "#fff";
    c.lineWidth = 0.022;
    c.strokeRect(0.32, 0.16, 0.6, 0.26);
    const keeper = 0.62 + Math.sin(t * 2.1) * 0.16;
    c.fillStyle = "#ff9f1c";
    c.fillRect(keeper - 0.035, 0.25, 0.07, 0.17);
    for (const x of [0.5, 0.58, 0.66]) {
      c.fillStyle = "#b4126a";
      c.fillRect(x, 0.46, 0.06, 0.17);
      disc(c, x + 0.03, 0.44, 0.026, "#e0b08e");
    }
    // One ball, then three, then too many.
    const lap = Math.floor(t / 1.6);
    const way = (t / 1.6) % 1;
    const many = [1, 3, 7, 15][lap % 4] ?? 1;
    for (let i = 0; i < many; i++) {
      const off = i - (many - 1) / 2;
      const x = 0.62 + off * 0.06 * way + Math.sin(way * Math.PI) * 0.26 * (i % 2 ? 1 : -1);
      disc(c, x, 0.84 - way * 0.56 - Math.sin(way * Math.PI) * 0.12, 0.042 - way * 0.018, i ? "#fff" : color);
    }
  },
  follower(c, color, t) {
    c.fillStyle = "#0a0d1c";
    c.fillRect(0, 0, 1.3, 1);
    const flash = Math.max(0, 1 - ((t % 4.2) / 4.2) * 7);
    for (let i = 0; i < 5; i++) {
      const [x, y] = [0.2 + i * 0.21, 0.36 + Math.sin(t * 1.7 + i * 1.3) * 0.05 + (i % 2) * 0.08];
      c.globalAlpha = 0.16 + flash * 0.84;
      disc(c, x, y, 0.1, color, 1.1);
      shape(
        c,
        color,
        [x - 0.1, y],
        [x - 0.12, y + 0.2],
        [x - 0.04, y + 0.15],
        [x, y + 0.21],
        [x + 0.05, y + 0.15],
        [x + 0.12, y + 0.2],
        [x + 0.1, y],
      );
      for (const side of [-1, 1]) disc(c, x + side * 0.035, y - 0.01, 0.016, "#04050a", 1.5);
    }
    c.globalAlpha = 1;
    disc(c, 0.62, 0.7, 0.1, "#2a2326");
    shape(c, "#f0e6d6", [0.45, 0.95], [0.5, 0.78], [0.74, 0.78], [0.79, 0.95]);
    c.fillStyle = "#cfe9ff";
    c.fillRect(0.82, 0.62, 0.08, 0.14);
    if (flash > 0) {
      c.fillStyle = `rgb(255 255 255 / ${flash * 0.55})`;
      c.fillRect(0, 0, 1.3, 1);
    }
  },
};

/** An arcade in a clearing. Its cabinets show the games, and the two in the middle of it all can be played outside. */
export class Arcade implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly dominoes: Dominoes;
  private readonly doors: Doors;
  private readonly tubes: { material: ReturnType<typeof createGlow>; strength: number; color: string }[] = [];
  private readonly tiles: { x: number; z: number; glow: ReturnType<typeof createGlow>; heat: number; tone: Color }[] =
    [];
  private readonly host: Host;
  private readonly screens: Sign[] = [];
  private readonly kick: FreeKick;
  private readonly follower: Follower;
  private readonly bulbs: InstancedMesh;
  private turn = 0;
  private time = 0;

  constructor(host: Host, materials: Materials) {
    this.host = host;
    const { shared } = host;
    const { iron, dark } = materials;
    const { x, y, z } = spots.arcade;
    const kit = new Kit();
    const sides = new Shape();
    // The side of a cabinet, as everybody remembers it.
    for (const [a, b] of [
      [-0.45, 0],
      [0.42, 0],
      [0.42, 0.78],
      [0.62, 0.92],
      [0.6, 1.06],
      [0.26, 1.16],
      [0.12, 1.86],
      [0.42, 2.02],
      [0.42, 2.42],
      [-0.45, 2.42],
    ] as const)
      sides.lineTo(a, b);
    const panel = new ExtrudeGeometry(sides, { depth: 0.06, bevelEnabled: false })
      .rotateY(-Math.PI / 2)
      .scale(LARGE, LARGE, LARGE);
    const large = ([w, h, d]: readonly [number, number, number]) => [w * LARGE, h * LARGE, d * LARGE] as const;

    games.forEach(({ id, name, line, color }, index) => {
      // An open half circle in the south. Everybody faces the road.
      const turn = -0.66 + index * 0.235;
      const [px, pz] = [x + 1.5 + Math.sin(turn) * 11.4, z - 2 + Math.cos(turn) * 11.4];
      const yaw = turn + Math.PI;
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      const local = (u: number, up: number, v: number) =>
        [px + (u * c + v * s) * LARGE, y + up * LARGE, pz + (v * c - u * s) * LARGE] as const;
      for (const side of [-0.72, 0.78]) {
        const [a, b, d] = local(side, 0, 0);
        kit.add(panel, dark, a, b, d, yaw);
      }
      const inside = [
        [[1.44, 2.4, 0.5], 0, 0, -0.18],
        [[1.44, 0.8, 0.8], 0, 0, 0],
      ] as const;
      for (const [size, u, up, v] of inside) {
        const [a, b, d] = local(u, up, v);
        kit.box(large(size), iron, a, b, d, yaw, 0.02);
      }
      kit.solids.push({
        x: px,
        z: pz,
        wide: 0.8 * LARGE,
        deep: 0.55 * LARGE,
        yaw,
        bottom: y - 1,
        top: y + 2.42 * LARGE,
      });

      const lean = -0.19;
      const screen = new Sign(
        shared,
        WIDE,
        TALL,
        ({ context }) => {
          const ground = context.createLinearGradient(0, 0, 0, TALL);
          ground.addColorStop(0, "#0b0d18");
          ground.addColorStop(1, "#231a3a");
          context.fillStyle = ground;
          context.fillRect(0, 0, WIDE, TALL);
          pictures[id](context, color, this.time + index * 3);
          // The lines of an old tube.
          context.fillStyle = "rgb(0 0 0 / 0.2)";
          for (let i = 0; i < 60; i++) context.fillRect(0, (i / 60) * TALL, WIDE, TALL / 150);
        },
        { clear: false, density: 300 },
      );
      const [a, b, d] = local(0, 1.52, 0.23);
      screen.at(a, b, d, yaw, lean);
      this.screens.push(screen);
      const head = new Sign(
        shared,
        1.42,
        0.4,
        ({ context, width, height, write }) => {
          context.fillStyle = "#07060b";
          context.fillRect(0, 0, width, height);
          context.textAlign = "center";
          const size = Math.min(0.17, 2.55 / name.length);
          write(name, width / 2, 0.2 - size * 0.68, size, { bold: true, color, wide: 9 });
        },
        { clear: false, density: 330 },
      );
      const [ha, hb, hd] = local(0, 2.22, 0.43);
      head.at(ha, hb, hd, yaw);
      const told = new Sign(
        shared,
        1.36,
        0.5,
        ({ context, width, write }) => {
          context.textAlign = "center";
          write(line, width / 2, 0.05, 0.098, { color: "#d8d3e6", wide: 1.28 });
        },
        { density: 330 },
      );
      const [ta, tb, td] = local(0, 0.52, 0.425);
      told.at(ta, tb, td, yaw);
      for (const { mesh } of [screen, head, told]) {
        mesh.scale.setScalar(LARGE);
        this.group.add(mesh);
      }

      // Two lines of light, and three buttons.
      const glow = createGlow(shared, 0xffffff, 1);
      this.tubes.push({ material: glow, strength: 1.5, color });
      const lit = new Kit();
      for (const side of [-0.745, 0.745]) {
        const [u, up, v] = local(side, 1.55, 0.47);
        lit.add(new BoxGeometry(...large([0.035, 1.7, 0.035])), glow, u, up - 0.2, v, yaw);
      }
      for (const [u, v] of [
        [0.18, 0.44],
        [0.32, 0.4],
        [0.46, 0.44],
      ] as const) {
        const [e, f, g] = local(u, 1.09, v);
        lit.box(large([0.075, 0.04, 0.075]), glow, e, f, g, yaw, 0.03);
      }
      lit.build(this.group);
    });

    // Tiles that wake up when somebody steps on them.
    const [many, tile] = [9, 1.5];
    for (let i = 0; i < many; i++)
      for (let j = 0; j < many; j++) {
        const [u, v] = [(i - (many - 1) / 2) * tile, (j - (many - 1) / 2) * tile];
        if (Math.hypot(u, v) > 6.9) continue;
        const glow = createGlow(shared, 0xffffff, 1);
        const mesh = new Mesh(new BoxGeometry(tile - 0.07, 0.06, tile - 0.07), glow);
        mesh.position.set(x + 1 + u, y + 0.03, z - 1.5 + v);
        this.group.add(mesh);
        this.tiles.push({
          x: mesh.position.x,
          z: mesh.position.z,
          glow,
          heat: 0,
          tone: new Color(games[(i * 2 + j * 3) % games.length]?.color),
        });
      }
    kit.box([14.4, 0.1, 14.4], dark, x + 1, y - 0.08, z - 1.5, 0, 0.05);

    // The name of the place, over all of them.
    const over = { x: x + 4.2, z: z + 12.6 };
    const facing = Math.atan2(-2.4, -14);
    const neon = new Sign(
      shared,
      11.4,
      2.7,
      ({ context, write }: Pen) => {
        context.shadowColor = "#ff4fa0";
        context.shadowBlur = 40;
        write("GAMES", 0.35, 0.16, 1.05, { bold: true, color: "#ffd9ec", wide: 20 });
        context.shadowColor = "#38c6ff";
        write("Designed and built by Enrique. Two of them can be played here.", 0.38, 1.66, 0.36, {
          color: "#bfeaff",
          wide: 20,
        });
      },
      { density: 110 },
    );
    neon.mesh.scale.setScalar(1.25);
    neon.at(over.x, y + 6.4, over.z, facing);
    this.group.add(neon.mesh);
    kit.box(
      [14.6, 3.7, 0.2],
      dark,
      over.x + Math.sin(facing) * -0.16,
      y + 4.5,
      over.z - Math.cos(facing) * 0.16,
      facing,
      0.08,
    );
    for (const side of [-1, 1]) {
      const [px, pz] = [over.x + Math.cos(facing) * side * 7.4, over.z - Math.sin(facing) * side * 7.4];
      kit.block([0.24, 8.7, 0.24], iron, px, y - 0.6, pz);
    }

    this.kick = new FreeKick(host, kit, materials);
    this.follower = new Follower(host, x + 13.4, y, z - 8.4, -0.75, kit, materials);
    // Lights on wires: from both ends of the sign to the entrance, and across it.
    const wires: Vector3[] = [];
    const [left, right] = [-1, 1].map((side) => new Vector3(x + 0.4 + side * 10.6, y + 5.6, z - 11));
    const from = [-1, 1].map(
      (side) => new Vector3(over.x + Math.cos(facing) * side * 7.4, y + 8, over.z - Math.sin(facing) * side * 7.4),
    );
    const hang = (start: Vector3, end: Vector3, count: number) => {
      for (let i = 1; i < count; i++) {
        const at = start.clone().lerp(end, i / count);
        at.y -= Math.sin((i / count) * Math.PI) * 1.5;
        wires.push(at);
      }
    };
    if (left && right) {
      for (const end of [left, right]) {
        kit.block([0.16, 6.3, 0.16], iron, end.x, y - 0.6, end.z);
        const [near] = from.toSorted((a, b) => a.distanceTo(end) - b.distanceTo(end));
        if (near) hang(near, end, 22);
      }
      hang(left, right, 20);
    }
    this.bulbs = new InstancedMesh(new SphereGeometry(0.1, 10, 8), createGlow(shared, 0xffffff, 1), wires.length);
    const spot = new Matrix4();
    wires.forEach((at, index) => {
      this.bulbs.setMatrixAt(index, spot.makeTranslation(at));
      this.bulbs.setColorAt(index, new Color(games[index % games.length]?.color).multiplyScalar(1.7));
    });
    this.group.add(this.bulbs, this.kick.group, this.follower.group);

    this.dominoes = new Dominoes(host, x - 11.6, y, z - 10.4);
    this.doors = new Doors(host, x + 13.6, y, z - 3.4, kit, materials);
    const note = new Sign(
      shared,
      2.6,
      0.72,
      ({ write }) => {
        write("Knock Over Everest", 0.04, 0.05, 0.22, { bold: true, color: "#ffd24a" });
        write("Begin with the smallest one", 0.04, 0.39, 0.15, { color: "#d8d3e6" });
      },
      { density: 240 },
    ).at(x - 13.2, y + 1.35, z - 11.2, -2.7);
    kit.block([0.08, 1.2, 0.08], iron, x - 13.2, y - 0.1, z - 11.14);
    kit.build(this.group);
    this.group.add(this.dominoes.group, this.doors.group, note.mesh);
    this.solids = [...kit.solids, ...this.dominoes.solids, ...this.doors.solids];
    this.things = [this.dominoes.thing, ...this.doors.things, ...this.kick.things, ...this.follower.things];
    this.glows.push(...this.kick.glows);
    for (const [u, up, v, strength] of [
      [-4, 3.2, 7, 0.8],
      [6, 3.4, 8, 0.9],
      [10, 3.6, -3.4, 0.9],
      [-8, 3.4, -8, 0.7],
      [-8.6, 4.4, 2, 0.6],
    ] as const)
      this.glows.push({ at: new Vector3(x + u, y + up, z + v), strength, bare: true });
  }

  update(delta: number, near: boolean) {
    // They follow somebody anywhere.
    this.follower.update(delta);
    if (!near) return;
    this.time += delta;
    this.dominoes.update(delta);
    this.doors.update(delta);
    this.kick.update(delta);
    // One screen in each frame, so that all of them move and none of them costs much.
    this.screens[this.turn++ % this.screens.length]?.write();
    this.tubes.forEach(({ material, strength, color }, index) => {
      const beat = 0.75 + 0.25 * Math.sin(this.time * 2.6 - index * 0.8);
      material.color.set(color).multiplyScalar(strength * beat);
    });
    const { walker } = this.host;
    for (const tile of this.tiles) {
      const on = walker.grounded && Math.abs(walker.x - tile.x) < 0.75 && Math.abs(walker.z - tile.z) < 0.75;
      if (on && tile.heat < 0.6)
        this.host.sound?.note(
          261.63 * 2 ** (([0, 2, 4, 7, 9][Math.abs(Math.floor(tile.x + tile.z)) % 5] ?? 0) / 12),
          0.03,
          0.5,
        );
      tile.heat = on ? 1 : Math.max(0, tile.heat - delta * 0.7);
      const wave = 0.05 + 0.05 * Math.sin(this.time * 1.7 + tile.x * 0.8 + tile.z * 0.5);
      tile.glow.color.copy(tile.tone).multiplyScalar(wave + tile.heat * 1.3);
    }
  }
}
