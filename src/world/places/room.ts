import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { kept, room as lines } from "@/content/room";
import { skin } from "../air";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";

const [WIDE, DEEP, TALL] = [8.6, 6.6, 4.3];
const FOLDS = 26;

/** Where the lanterns hang, from the road into the forest. */
const trail = [
  [80, 30],
  [87, 35.5],
  [94, 38.5],
  [101, 43],
  [108, 45.5],
] as const;

/** What is painted in each frame, on a canvas that is one meter high. */
const paintings: readonly ((c: CanvasRenderingContext2D, w: number, h: number) => void)[] = [
  (c, w, h) => {
    c.fillStyle = "#f3ead6";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 28; i++) {
      const taken = [3, 4, 9, 12, 13, 17, 20, 26].includes(i);
      c.fillStyle = taken ? "#c2453a" : "#d8ccb2";
      c.fillRect(w * (0.08 + (i % 7) * 0.122), h * (0.24 + Math.floor(i / 7) * 0.17), w * 0.1, h * 0.13);
    }
    c.fillStyle = "#2a2420";
    c.fillRect(w * 0.08, h * 0.1, w * 0.4, h * 0.06);
  },
  (c, w, h) => {
    c.fillStyle = "#101828";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#7de3c3";
    c.lineWidth = 0.018;
    for (let i = 0; i < 4; i++) {
      const [x, y] = [w * (0.16 + i * 0.2), h * (0.68 - i * 0.14)];
      c.strokeRect(x, y, h * 0.2, h * 0.2);
      if (i < 3) {
        c.beginPath();
        c.moveTo(x + h * 0.2, y + h * 0.1);
        c.lineTo(x + w * 0.2, y - h * 0.04);
        c.stroke();
      }
    }
    c.fillStyle = "#66b8ff";
    c.beginPath();
    c.arc(w * 0.8, h * 0.76, h * 0.07, 0, 7);
    c.moveTo(w * 0.8 - h * 0.068, h * 0.74);
    c.lineTo(w * 0.8, h * 0.58);
    c.lineTo(w * 0.8 + h * 0.068, h * 0.74);
    c.fill();
  },
  (c, w, h) => {
    c.fillStyle = "#e8b04b";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#17130c";
    c.beginPath();
    c.roundRect(w * 0.33, h * 0.12, w * 0.34, h * 0.76, 0.06);
    c.fill();
    c.fillStyle = "#fff6df";
    c.beginPath();
    c.roundRect(w * 0.36, h * 0.18, w * 0.28, h * 0.62, 0.03);
    c.fill();
    c.scale(0.01, 0.01);
    c.fillStyle = "#17130c";
    c.font = "600 30px Georgia, serif";
    c.textAlign = "center";
    c.fillText("?", w * 50, h * 58);
  },
  (c, w, h) => {
    c.fillStyle = "#28473e";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#f0e4cc";
    c.fillRect(w * 0.16, h * 0.4, w * 0.68, h * 0.46);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = i % 2 ? "#f0e4cc" : "#d6533c";
      c.beginPath();
      c.arc(w * (0.217 + i * 0.1135), h * 0.4, w * 0.057, 0, Math.PI);
      c.rect(w * (0.16 + i * 0.1135), h * 0.26, w * 0.1135, h * 0.14);
      c.fill();
    }
    c.fillStyle = "#28473e";
    c.fillRect(w * 0.24, h * 0.54, w * 0.26, h * 0.2);
    c.fillRect(w * 0.6, h * 0.54, w * 0.14, h * 0.32);
  },
  (c, w, h) => {
    c.fillStyle = "#e9e1d0";
    c.fillRect(0, 0, w, h);
    for (const [i, tone] of ["#8c3b2e", "#3b5a7a", "#c79a3e", "#41644c", "#5b4270"].entries()) {
      c.fillStyle = tone;
      c.fillRect(w * (0.2 + (i % 2) * 0.03), h * (0.74 - i * 0.13), w * (0.6 - (i % 3) * 0.05), h * 0.115);
    }
  },
];

