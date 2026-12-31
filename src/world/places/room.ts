import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { kept, room as lines } from "@/content/room";
import { skin } from "../air";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";

const [WIDE, DEEP, TALL] = [8.6, 6.6, 4.3];
const FOLDS = 52;
/** From the top of a curtain to its end, with a golden band above the hem. */
const ROWS = [
  { down: 0, gold: false },
  { down: 0.5, gold: false },
  { down: 0.899, gold: false },
  { down: 0.9, gold: true },
  { down: 0.945, gold: true },
  { down: 0.946, gold: false },
  { down: 1, gold: false },
] as const;

const bulb = new Color();

type Box = (
  size: readonly [number, number, number],
  material: MeshStandardMaterial,
  u: number,
  up: number,
  v: number,
) => void;
/** What the front is made with. `u` goes to the right, and `v` towards whoever comes. */
interface Front extends Record<"gold" | "dark" | "red" | "brass" | "wood", MeshStandardMaterial> {
  local: (u: number, up: number, v: number) => Vector3;
  add: (
    geometry: BufferGeometry,
    material: MeshStandardMaterial | MeshBasicMaterial,
    u: number,
    up: number,
    v: number,
  ) => void;
  box: Box;
  yaw: number;
}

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
  private bulbs: InstancedMesh | undefined;
  private star: Mesh | undefined;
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
    const gold = skin(
      new MeshStandardMaterial({
        color: 0xc99a52,
        roughness: 0.34,
        metalness: 0.55,
        emissive: 0x3d2408,
        emissiveIntensity: 0.6,
      }),
      shared,
    );
    const add = (
      geometry: BufferGeometry,
      material: MeshStandardMaterial | MeshBasicMaterial,
      u: number,
      up: number,
      v: number,
      turn = 0,
    ) => {
      const at = local(u, up, v);
      kit.add(geometry, material, at.x, at.y, at.z, yaw + turn);
    };
    // A floor in zigzags, and a deck in front of it.
    const zigzag = skin(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }), shared, {
      before: "",
      color: `
        vec2 from_ = inWorld.xz - vec2(${x.toFixed(2)}, ${z.toFixed(2)});
        vec2 tile = vec2(from_.x * ${c.toFixed(5)} - from_.y * ${s.toFixed(5)}, from_.x * ${s.toFixed(5)} + from_.y * ${c.toFixed(5)});
        float zig = fract(tile.y * 1.15 + abs(fract(tile.x * 0.9) - 0.5) * 0.62);
        float soft = fwidth(tile.y) * 1.6 + 0.005;
        float white_ = smoothstep(0.5 - soft, 0.5 + soft, zig) * (1.0 - smoothstep(1.0 - soft, 1.0, zig));
        diffuseColor.rgb = mix(vec3(0.030, 0.018, 0.018), vec3(0.50, 0.44, 0.36), white_);`,
    });
    box([WIDE, 0.14, DEEP], zigzag, 0, 0, 0);
    box([WIDE + 1.4, 0.13, 2.6], wood, 0, 0, DEEP / 2 + 1.3);
    box([WIDE + 1.7, 0.07, 3.1], dark, 0, -0.01, DEEP / 2 + 1.45);
    const carpet = skin(
      new MeshStandardMaterial({ color: 0x9c1a20, roughness: 0.95, emissive: 0x3a0608, emissiveIntensity: 0.6 }),
      shared,
    );
    box([2.5, 0.03, 4.4], carpet, 0, 0.13, DEEP / 2 + 1.35);
    for (const side of [-1, 1]) box([0.07, 0.034, 4.4], gold, side * 1.2, 0.13, DEEP / 2 + 1.35);
    this.facade({ local, add, box, yaw, gold, dark, red, brass, wood });
    box([WIDE, TALL, 0.2], red, 0, 0, -DEEP / 2);
    for (const side of [-1, 1]) {
      box([0.2, TALL, DEEP], red, (side * WIDE) / 2, 0, 0);
      box([1.5, TALL, 0.2], red, side * (WIDE / 2 - 0.75), 0, DEEP / 2);
      // Panels, as in a theatre.
      for (const v of [-1.9, 0.2]) box([0.06, 1.5, 1.6], red, side * (WIDE / 2 - 0.12), 0.3, v);
    }
    box([WIDE + 0.3, 0.55, 0.34], dark, 0, TALL - 0.5, DEEP / 2);
    // A bench where things are made, with screens that are still on.
    box([0.85, 0.08, 2.5], wood, WIDE / 2 - 0.56, 0.86, 1.55);
    for (const v of [0.45, 2.65]) box([0.7, 0.75, 0.1], dark, WIDE / 2 - 0.56, 0.12, v);
    [
      { v: 1.0, draw: "code" },
      { v: 2.05, draw: "phone" },
    ].forEach(({ v, draw }) => {
      box([0.07, 0.62, 0.92], dark, WIDE / 2 - 0.42, 1.06, v);
      box([0.24, 0.12, 0.2], dark, WIDE / 2 - 0.4, 0.94, v);
      const at = local(WIDE / 2 - 0.465, 1.37, v);
      const screen = new Sign(
        shared,
        0.84,
        0.54,
        ({ context, width, height }) => {
          context.fillStyle = "#0a1220";
          context.fillRect(0, 0, width, height);
          if (draw === "code") {
            for (let i = 0; i < 9; i++) {
              const inset = 0.05 + ([0, 1, 2, 2, 3, 2, 1, 1, 0][i] ?? 0) * 0.05;
              context.fillStyle = ["#7de3c3", "#66b8ff", "#e8b04b", "#d8dde6"][i % 4] ?? "";
              context.fillRect(inset, 0.05 + i * 0.05, 0.14 + ((i * 7) % 5) * 0.07, 0.022);
            }
            return;
          }
          context.fillStyle = "#66b8ff";
          for (let i = 0; i < 6; i++)
            context.fillRect(0.08 + i * 0.12, 0.44 - (0.08 + ((i * 5) % 4) * 0.08), 0.08, 0.08 + ((i * 5) % 4) * 0.08);
        },
        { clear: false, density: 300 },
      ).at(at.x, at.y, at.z, yaw - Math.PI / 2);
      this.group.add(screen.mesh);
    });
    this.glows.push({ at: local(WIDE / 2 - 1.1, 1.6, 1.5), strength: 0.2, bare: true });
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
        vertexColors: true,
        side: 2,
      }),
      shared,
    );
    const front = new Group();
    front.position.copy(local(0, 0.14, DEEP / 2 + 0.02));
    front.rotation.y = yaw;
    this.curtains = [-1, 1].map(() => {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array((FOLDS + 1) * ROWS.length * 3), 3));
      const index: number[] = [];
      const many = ROWS.length;
      const colors: number[] = [];
      for (let i = 0; i <= FOLDS; i++)
        ROWS.forEach(({ gold }, row) => {
          colors.push(...(gold ? [1.3, 3.2, 1.6] : [1, 1, 1]));
          if (i === FOLDS || row === many - 1) return;
          const at = i * many + row;
          index.push(at, at + 1, at + many, at + many, at + 1, at + many + 1);
        });
      geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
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

  /** The front of a small theatre: columns, posters, and a roof with a name in lights. */
  private facade({ local, add, box, yaw, gold, dark, red, brass, wood }: Front) {
    const { shared } = this.host;
    const front = DEEP / 2;
    // Boards on the outside, so that it isn't a box.
    for (let i = 0; i < 13; i++) {
      const v = -front + 0.25 + i * 0.505;
      for (const side of [-1, 1]) box([0.07, TALL - 0.1, 0.34], wood, side * (WIDE / 2 + 0.12), 0.05, v);
    }
    for (let i = 0; i < 17; i++) box([0.34, TALL - 0.1, 0.07], wood, -WIDE / 2 + 0.27 + i * 0.505, 0.05, -front - 0.12);
    for (const side of [-1, 1]) {
      box([0.36, 0.14, DEEP + 0.5], dark, side * (WIDE / 2 + 0.06), TALL - 0.06, 0);
      for (const u of [2.86, WIDE / 2 - 0.02]) {
        add(new CylinderGeometry(0.15, 0.17, TALL - 0.75, 20), gold, side * u, TALL / 2 - 0.2, front + 0.24);
        add(new CylinderGeometry(0.25, 0.25, 0.2, 20), gold, side * u, 0.24, front + 0.24);
        add(new CylinderGeometry(0.25, 0.18, 0.2, 20), gold, side * u, TALL - 0.6, front + 0.24);
      }
    }
    box([WIDE + 0.5, 0.14, 0.62], gold, 0, TALL - 0.5, front + 0.14);

    // The roof over the door, with the name on three sides.
    const [wide, high, deep] = [6.6, 1.15, 1.7];
    const base = TALL - 0.36;
    box([wide, high, deep], dark, 0, base, front + deep / 2 + 0.1);
    for (const up of [base - 0.04, base + high - 0.06])
      box([wide + 0.14, 0.1, deep + 0.14], gold, 0, up, front + deep / 2 + 0.1);
    const name = ({ context, width, height, write }: Pen, text: string, size: number) => {
      context.fillStyle = "#f4e6c8";
      context.fillRect(0, 0, width, height);
      context.textAlign = "center";
      write(text, width / 2, (height - size) / 2 - size * 0.16, size, { bold: true, color: "#6d0f14", wide: 9 });
    };
    const face = local(0, base + high / 2, front + deep + 0.115);
    const title = new Sign(shared, wide - 0.5, high - 0.36, (pen) => name(pen, "The Back Room", 0.58), {
      clear: false,
    });
    title.at(face.x, face.y, face.z, yaw);
    this.group.add(title.mesh);
    for (const side of [-1, 1]) {
      const at = local(side * (wide / 2 + 0.012), base + high / 2, front + deep / 2 + 0.1);
      const beside = new Sign(shared, deep - 0.4, high - 0.36, (pen) => name(pen, "Ideas", 0.42), { clear: false });
      beside.at(at.x, at.y, at.z, yaw + (side * Math.PI) / 2);
      this.group.add(beside.mesh);
    }
    // Steps up to a star.
    for (const [w, up, h] of [
      [5.2, base + high, 0.5],
      [3.5, base + high + 0.5, 0.45],
      [1.9, base + high + 0.95, 0.42],
    ] as const) {
      box([w, h, 0.5], red, 0, up, front + 0.5);
      box([w + 0.12, 0.08, 0.6], gold, 0, up + h - 0.04, front + 0.5);
    }
    const star = new Shape();
    for (let i = 0; i < 10; i++) {
      const out = i % 2 ? 0.17 : 0.42;
      const turn = (i / 10) * Math.PI * 2;
      star[i ? "lineTo" : "moveTo"](Math.sin(turn) * out, Math.cos(turn) * out);
    }
    this.star = new Mesh(
      new ExtrudeGeometry(star, { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045),
      createGlow(shared, 0xffc36b, 1.2),
    );
    this.star.position.copy(local(0, base + high + 1.95, front + 0.5));
    this.star.rotation.y = yaw;
    this.group.add(this.star);

    // Bulbs around the roof, which light up one after the other.
    const places: Vector3[] = [];
    for (const up of [base + 0.1, base + high - 0.1]) {
      for (let i = 0; i <= 26; i++)
        places.push(local(-wide / 2 + 0.1 + (i / 26) * (wide - 0.2), up, front + deep + 0.14));
      for (const side of [-1, 1])
        for (let i = 1; i < 7; i++) places.push(local(side * (wide / 2 + 0.04), up, front + 0.1 + (i / 7) * deep));
    }
    this.bulbs = new InstancedMesh(
      new SphereGeometry(0.05, 10, 8),
      skin(new MeshBasicMaterial(), shared),
      places.length,
    );
    places.forEach((at, index) => {
      this.bulbs?.setMatrixAt(index, new Matrix4().makeTranslation(at.x, at.y, at.z));
      this.bulbs?.setColorAt(index, new Color(1, 0.7, 0.35));
    });
    this.group.add(this.bulbs);
    // Lamps under the roof.
    const warm = createGlow(shared, 0xffd59a, 1.05);
    for (const u of [-2.1, 0, 2.1]) add(new CylinderGeometry(0.17, 0.17, 0.05, 20), warm, u, base - 0.06, front + 1.05);
    this.glows.push(
      { at: local(-1.6, base - 0.5, front + 1.5), strength: 0.6, bare: true },
      { at: local(1.6, base - 0.5, front + 1.5), strength: 0.6, bare: true },
    );

    // Cloth over the door, held up at five points.
    for (let i = 0; i < 5; i++) {
      const u = -2.16 + i * 1.08;
      const swag = new SphereGeometry(1, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      add(swag.clone().scale(0.6, 0.5, 0.13), red, u, TALL - 0.5, front + 0.13);
      add(
        new TorusGeometry(0.58, 0.028, 6, 26, Math.PI).rotateX(Math.PI).scale(1, 0.84, 1),
        gold,
        u,
        TALL - 0.5,
        front + 0.19,
      );
      add(new SphereGeometry(0.07, 12, 10), gold, u - 0.54, TALL - 0.5, front + 0.24);
    }

    // What is on, and what comes next.
    const posters = [
      { u: -3.56, head: "Now showing", text: "Apps, games and courses", ground: "#17324a", tone: "#ffcf7d" },
      { u: 3.56, head: "Coming soon", text: "The next idea", ground: "#3b1230", tone: "#ff9f8a" },
    ] as const;
    for (const { u, head, text, ground, tone } of posters) {
      box([1.02, 1.86, 0.08], gold, u, 0.98, front + 0.1);
      const at = local(u, 1.91, front + 0.16);
      const poster = new Sign(
        shared,
        0.9,
        1.74,
        ({ context, width, height, write }) => {
          context.fillStyle = ground;
          context.fillRect(0, 0, width, height);
          context.fillStyle = tone;
          if (u < 0) {
            for (let i = 0; i < 3; i++) {
              context.beginPath();
              context.roundRect(0.16 + i * 0.12, 0.72 - i * 0.14, 0.36, 0.5, 0.05);
              context.globalAlpha = 0.35 + i * 0.32;
              context.fill();
            }
            context.globalAlpha = 1;
          } else {
            // A door that is open a little.
            context.fillRect(0.26, 0.42, 0.38, 0.82);
            context.fillStyle = ground;
            context.beginPath();
            context.moveTo(0.26, 0.42);
            context.lineTo(0.52, 0.52);
            context.lineTo(0.52, 1.34);
            context.lineTo(0.26, 1.24);
            context.fill();
          }
          context.textAlign = "center";
          write(head, width / 2, 0.1, 0.115, { bold: true, color: tone, wide: 3 });
          write(text, width / 2, 1.36, 0.1, { color: "#f3ead6", wide: 0.8, bold: true });
        },
        { clear: false, density: 300 },
      ).at(at.x, at.y, at.z, yaw);
      this.group.add(poster.mesh);
    }
    // Ropes beside the carpet.
    for (const side of [-1, 1]) {
      const stands = [front + 0.9, front + 2.15, front + 3.35];
      for (const v of stands) {
        add(new CylinderGeometry(0.03, 0.03, 0.92, 12), brass, side * 1.55, 0.58, v);
        add(new CylinderGeometry(0.15, 0.17, 0.05, 20), brass, side * 1.55, 0.15, v);
        add(new SphereGeometry(0.06, 14, 10), gold, side * 1.55, 1.06, v);
      }
      stands.slice(1).forEach((v, index) => {
        const before = stands[index] ?? v;
        const half = (v - before) / 2;
        const rope = new TorusGeometry(half, 0.028, 8, 20, Math.PI)
          .rotateX(Math.PI)
          .scale(1, 0.42, 1)
          .rotateY(Math.PI / 2);
        add(rope, red, side * 1.55, 0.98, (v + before) / 2);
      });
    }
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
        const fold = Math.sin(t * 26 * 0.9 + which) * (0.06 + this.open * 0.1);
        const wind = Math.sin(this.time * 1.4 + t * 3) * 0.05 * (1 - t);
        const pulled = side * this.open * 0.12 * (1 - t);
        ROWS.forEach(({ down }, row) => {
          at.setXYZ(
            i * ROWS.length + row,
            u + pulled * down,
            (TALL - 0.5) * (1 - down) + 0.02,
            fold * (1 + 0.3 * down) + wind * down,
          );
        });
      }
      at.needsUpdate = true;
      curtain.geometry.computeVertexNormals();
    });
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.time += delta;
    if (this.star) this.star.rotation.y = this.yaw + Math.sin(this.time * 0.8) * 0.5;
    if (this.bulbs) {
      for (let i = 0; i < this.bulbs.count; i++) {
        const on = (i + Math.floor(this.time * 5)) % 3 ? 0.5 : 1.35;
        this.bulbs.setColorAt(i, bulb.setRGB(1, 0.72, 0.36).multiplyScalar(on));
      }
      if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
    }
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
