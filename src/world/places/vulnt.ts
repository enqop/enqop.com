import {
  AdditiveBlending,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  type MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { count, type Finding, type Repo, repos } from "@/content/vulnt";
import { finish, paint } from "../air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";
import { turnTo } from "../walker";

const HIGH = 16.5;
const LONG = 62;
/** Towards the road. */
const ROAD = Math.atan2(-14, -14);
const LAZY = 0.42;
const EAGER = 1.35;

const look: Record<Finding | "dark", { color: number; strength: number; ink: string }> = {
  dark: { color: 0x3c4654, strength: 0.5, ink: "#9aa5b5" },
  fine: { color: 0x59d99a, strength: 1.1, ink: "#8fe3ba" },
  ready: { color: 0xff3a24, strength: 1.9, ink: "#ff9d90" },
  blocked: { color: 0xff9a3a, strength: 1.6, ink: "#ffc27a" },
  person: { color: 0xff3a24, strength: 1.9, ink: "#ff9d90" },
  unknown: { color: 0xb8c2d0, strength: 1, ink: "#d5dbe5" },
};

interface House {
  repo: Repo;
  turn: number;
  glow: MeshBasicMaterial;
  mast: Mesh;
  sign: Sign;
  now: Finding | "dark";
}

/** A lighthouse over a street of repositories. Its light finds what is broken, also in the one that everybody forgot. */
export class Vulnt implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly houses: House[];
  private readonly beam = new Group();
  private readonly board: Sign;
  private angle = 0;
  private state: "idle" | "scan" | "found" | "merge" | "done" = "idle";
  private left = 0;
  private pause = 0;
  private time = 0;

  constructor(host: Host, { stone, dark, pale, iron, brass }: Materials) {
    this.host = host;
    const { shared, land } = host;
    const { x, y, z } = spots.vulnt;
    const kit = new Kit();
    // The tower.
    kit.add(new CylinderGeometry(5.2, 5.6, 0.8, 48), stone, x, y - 0.1, z);
    kit.solids.push({ x, z, wide: 5.2, deep: 0, round: true, bottom: y - 1, top: y + 0.3 });
    kit.add(new CylinderGeometry(1.65, 2.7, HIGH - 2.6, 40), pale, x, y + (HIGH - 2.6) / 2, z);
    kit.solids.push({ x, z, wide: 2.6, deep: 0, round: true, bottom: y, top: y + HIGH - 2.2 });
    for (const up of [0.28, 0.62])
      kit.add(new CylinderGeometry(2.72 - up * 1.05 - 0.08, 2.72 - up * 1.05 + 0.12, 2, 40), dark, x, y + HIGH * up, z);
    kit.add(new CylinderGeometry(2.5, 2.1, 0.4, 40), iron, x, y + HIGH - 2.5, z);
    kit.add(new TorusGeometry(2.42, 0.045, 8, 48).rotateX(Math.PI / 2), brass, x, y + HIGH - 1.4, z);
    for (let i = 0; i < 12; i++) {
      const turn = (i / 12) * Math.PI * 2;
      kit.box([0.05, 1, 0.05], iron, x + Math.sin(turn) * 2.42, y + HIGH - 2.35, z + Math.cos(turn) * 2.42);
      if (i % 2) kit.box([0.08, 2.5, 0.08], iron, x + Math.sin(turn) * 1.5, y + HIGH - 2.3, z + Math.cos(turn) * 1.5);
    }
    kit.add(new ConeGeometry(2.05, 1.7, 40), dark, x, y + HIGH + 1.05, z);
    kit.add(new SphereGeometry(0.2, 14, 10), brass, x, y + HIGH + 1.95, z);
    const lamp = new Mesh(new SphereGeometry(0.62, 24, 16), createGlow(shared, 0xf4fbff, 3));
    lamp.position.set(x, y + HIGH - 1, z);

    // Two rays, from the lamp to the ground far away.
    const ray = new ConeGeometry(4.6, LONG, 40, 1, true).translate(0, -LONG / 2, 0).rotateX(Math.PI / 2);
    const light = paint(shared, {
      vertexShader: /* glsl */ `
        varying float far;
        varying vec3 side;
        varying vec3 inView;
        void main() {
          far = -position.z / ${LONG.toFixed(1)};
          vec4 seen = modelViewMatrix * vec4(position, 1.0);
          inView = seen.xyz;
          side = normalMatrix * normal;
          gl_Position = projectionMatrix * seen;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float bright;
        varying float far;
        varying vec3 side;
        varying vec3 inView;
        void main() {
          float facing = pow(abs(dot(normalize(side), normalize(inView))), 2.2);
          float share = facing * pow(1.0 - far, 1.7) * 0.42 * smoothstep(0.5, 9.0, length(inView));
          gl_FragColor = vec4(vec3(0.72, 0.9, 1.0) * share * (1.0 - bright * 0.8), 1.0);
          ${finish}
        }
      `,
      transparent: true,
      depthWrite: false,
      side: 2,
      blending: AdditiveBlending,
    });
    this.beam.position.copy(lamp.position);
    for (const way of [0, Math.PI]) {
      const cone = new Mesh(ray, light);
      cone.rotation.set(-0.19, way, 0, "YXZ");
      this.beam.add(cone);
    }
    this.group.add(lamp, this.beam);

    // The houses stand around it, and leave room for the road.
    const street = repos.length - 1;
    let next = 0;
    this.houses = repos.map((repo, index) => {
      const lost = repo.name === "the-one-you-forgot";
      const turn = lost ? ROAD + 2.62 : ROAD + 0.62 + (next / (street - 1)) * (Math.PI * 2 - 1.24);
      const out = lost ? 47 : 16.5 + (next % 2) * 6.6;
      if (!lost) next++;
      const [px, pz] = [x + Math.sin(turn) * out, z - Math.cos(turn) * out];
      const ground = land.height(px, pz) - 0.2;
      const facing = Math.atan2(x - px, z - pz);
      const tall = 3.1 + ((index * 1.7) % 2.4);
      const [c, s] = [Math.cos(facing), Math.sin(facing)];
      const local = (u: number, v: number) => [px + u * c + v * s, pz - u * s + v * c] as const;
      kit.block([3.5, tall, 2.7], index % 3 ? dark : stone, px, ground, pz, facing, 0.09);
      kit.box([3.8, 0.18, 3], iron, px, ground + tall, pz, facing, 0.05);
      const glow = createGlow(shared, look.dark.color, look.dark.strength);
      for (let row = 0; row < Math.floor((tall - 1.2) / 0.72); row++)
        for (let column = 0; column < 4; column++) {
          if ((row * 3 + column * 5 + index) % 7 === 0) continue;
          const [wx, wz] = local(-1.14 + column * 0.76, 1.37);
          const window_ = new Mesh(new BoxGeometry(0.44, 0.3, 0.05), glow);
          window_.position.set(wx, ground + 1.45 + row * 0.72, wz);
          window_.rotation.y = facing;
          this.group.add(window_);
        }
      const mast = new Mesh(new CylinderGeometry(0.06, 0.06, 11, 8), glow);
      mast.position.set(px, ground + tall + 5.6, pz);
      mast.visible = false;
      // Written by the sign, which is there before the house is.
      const found: { now: House["now"] } = { now: "dark" };
      const sign = new Sign(
        shared,
        3.6,
        0.98,
        ({ context, width, write }) => {
          const { now } = found;
          context.textAlign = "center";
          write(repo.name, width / 2, 0.04, 0.3, { mono: true, wide: 5, color: look[now].ink });
          if (now !== "dark" && now !== "fine" && repo.what)
            write(repo.what, width / 2, 0.48, 0.19, { wide: 3.4, color: "#d5dbe5" });
        },
        { density: 150 },
      );
      const [sx, sz] = local(0, 1.6);
      sign.at(sx, ground + tall + 1.2, sz, facing);
      sign.mesh.scale.setScalar(1.6);
      this.group.add(mast, sign.mesh);
      return Object.assign(found, { repo, turn, glow, mast, sign });
    });

    const front = new Vector3(x + Math.sin(ROAD) * 7.2, y, z - Math.cos(ROAD) * 7.2);
    this.board = new Sign(
      shared,
      5.4,
      2.7,
      ({ context, width, height, write }) => {
        const { state } = this;
        context.fillStyle = "#06080b";
        context.fillRect(0, 0, width, height);
        context.fillStyle = state === "done" ? "#59d99a" : state === "found" ? "#ff4a36" : "#8fd8ff";
        context.fillRect(0, 0, 0.06, height);
        const line = (text: string, down: number, color?: string) =>
          write(text, 0.3, down, 0.215, { mono: true, wide: 6, ...(color && { color }) });
        const scanned = this.houses.filter(({ now }) => now !== "dark").length;
        if (state === "idle") {
          write("Every repository you own", 0.3, 0.3, 0.32, { bold: true });
          write("One command looks at all of them. Nothing leaves your computer.", 0.3, 0.95, 0.24, {
            color: "#c3ccda",
            wide: 4.7,
          });
          line("$ vulnt", 1.95, "#8fd8ff");
          return;
        }
        write(state === "done" ? "Merged" : `${scanned} of ${repos.length} scanned`, 0.3, 0.26, 0.32, { bold: true });
        if (state === "scan") return;
        const merged = state === "done";
        line(`${count("ready")} ${merged ? "fixed" : "ready to merge"}`, 0.86, merged ? "#8fe3ba" : "#ff9d90");
        line(`${count("blocked")} blocked: the fix breaks the tests`, 1.22, "#ffc27a");
        line(`${count("person")} needs you: a leaked key`, 1.58, "#ff9d90");
        line(`${count("unknown")} not checked, and it says so`, 1.94, "#d5dbe5");
      },
      { clear: false, density: 190 },
    );
    this.board.at(front.x - Math.sin(ROAD) * 0.4, y + 3.35, front.z + Math.cos(ROAD) * 0.4, Math.PI - ROAD);
    for (const side of [-1, 1])
      kit.block(
        [0.12, 4.75, 0.12],
        iron,
        front.x + Math.cos(ROAD) * 2.75 * side,
        y,
        front.z + Math.sin(ROAD) * 2.75 * side,
      );
    this.group.add(this.board.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      {
        at: new Vector3(front.x + Math.sin(ROAD) * 2.5, y + 4.6, front.z - Math.cos(ROAD) * 2.5),
        strength: 1,
        bare: true,
      },
      { at: new Vector3(x + 9, y + 4.2, z - 6), strength: 0.7, bare: true },
      { at: new Vector3(x - 6, y + 4.2, z - 10), strength: 0.7, bare: true },
    );
    this.things = [
      {
        id: "scan",
        at: new Vector3(front.x + Math.sin(ROAD) * 1.6, y + 1, front.z - Math.cos(ROAD) * 1.6),
        reach: 4.2,
        label: () =>
          this.state === "idle" ? "Scan every repository" : this.state === "found" ? "Merge what is ready" : undefined,
        use: () => this.use(),
      },
    ];
  }

  private use() {
    const { host } = this;
    host.act("point");
    if (this.state === "idle") {
      this.state = "scan";
      this.left = Math.PI * 2 + 0.2;
      host.sound?.sweep();
      host.say("There it goes. Every repository gets the light once, also the ones you don’t think about any more.");
    } else {
      this.state = "merge";
      this.pause = 0;
      host.sound?.tick(true);
    }
    this.board.write();
  }

  private show(house: House, finding: Finding) {
    house.now = finding;
    const { color, strength } = look[finding];
    house.glow.color.setHex(color).multiplyScalar(strength);
    house.mast.visible = finding !== "fine";
    house.sign.write();
  }

  private scan(delta: number) {
    const { host, houses } = this;
    this.left -= EAGER * delta;
    let found = false;
    for (const house of houses) {
      if (house.now !== "dark") continue;
      // The beam has two ends, and only the first one counts.
      if (Math.abs(turnTo(this.angle, house.turn)) > EAGER * delta + 0.03 && this.left > 0) continue;
      this.show(house, house.repo.finding);
      host.sound?.tick(house.repo.finding === "fine");
      found = true;
    }
    if (found) this.board.write();
    if (this.left > 0 || houses.some(({ now }) => now === "dark")) return;
    this.state = "found";
    this.board.write();
    host.sound?.ask();
    host.say(
      `${repos.length - count("fine")} of them are not fine. One is far behind the street: you forgot that you ever made it.`,
      `${count("ready")} have a fix that was merged in a copy, and tested. Those can go.`,
    );
  }

  private merge(delta: number) {
    this.pause -= delta;
    if (this.pause > 0) return;
    this.pause = 0.42;
    const { host } = this;
    const house = this.houses.find(({ now }) => now === "ready");
    if (house) {
      this.show(house, "fine");
      host.sound?.tick(true);
      return;
    }
    this.state = "done";
    this.board.write();
    host.sound?.mend();
    host.act("cheer");
    host.note("scan", "You looked at what was already broken, before you looked at anything new.");
    host.say("Done. One is still blocked, and one key needs a person. It doesn’t pretend that it could do those.");
    host.pass("vulnt");
  }

  update(delta: number, near: boolean) {
    this.time += delta;
    const eager = this.state === "scan";
    this.angle = (this.angle + (eager ? EAGER : LAZY) * delta) % (Math.PI * 2);
    this.beam.rotation.y = -this.angle;
    if (eager) this.scan(delta);
    if (this.state === "merge") this.merge(delta);
    if (!near) return;
    for (const { now, mast } of this.houses)
      if (now === "ready" || now === "person") mast.scale.x = mast.scale.z = 1 + 0.5 * Math.sin(this.time * 5);
  }
}
