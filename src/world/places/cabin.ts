import {
  BoxGeometry,
  type Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";
import portrait from "@/assets/portrait.webp";
import { skin } from "../air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";

/** What each arm of the signpost says, and where it points. */
const arms = [
  { to: { x: 22, z: 42 }, field: "Generative art", name: "zooid" },
  { to: spots.misbelief, field: "Security training", name: "Misbelief" },
  { to: spots.feint, field: "Agent oversight", name: "Feint" },
  { to: spots.vulnt, field: "Developer security", name: "Vulnt" },
  { to: spots.island, field: "Autonomous engineering", name: "Software Factory" },
  { to: spots.wakeful, field: "Reliability, databases, SRE", name: "Wakeful" },
  { to: spots.antipode, field: "Cloud and edge", name: "Antipode" },
  { to: spots.livery, field: "Design systems", name: "Livery" },
  { to: spots.arcade, field: "Game design", name: "Games" },
] as const;

export interface Coat {
  theme: string;
  coat: Color;
  lining: Color;
}

const HOME = { x: -8, z: 143, yaw: -0.5 };

/** Where Enrique lives in the valley: a photo, a mailbox, a signpost, and a rail with coats. */
export class Cabin implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];

  constructor(host: Host, materials: Materials, coats: readonly Coat[], wear: (coat: Coat) => void) {
    const { land, shared } = host;
    const y = spots.cabin.y;
    const { wood, stone, iron, dark, brass, pale } = materials;
    const kit = new Kit();
    const house = new Group();
    house.position.set(HOME.x, y, HOME.z);
    house.rotation.y = HOME.yaw;

    // Logs, one on the other, around a room of six by five meters.
    const inside = new Kit();
    const [wide, deep, tall] = [6.4, 5, 2.7];
    for (let i = 0; i < 10; i++) {
      const at = 0.3 + i * 0.27;
      for (const z of [-deep / 2, deep / 2])
        inside.add(new CylinderGeometry(0.15, 0.15, wide + 0.5, 9).rotateZ(Math.PI / 2), wood, 0, at, z);
      for (const x of [-wide / 2, wide / 2])
        inside.add(new CylinderGeometry(0.15, 0.15, deep + 0.5, 9).rotateX(Math.PI / 2), wood, x, at + 0.13, 0);
    }
    inside.box([wide + 1.2, 0.18, deep + 3], stone, 0, 0, -0.9);
    const gable = new Shape();
    gable
      .moveTo(-deep / 2 - 0.2, 0)
      .lineTo(deep / 2 + 0.2, 0)
      .lineTo(0, 1.75);
    for (const x of [-wide / 2, wide / 2])
      inside.add(new ShapeGeometry(gable).rotateY(x < 0 ? -Math.PI / 2 : Math.PI / 2), wood, x, tall + 0.12, 0);
    for (const side of [-1, 1])
      inside.add(new BoxGeometry(wide + 1.3, 0.14, 3.75), dark, 0, tall + 0.86, side * 1.52, 0, side * 0.585);
    inside.add(new BoxGeometry(wide + 1.3, 0.1, 1.9), dark, 0, tall + 0.02, -deep / 2 - 0.95, 0, -0.16);
    for (const x of [-3.2, -1.1, 1.1, 3.2]) inside.box([0.13, 2.5, 0.13], wood, x, 0.1, -deep / 2 - 1.75);
    inside.box([0.7, 2.2, 0.7], stone, 1.9, tall + 0.4, 1.1);
    inside.box([1.05, 2.1, 0.1], dark, 1.6, 0.18, -deep / 2 - 0.16);
    inside.add(new CylinderGeometry(0.03, 0.03, 0.12, 8).rotateX(Math.PI / 2), brass, 1.22, 1.15, -deep / 2 - 0.25);
    inside.box([1.6, 0.42, 0.42], wood, 0.05, 0.18, -deep / 2 - 0.55);
    inside.build(house);
    const window_ = createGlow(shared, 0xffa04a, 1.5);
    for (const [x, z, yaw] of [
      [-0.1, -deep / 2 - 0.17, Math.PI],
      [-wide / 2 - 0.18, 0, -Math.PI / 2],
      [wide / 2 + 0.18, 0.4, Math.PI / 2],
    ] as const) {
      const pane = new Mesh(new PlaneGeometry(1.15, 0.95), window_);
      pane.position.set(x, 1.65, z);
      pane.rotation.y = yaw;
      house.add(pane);
      const frame = new Kit();
      for (const at of [-0.6, 0, 0.6]) frame.add(new BoxGeometry(0.07, 1.08, 0.07), dark, at, 0, 0);
      for (const at of [-0.5, 0.5]) frame.add(new BoxGeometry(1.27, 0.07, 0.07), dark, 0, at, 0);
      const cross = new Group();
      frame.build(cross);
      cross.position.copy(pane.position);
      cross.rotation.y = yaw;
      house.add(cross);
    }
    // The photo hangs beside the window, under a light of its own.
    const photo = new TextureLoader().load(portrait);
    photo.colorSpace = SRGBColorSpace;
    const picture = new Mesh(
      new PlaneGeometry(1.09, 1.2),
      skin(new MeshBasicMaterial({ map: photo, color: 0xb8b0a4 }), shared),
    );
    picture.position.set(-1.95, 1.62, -deep / 2 - 0.21);
    picture.rotation.y = Math.PI;
    const frame = new Kit();
    frame.box([1.27, 1.38, 0.07], brass, -1.95, 0.93, -deep / 2 - 0.16);
    frame.build(house);
    house.add(picture);
    this.group.add(house);
    kit.solids.push({
      x: HOME.x,
      z: HOME.z,
      wide: wide / 2 + 0.2,
      deep: deep / 2 + 0.2,
      yaw: HOME.yaw,
      bottom: y,
      top: y + 4,
    });
    kit.solids.push({
      x: HOME.x,
      z: HOME.z,
      wide: wide / 2 + 0.6,
      deep: deep / 2 + 0.6,
      yaw: HOME.yaw,
      bottom: y - 1,
      top: y + 0.18,
    });
    const local = (x: number, up: number, z: number) => house.localToWorld(new Vector3(x, up, z));
    house.updateMatrixWorld(true);
    this.glows.push(
      { at: local(-0.8, 2.35, -deep / 2 - 1.2), strength: 0.8 },
      { at: local(-wide / 2 - 1, 1.7, 0), strength: 0.4 },
    );

    // The signpost, where the road leaves the hill.
    const post = { x: -4.2, z: 120 };
    const foot = land.height(post.x, post.z);
    kit.add(new CylinderGeometry(0.09, 0.13, 4.9, 8), wood, post.x, foot + 2.4, post.z);
    kit.add(new ConeGeometry(0.15, 0.2, 8), wood, post.x, foot + 4.95, post.z);
    kit.solids.push({ x: post.x, z: post.z, wide: 0.14, deep: 0, round: true, bottom: -99, top: 99 });
    arms.forEach(({ to, field, name }, index) => {
      const [dx, dz] = [to.x - post.x, to.z - post.z];
      const far = Math.round(Math.hypot(dx, dz));
      // Every board can be read from the hill, whichever way it points.
      const left = dx < 0;
      const turn = Math.atan2(-dz, dx) + (left ? Math.PI : 0);
      const up = foot + 4.6 - index * 0.47;
      const [c, s] = [Math.cos(turn), -Math.sin(turn)];
      const out = (left ? -1 : 1) * 1.16;
      kit.box([2.2, 0.42, 0.06], wood, post.x + c * out, up - 0.21, post.z + s * out, turn, 0.02);
      const sign = new Sign(shared, 2.1, 0.4, ({ write }) => {
        write(name, 0.08, 0.035, 0.145, { bold: true, color: "#fff3dc" });
        write(field, 0.08, 0.235, 0.098, { color: "#d9c8ae" });
        write(`${far} m`, 1.7, 0.055, 0.11, { mono: true, color: "#ffc27a" });
      });
      sign.at(post.x + c * out - s * 0.036, up, post.z + s * out + c * 0.036, turn);
      // The back says the same.
      const back = sign.mesh.clone();
      back.position.set(post.x + c * out + s * -0.036, up, post.z + s * out - c * 0.036);
      back.rotation.y = turn + Math.PI;
      this.group.add(sign.mesh, back);
    });

    // The mailbox stands beside the path. Its front looks to whoever comes from there.
    const mail = { x: 7.6, z: 131.4 };
    const ground = land.height(mail.x, mail.z);
    const to = Math.PI + 0.55;
    const front = (right: number, ahead: number) =>
      [
        mail.x + Math.cos(to) * right + Math.sin(to) * ahead,
        mail.z - Math.sin(to) * right + Math.cos(to) * ahead,
      ] as const;
    kit.add(new CylinderGeometry(0.5, 0.58, 0.24, 24), stone, mail.x, ground + 0.06, mail.z);
    kit.block([0.18, 1.1, 0.18], wood, mail.x, ground, mail.z, to);
    kit.block([0.62, 0.42, 1], pale, mail.x, ground + 1.08, mail.z, to, 0.04);
    kit.add(new CylinderGeometry(0.31, 0.31, 1, 28).rotateX(Math.PI / 2), pale, mail.x, ground + 1.49, mail.z, to);
    const [doorX, doorZ] = front(0, 0.5);
    kit.box([0.52, 0.52, 0.04], iron, doorX, ground + 1.13, doorZ, to, 0.02);
    kit.box([0.36, 0.05, 0.06], brass, doorX, ground + 1.45, doorZ, to, 0.02);
    const flag = new Mesh(new BoxGeometry(0.04, 0.5, 0.22), createGlow(shared, 0xff5a1f, 1.3));
    const [flagX, flagZ] = front(0.36, 0.1);
    flag.position.set(flagX, ground + 1.86, flagZ);
    flag.rotation.y = to;
    const [boardX, boardZ] = front(-1.5, 0);
    kit.block([0.12, 1.3, 0.12], wood, boardX, ground - 0.1, boardZ, to);
    kit.box([1.9, 0.86, 0.08], dark, boardX, ground + 1.1, boardZ, to);
    const [faceX, faceZ] = front(-1.5, 0.06);
    const words = new Sign(shared, 1.8, 0.8, ({ write }) => {
      write("Contact", 0.08, 0.06, 0.26, { bold: true, color: "#fff3dc" });
      write("Roles, projects and questions", 0.08, 0.47, 0.112, { color: "#d9c8ae" });
    }).at(faceX, ground + 1.52, faceZ, to);
    this.group.add(flag, words.mesh);
    const [lightX, lightZ] = front(-0.6, 1.1);
    this.glows.push({ at: new Vector3(lightX, ground + 2.5, lightZ), strength: 0.5 });

    // One rail, and a coat for every theme of Livery.
    const rail = { x: 7.6, z: 139.5 };
    const under = y;
    for (const side of [-1, 1]) kit.box([0.07, 1.95, 0.07], iron, rail.x, under, rail.z + side * 1.75);
    kit.add(new CylinderGeometry(0.03, 0.03, 3.6, 8).rotateX(Math.PI / 2), brass, rail.x, under + 1.92, rail.z);
    kit.solids.push({ x: rail.x, z: rail.z, wide: 0.2, deep: 1.8, bottom: under, top: under + 1.95 });
    const hangers = coats.map((coat, index) => {
      const at = new Vector3(rail.x, under + 1.86, rail.z - 1.3 + (index * 2.6) / Math.max(1, coats.length - 1));
      const hung = new Group();
      const cloth = skin(new MeshStandardMaterial({ color: coat.coat, roughness: 0.85 }), shared);
      const wool = skin(
        new MeshStandardMaterial({ color: coat.lining, emissive: coat.lining, emissiveIntensity: 0.35 }),
        shared,
      );
      const body = new Mesh(new CylinderGeometry(0.17, 0.27, 1.2, 14, 1).scale(1, 1, 0.42), cloth);
      body.position.y = -0.72;
      const scarf = new Mesh(new BoxGeometry(0.1, 0.8, 0.05), wool);
      scarf.position.set(-0.17, -0.52, 0);
      const hook = new Mesh(new CylinderGeometry(0.03, 0.17, 0.13, 12).scale(1, 1, 0.5), wool);
      hook.position.y = -0.08;
      hung.add(body, scarf, hook);
      hung.position.copy(at);
      hung.traverse((object) => {
        object.castShadow = true;
      });
      this.group.add(hung);
      return { coat, at };
    });
    this.glows.push({ at: new Vector3(rail.x - 1.1, under + 2.7, rail.z), strength: 0.4 });

    // The small tools have a workbench with a roof. It is open to the path in the north.
    const bench = { x: -0.5, z: 147.7 };
    const wall = bench.z + 0.62;
    kit.block([4.4, 0.1, 0.95], wood, bench.x, y + 0.86, bench.z);
    for (const side of [-1, 1]) {
      kit.box([0.12, 0.86, 0.8], wood, bench.x + side * 1.9, y, bench.z);
      kit.block([0.16, 3.1, 0.16], wood, bench.x + side * 2.25, y - 0.2, bench.z - 0.75);
      kit.block([0.16, 3.4, 0.16], wood, bench.x + side * 2.25, y - 0.2, wall);
    }
    kit.block([4.5, 3, 0.1], wood, bench.x, y, wall + 0.05);
    kit.add(new BoxGeometry(5.1, 0.12, 2.3), dark, bench.x, y + 3.06, bench.z - 0.1, 0, -0.14);
    kit.box([4.7, 0.62, 0.12], dark, bench.x, y + 2.32, bench.z - 0.86);
    const over = new Sign(shared, 4.4, 0.5, ({ context, width, write }) => {
      context.textAlign = "center";
      write("Open-source tools", width / 2, 0.04, 0.34, { bold: true, color: "#fff3dc" });
    }).at(bench.x, y + 2.62, bench.z - 0.93, Math.PI);
    this.group.add(over.mesh);
    // Two screens, and what is needed to repair something.
    (
      [
        ["upfirst", "Detects and fixes missing parts of a development setup"],
        ["agent-skills", "Reusable skills for coding agents"],
      ] as const
    ).forEach(([name, about], index) => {
      const x = bench.x + 1.05 - index * 2.1;
      kit.box([1.94, 1.06, 0.08], iron, x, y + 1.14, wall - 0.06);
      const screen = new Sign(
        shared,
        1.84,
        0.96,
        ({ context, width, height, write }) => {
          context.fillStyle = "#0a0f16";
          context.fillRect(0, 0, width, height);
          context.fillStyle = "#66c6ff";
          context.fillRect(0, 0, width, 0.03);
          write(name, 0.1, 0.12, 0.2, { mono: true, bold: true });
          write(about, 0.1, 0.44, 0.125, { color: "#b9c4d4", wide: 1.66 });
        },
        { clear: false },
      ).at(x, y + 1.67, wall - 0.11, Math.PI);
      this.group.add(screen.mesh);
    });
    kit.box([0.62, 0.26, 0.32], brass, bench.x - 1.5, y + 0.96, bench.z - 0.1, 0.2, 0.04);
    kit.add(
      new CylinderGeometry(0.02, 0.02, 0.5, 8).rotateZ(Math.PI / 2),
      iron,
      bench.x - 1.5,
      y + 1.3,
      bench.z - 0.1,
      0.2,
    );
    kit.box([0.6, 0.03, 0.4], iron, bench.x + 0.1, y + 0.96, bench.z - 0.1, -0.15);
    for (const [u, turn, long] of [
      [1.1, 0.5, 0.5],
      [1.45, -0.3, 0.42],
      [1.7, 0.15, 0.36],
    ] as const)
      kit.box([0.06, 0.04, long], iron, bench.x + u, y + 0.96, bench.z - 0.12, turn, 0.015);
    const lamp = new Mesh(new BoxGeometry(3.4, 0.05, 0.1), createGlow(shared, 0xffd9a0, 1.5));
    lamp.position.set(bench.x, y + 2.5, bench.z - 0.55);
    this.group.add(lamp);
    this.glows.push({ at: new Vector3(bench.x, y + 2.2, bench.z - 0.7), strength: 0.8 });
    kit.build(this.group);
    this.solids = kit.solids;

    this.things = [
      {
        id: "photo",
        at: local(-1.95, 1.4, -deep / 2 - 0.6),
        reach: 2.6,
        label: () => "About Enrique",
        use: () => host.open("cabin"),
      },
      {
        id: "mail",
        at: new Vector3(mail.x, ground + 1.2, mail.z),
        reach: 2.2,
        label: () => "Contact Enrique",
        use: () => host.open("contact"),
      },
      {
        id: "tools",
        at: new Vector3(bench.x, y + 1, bench.z),
        reach: 2.2,
        label: () => "Open-source tools",
        use: () => host.open("tools"),
      },
      ...hangers.map(({ coat, at }) => ({
        id: `coat-${coat.theme}`,
        at: at.clone().setY(under + 1.1),
        reach: 1.7,
        label: () => `Put on ${coat.theme[0]?.toUpperCase()}${coat.theme.slice(1)}`,
        use: () => wear(coat),
      })),
    ];
  }

  update() {}
}