/** A red room without a house, in the forest in the east. It keeps what nobody was supposed to see. */
export class Room implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly curtains: Mesh<BufferGeometry, MeshStandardMaterial>[];
  private open = 0;
  private time = 0;
  private met: boolean;
  private readonly yaw: number;

  constructor(host: Host, met: boolean, { brass, dark, wood }: Materials) {
    this.host = host;
    this.met = met;
    const { shared, land } = host;
    const { x, y, z } = spots.room;
    // It looks towards the lanterns.
    this.yaw = Math.atan2(108 - x, 45.5 - z);
    const { yaw } = this;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const local = (u: number, up: number, v: number) => new Vector3(x + u * c + v * s, y + up, z - u * s + v * c);
    const kit = new Kit();
    const red = skin(
      new MeshStandardMaterial({ color: 0x7c1519, roughness: 0.9, emissive: 0x4a0a0c, emissiveIntensity: 0.55 }),
      shared,
    );
    const box = (size: readonly [number, number, number], material: typeof red, u: number, up: number, v: number) => {
      const at = local(u, up, v);
      kit.block(size, material, at.x, at.y, at.z, yaw, 0.02);
    };
    box([WIDE, 0.14, DEEP], wood, 0, 0, 0);
    box([WIDE, TALL, 0.2], red, 0, 0, -DEEP / 2);
    for (const side of [-1, 1]) {
      box([0.2, TALL, DEEP], red, (side * WIDE) / 2, 0, 0);
      box([1.5, TALL, 0.2], red, side * (WIDE / 2 - 0.75), 0, DEEP / 2);
      // Panels, as in a theatre.
      for (const v of [-1.9, 0.2]) box([0.06, 1.5, 1.6], red, side * (WIDE / 2 - 0.12), 0.3, v);
    }
    box([WIDE + 0.3, 0.55, 0.34], dark, 0, TALL - 0.5, DEEP / 2);
    for (const u of [-3, -1, 1, 3]) box([1.6, 0.9, 0.05], red, u, 0.25, -DEEP / 2 + 0.12);

    // A sofa, a small table, and a lamp.
    const velvet = skin(new MeshStandardMaterial({ color: 0x1c5a58, roughness: 0.85 }), shared);
    box([3, 0.42, 1], velvet, 0.2, 0.14, 0.9);
    box([3, 0.55, 0.28], velvet, 0.2, 0.5, 1.34);
    for (const side of [-1, 1]) box([0.3, 0.72, 1.05], velvet, 0.2 + side * 1.6, 0.14, 0.92);
    box([0.62, 0.5, 0.62], wood, -2.4, 0.14, 0.9);
    const lamp = local(-2.4, 1.05, 0.9);
    kit.add(new CylinderGeometry(0.03, 0.09, 0.42, 12), brass, lamp.x, lamp.y - 0.2, lamp.z);
    const shade = new Mesh(new CylinderGeometry(0.16, 0.28, 0.32, 24, 1, true), createGlow(shared, 0xffb45e, 1.7));
    (shade.material as { side: number }).side = 2;
    shade.position.copy(lamp).setY(lamp.y + 0.18);
    this.group.add(shade);

    const frames: readonly (readonly [u: number, v: number, turn: number])[] = [
      [-2.7, -DEEP / 2 + 0.16, 0],
      [0, -DEEP / 2 + 0.16, 0],
      [2.7, -DEEP / 2 + 0.16, 0],
      [-WIDE / 2 + 0.17, -1, Math.PI / 2],
      [WIDE / 2 - 0.17, -1, -Math.PI / 2],
    ];
    kept.forEach(({ name, text }, index) => {
      const [u, v, turn] = frames[index] ?? [0, 0, 0];
      const [w, h] = [1.72, 1.2];
      const out = [Math.sin(turn) * 0.05, Math.cos(turn) * 0.05] as const;
      const at = local(u, 2.45, v);
      kit.box([w + 0.24, h + 0.24, 0.07], brass, at.x, at.y - h / 2 - 0.12, at.z, yaw + turn, 0.03);
      const front = local(u + out[0], 2.45, v + out[1]);
      const picture = new Sign(
        shared,
        w,
        h,
        ({ context }) => {
          context.save();
          paintings[index]?.(context, w, h);
          context.restore();
        },
        { clear: false, density: 240 },
      ).at(front.x, front.y, front.z, yaw + turn);
      const under = local(u + out[0] * 1.2, 1.36, v + out[1] * 1.2);
      const label = new Sign(
        shared,
        2.1,
        0.62,
        ({ context, width, write }: Pen) => {
          context.textAlign = "center";
          write(name, width / 2, 0.02, 0.16, { bold: true, color: "#ffe2b0", wide: 4 });
          write(text, width / 2, 0.24, 0.105, { color: "#f0cfc4", wide: 2 });
        },
        { density: 330 },
      ).at(under.x, under.y, under.z, yaw + turn);
      this.group.add(picture.mesh, label.mesh);
      const light = local(u + Math.sin(turn) * 0.7, 3.35, v + Math.cos(turn) * 0.7);
      this.glows.push({ at: light, strength: index === 1 ? 0.6 : 0.34, bare: true });
    });
    this.glows.push({ at: lamp.clone().setY(lamp.y + 0.3), strength: 0.5 });

    // Two curtains, which go to the sides when somebody comes.
    const cloth = skin(
      new MeshStandardMaterial({
        color: 0xa3181f,
        roughness: 0.82,
        emissive: 0x5a0c10,
        emissiveIntensity: 0.5,
        side: 2,
      }),
      shared,
    );
    const front = new Group();
    front.position.copy(local(0, 0.14, DEEP / 2 + 0.02));
    front.rotation.y = yaw;
    this.curtains = [-1, 1].map(() => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array((FOLDS + 1) * 2 * 3), 3));
      const index: number[] = [];
      for (let i = 0; i < FOLDS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
      geometry.setIndex(index);
      const mesh = new Mesh(geometry, cloth);
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      front.add(mesh);
      return mesh;
    });
    this.group.add(front);

    // Lanterns in the forest, for whoever looks closely.
    const paper = createGlow(shared, 0xff1206, 1.25);
    for (const [px, pz] of trail) {
      const ground = land.height(px, pz);
      kit.add(new CylinderGeometry(0.025, 0.035, 1.9, 6), dark, px, ground + 0.9, pz);
      const lantern = new Mesh(new SphereGeometry(0.17, 16, 12).scale(1, 1.2, 1), paper);
      lantern.position.set(px, ground + 1.98, pz);
      this.group.add(lantern);
      this.glows.push({ at: new Vector3(px, ground + 1.98, pz), strength: 0.36 });
    }
    kit.add(new BoxGeometry(0.1, 0.1, 0.1), brass, lamp.x, lamp.y - 0.4, lamp.z);
    kit.build(this.group);
    this.solids = kit.solids;
    this.things = [
      {
        id: "sofa",
        at: local(0.2, 1, 0.6),
        reach: 1.8,
        label: () => "Sit down for a moment",
        use: () => {
          const seat = local(0.2, 0, 0.75);
          host.walker.place(seat.x, seat.z, yaw);
          host.sit();
          host.say(lines.sit);
          host.open("room");
        },
      },
    ];
    this.hang();
  }

  /** The cloth in folds, from the middle to wherever it is now. */
  private hang() {
    const half = (WIDE - 3) / 2;
    this.curtains.forEach((curtain, which) => {
      const side = which ? 1 : -1;
      const at = curtain.geometry.getAttribute("position");
      const inner = 0.02 + this.open * (half - 0.45);
      for (let i = 0; i <= FOLDS; i++) {
        const t = i / FOLDS;
        const u = side * (inner + (half + 0.1 - inner) * t);
        const fold = Math.sin(t * FOLDS * 0.9 + which) * (0.06 + this.open * 0.1);
        const wind = Math.sin(this.time * 1.4 + t * 3) * 0.05 * (1 - t);
        at.setXYZ(i * 2, u, TALL - 0.5, fold);
        at.setXYZ(i * 2 + 1, u + side * this.open * 0.12 * (1 - t), 0.02, fold * 1.3 + wind);
      }
      at.needsUpdate = true;
      curtain.geometry.computeVertexNormals();
    });
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.time += delta;
    const { host } = this;
    const { walker } = host;
    const { x, z } = spots.room;
    const far = Math.hypot(walker.x - x, walker.z - z);
    const goal = far < 8.5 ? 1 : 0;
    if (goal && this.open < 0.02) host.sound?.happen("glide", 1, "grass");
    this.open += (goal - this.open) * Math.min(1, delta * 2.6);
    this.hang();
    const [dx, dz] = [walker.x - x, walker.z - z];
    const [c, s] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    const inside = Math.abs(dx * c - dz * s) < WIDE / 2 && Math.abs(dx * s + dz * c) < DEEP / 2 - 0.3;
    if (!inside || this.met) return;
    this.met = true;
    host.sound?.pass();
    host.say(...lines.hello);
    host.find("room");
  }
}
