import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  type WebGLRenderer,
} from "three";
import { type Answer, toVector } from "@/scene/globe";
import { Planet } from "@/scene/planet";
import { finish, paint, skin } from "../air";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";

const RADIUS = 8;
const HIGH = 13.6;
/** Its axis leans towards the visitor, so that they look at the half where most people live. */
const LEAN = 0.5;
/** Seconds that the planet keeps still, so that somebody can watch their own request. */
const WATCH = 9;

/** What can be learned up here. Each of them has a stone on the terrace. */
const services = ["Workers", "D1", "R2", "KV", "Durable Objects", "Queues", "Firewall"] as const;

/** The visitor's side of the planet, as well as the clock of their computer knows it. */
const here = () => {
  const lon = Math.max(-179, Math.min(179, (-new Date().getTimezoneOffset() / 60) * 15));
  return { name: "you", lat: 38, lon };
};

/** The way around that is shorter. */
const nearestTurn = (from: number, to: number) => {
  const off = (to - from) % (Math.PI * 2);
  return off > Math.PI ? off - Math.PI * 2 : off < -Math.PI ? off + Math.PI * 2 : off;
};

/** Antipode's planet over the hill in the north, in the rings of an observatory. It can be seen from everywhere. */
export class Antipode implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  readonly planet: Planet;
  private readonly host: Host;
  private readonly board: Sign;
  private readonly rings: { ring: Group; speed: number }[] = [];
  private readonly lit: MeshBasicMaterial[];
  private readonly dome = new Group();
  private last: Answer | undefined;
  private far = 0;
  private near = 0;
  private nearName = "";
  private asked = false;
  private watch = 0;
  private goal = 0;
  private time = 0;

  constructor(host: Host, { stone, iron, brass, dark, pale }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.antipode;
    this.planet = new Planet(host.palette, RADIUS);
    this.planet.group.position.set(x, y + HIGH, z);
    // Europe and Africa look at whoever comes up the hill.
    this.planet.group.rotation.set(LEAN, -0.35, 0);
    this.planet.onAnswer = (answer) => {
      if (answer.from.name === "you") this.last = answer;
    };
    this.group.add(this.planet.group);

    const kit = new Kit();
    for (const [radius, top] of [
      [11.4, 0.2],
      [10.2, 0.4],
      [4.6, 0.6],
      [3.4, 0.8],
    ] as const) {
      kit.add(new CylinderGeometry(radius, radius + 0.12, 1.4, 96), radius < 5 ? dark : stone, x, y + top - 0.7, z);
      kit.solids.push({ x, z, wide: radius, deep: 0, round: true, bottom: y - 2, top: y + top });
    }
    const blue = createGlow(shared, 0x5fb4ff, 1.1);
    const warm = createGlow(shared, 0xffb765, 1.15);
    for (const [out, up, material] of [
      [10.02, 0.41, blue],
      [4.45, 0.61, blue],
      [3.25, 0.81, warm],
    ] as const) {
      const line = new Mesh(new TorusGeometry(out, 0.022, 6, 140).rotateX(Math.PI / 2), material);
      line.position.set(x, y + up, z);
      this.group.add(line);
    }
    // The degrees of a compass, set into the floor.
    for (let i = 0; i < 72; i++) {
      const turn = (i / 72) * Math.PI * 2;
      const long = i % 6 ? 0.22 : 0.6;
      const out = 9.72 - long / 2;
      kit.add(
        new BoxGeometry(0.035, 0.03, long),
        brass,
        x + Math.sin(turn) * out,
        y + 0.405,
        z + Math.cos(turn) * out,
        turn,
      );
    }

    // The stand of a globe, under a planet that floats.
    const gold = skin(
      new MeshStandardMaterial({
        color: 0xc69a56,
        roughness: 0.3,
        metalness: 0.62,
        emissive: 0x3d2308,
        emissiveIntensity: 0.55,
      }),
      shared,
    );
    const profile = [
      [0, 0],
      [2.1, 0],
      [2.1, 1.05],
      [1.7, 1.15],
      [0.8, 1.35],
      [0.52, 1.6],
      [0.44, 1.9],
      [0.6, 2.15],
      [0.6, 2.3],
      [0.42, 2.45],
      [0.5, 2.9],
      [0.95, 3.2],
      [1.0, 3.35],
      [0, 3.35],
    ].map(([out, up]) => new Vector2(out, up));
    kit.add(new LatheGeometry(profile, 48), gold, x, y - 0.1, z);
    kit.solids.push({ x, z, wide: 1.9, deep: 0, round: true, bottom: y, top: y + 4 });
    // The meridian stands still. It is held at its lowest point, and has a mark for every ten degrees.
    const meridian = new Kit();
    const flat = (out: number, thick: number, wide: number) =>
      new TorusGeometry(out, thick, 4, 160).rotateZ(Math.PI / 4).scale(1, 1, wide / thick);
    const marks = (kit_: Kit, out: number, every: number) => {
      const many = 360 / every;
      for (let i = 0; i < many; i++) {
        const turn = (i / many) * Math.PI * 2;
        const long = i % 3 ? 0.14 : 0.3;
        kit_.add(
          new BoxGeometry(0.035, long, 0.06),
          brass,
          Math.cos(turn) * (out - long / 2 - 0.12),
          Math.sin(turn) * (out - long / 2 - 0.12),
          0,
          0,
          0,
          turn - Math.PI / 2,
        );
      }
    };
    meridian.add(flat(10.35, 0.13, 0.3), gold);
    marks(meridian, 10.35, 5);
    const still = new Group();
    meridian.build(still);
    still.position.set(x, y + HIGH, z);
    this.group.add(still);
    // Two more rings turn around it, tilted like the planet itself.
    for (const [out, tilt, lean, speed] of [
      [9.75, 1.16, 0.0, 0.07],
      [11.1, 1.72, 0.42, -0.045],
    ] as const) {
      const ring = new Group();
      const parts = new Kit();
      parts.add(flat(out, 0.075, 0.2), gold);
      marks(parts, out, 10);
      parts.build(ring);
      const line = new Mesh(new TorusGeometry(out + 0.09, 0.018, 6, 180), blue);
      ring.add(line);
      // A small station on its way around.
      const station = new Mesh(new SphereGeometry(0.17, 20, 14), warm);
      station.position.set(out, 0, 0);
      ring.add(station);
      const holder = new Group();
      holder.rotation.set(tilt, 0, lean);
      holder.position.set(x, y + HIGH, z);
      holder.add(ring);
      this.group.add(holder);
      this.rings.push({ ring, speed });
    }
    for (const child of this.group.children)
      child.traverse((part) => {
        // The shadow of a planet would lie over half of the hill.
        if (part instanceof Mesh && part.parent !== this.group) part.castShadow = false;
      });

    // Light that holds the planet up.
    const beam = new Mesh(
      new CylinderGeometry(4.2, 0.9, 3.4, 48, 1, true).translate(0, 1.7, 0),
      paint(shared, {
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 spot;
          varying float facing;
          void main() {
            spot = uv;
            vec4 seen = modelViewMatrix * vec4(position, 1.0);
            facing = abs(dot(normalize(normalMatrix * normal), normalize(-seen.xyz)));
            gl_Position = projectionMatrix * seen;
          }`,
        fragmentShader: /* glsl */ `
          uniform float time;
          uniform float day;
          varying vec2 spot;
          varying float facing;
          void main() {
            float lines = 0.75 + 0.25 * sin(spot.y * 60.0 - time * 5.0);
            float strength = pow(1.0 - spot.y, 1.8) * pow(facing, 1.6) * lines * (1.0 - day * 0.75);
            gl_FragColor = vec4(vec3(0.24, 0.50, 1.0) * strength * 0.5, 1.0);
            ${finish}
          }`,
      }),
    );
    beam.position.set(x, y + 3.2, z);
    this.group.add(beam);

    // What can be learned here, in a half circle behind the desk.
    this.lit = services.map(() => createGlow(shared, 0x5fb4ff, 0.7));
    services.forEach((name, index) => {
      const turn = ((index - (services.length - 1) / 2) / services.length) * 4.5 + Math.PI;
      const at = new Vector3(x + Math.sin(turn) * 7.6, y + 0.4, z + Math.cos(turn) * 7.6);
      kit.add(new CylinderGeometry(0.42, 0.5, 1.15, 6), dark, at.x, at.y + 0.57, at.z, turn);
      kit.add(new CylinderGeometry(0.47, 0.47, 0.06, 6), gold, at.x, at.y + 1.17, at.z, turn);
      kit.solids.push({ x: at.x, z: at.z, wide: 0.5, deep: 0, round: true, bottom: y, top: at.y + 1.2 });
      const jewel = new Mesh(new OctahedronGeometry(0.24).scale(0.8, 1.2, 0.8), this.lit[index]);
      jewel.position.set(at.x, at.y + 1.45, at.z);
      jewel.rotation.y = turn;
      this.group.add(jewel);
      const sign = new Sign(
        shared,
        2.4,
        0.36,
        ({ context, width, write }) => {
          context.textAlign = "center";
          write(name, width / 2, 0, 0.25, { bold: true });
        },
        { sky: true },
      );
      sign.at(at.x, at.y + 2.0, at.z, turn + Math.PI);
      this.group.add(sign.mesh);
    });

    this.observatory(kit, x + 13.6, z - 3.2, { pale, dark, iron, gold, warm });

    // The desk looks up at the planet.
    const desk = { x: x + 0.4, z: z + 7.4 };
    kit.block([1.9, 0.95, 0.6], dark, desk.x, y + 0.4, desk.z, 0, 0.08);
    kit.add(new BoxGeometry(2.05, 0.06, 0.78), gold, desk.x, y + 1.4, desk.z, 0, 0.24);
    const screen = new Sign(
      shared,
      1.8,
      0.6,
      ({ context, width, height, write }) => {
        context.fillStyle = "#06101c";
        context.fillRect(0, 0, width, height);
        context.fillStyle = "#5fb4ff";
        context.beginPath();
        context.arc(0.3, height / 2, 0.14, 0, 7);
        context.fill();
        write("Ask for a page", 0.56, 0.1, 0.15, { bold: true });
        write("from where you are", 0.56, 0.32, 0.105, { color: "#9fc4e8" });
      },
      { clear: false, density: 260 },
    );
    screen.at(desk.x, y + 1.445, desk.z + 0.01, 0, -Math.PI / 2 + 0.24);
    this.group.add(screen.mesh);

    this.board = new Sign(shared, 4.6, 2.7, (pen) => this.draw(pen), { clear: false, density: 190 });
    const turned = -0.42;
    const front = { x: x + 5.4, z: z + 6.6 };
    this.board.at(front.x, y + 2.15, front.z, turned);
    kit.block(
      [4.78, 2.88, 0.14],
      iron,
      front.x - Math.sin(turned) * 0.09,
      y + 0.71,
      front.z - Math.cos(turned) * 0.09,
      turned,
      0.06,
    );
    kit.block([3.2, 0.34, 0.6], dark, front.x, y + 0.38, front.z, turned, 0.06);
    this.group.add(this.board.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      { at: new Vector3(x, y + 4.6, z + 2.4), strength: 0.7, bare: true },
      { at: new Vector3(x + 1, y + 3, z + 8.6), strength: 0.5, bare: true },
      { at: new Vector3(x + 11.4, y + 3.2, z + 0.4), strength: 0.6, bare: true },
    );

    this.things = [
      {
        id: "answers",
        at: new Vector3(desk.x, y + 1.4, desk.z),
        reach: 2.8,
        label: () =>
          !this.asked
            ? "Ask for a page from here"
            : this.planet.nearby
              ? "Let one place answer everybody"
              : "Let the nearest copy answer",
        use: () => this.press(),
      },
    ];
  }

  /** A small house with a dome that follows the planet. */
  private observatory(
    kit: Kit,
    x: number,
    z: number,
    {
      pale,
      dark,
      iron,
      gold,
      warm,
    }: Record<"pale" | "dark" | "iron" | "gold", MeshStandardMaterial> & {
      warm: MeshBasicMaterial;
    },
  ) {
    const y = Math.min(this.host.land.height(x, z), spots.antipode.y);
    const top = spots.antipode.y + 3.1;
    kit.add(new CylinderGeometry(2.7, 2.8, top - y + 1, 40), pale, x, (top + y - 1) / 2, z);
    kit.add(new CylinderGeometry(2.95, 2.95, 0.22, 40), dark, x, top, z);
    kit.solids.push({ x, z, wide: 2.9, deep: 0, round: true, bottom: y - 2, top: top + 2.4 });
    // A door and windows, with somebody still at work inside.
    const light = new Kit();
    const way = Math.atan2(spots.antipode.x - x, spots.antipode.z + 8 - z);
    for (const [turn, wide, tall, up] of [
      [way, 0.95, 1.9, 0.98],
      [way + 0.75, 0.5, 0.7, 1.7],
      [way - 0.75, 0.5, 0.7, 1.7],
      [way + 1.5, 0.5, 0.7, 1.7],
      [way - 1.5, 0.5, 0.7, 1.7],
    ] as const) {
      const at = [x + Math.sin(turn) * 2.72, spots.antipode.y + 0.3 + up, z + Math.cos(turn) * 2.72] as const;
      kit.add(new BoxGeometry(wide + 0.2, tall + 0.2, 0.2), iron, ...at, turn);
      light.add(new BoxGeometry(wide, tall, 0.24), warm, ...at, turn);
    }
    light.build(this.group);
    const parts = new Kit();
    // The slit is where the ball has no wall.
    const gap = 0.36;
    parts.add(new SphereGeometry(2.72, 40, 20, gap / 2 - Math.PI / 2, Math.PI * 2 - gap, 0, Math.PI / 2), pale);
    for (const side of [-1, 1])
      parts.add(new TorusGeometry(2.76, 0.06, 6, 30, Math.PI * 0.5).rotateY(-Math.PI / 2), gold, 0, 0, 0, side * 0.17);
    parts.add(new CylinderGeometry(0.34, 0.27, 3.4, 24).rotateX(Math.PI / 2 - 0.62), iron, 0, 1.25, 1.5);
    parts.add(new TorusGeometry(0.34, 0.05, 8, 28).rotateX(-0.62), gold, 0, 2.235, 2.88);
    const lens = new Mesh(
      new SphereGeometry(0.28, 20, 12).scale(1, 1, 0.3),
      createGlow(this.host.shared, 0x5fb4ff, 1.2),
    );
    lens.position.set(0, 2.23, 2.86);
    lens.rotation.x = -0.62;
    parts.build(this.dome);
    for (const part of this.dome.children)
      if (part instanceof Mesh && part.material === pale) part.material = this.twoSided(pale);
    this.dome.add(lens);
    this.dome.position.set(x, top + 0.1, z);
    this.dome.rotation.y = Math.atan2(spots.antipode.x - x, spots.antipode.z - z);
    this.group.add(this.dome);
  }

  private twoSided(material: MeshStandardMaterial) {
    const both = material.clone();
    both.side = DoubleSide;
    both.onBeforeCompile = material.onBeforeCompile;
    both.customProgramCacheKey = material.customProgramCacheKey;
    return both;
  }

  prepare(renderer: WebGLRenderer, wide?: number) {
    this.planet.prepare(renderer, wide);
  }

  private draw({ context, width, height, write }: Pen) {
    const { nearby } = this.planet;
    const quiet = "#93a1b5";
    context.fillStyle = "#060a10";
    context.fillRect(0, 0, width, height);
    write("Antipode", 0.26, 0.16, 0.36, { bold: true });
    write("Learn Cloudflare by running a small planet", 0.26, 0.6, 0.165, { color: "#c4d0e0" });
    context.fillStyle = "#1d2836";
    context.fillRect(0.26, 0.92, width - 0.52, 0.012);
    const rows = [
      { name: "One copy, in Chile", ms: this.far, color: "#ff9a4d", on: this.asked && !nearby },
      {
        name: this.near && this.last ? `Nearest copy, in ${this.nearName}` : "The nearest copy",
        ms: this.near,
        color: "#5fb4ff",
        on: this.asked && nearby,
      },
    ];
    const most = Math.max(this.far, 1);
    rows.forEach(({ name, ms, color, on }, index) => {
      const top = 1.06 + index * 0.72;
      write(name, 0.26, top, 0.165, { bold: on, color: on ? "#ffffff" : quiet });
      context.textAlign = "right";
      write(ms ? `${ms} ms` : "not asked yet", width - 0.26, top - 0.03, ms ? 0.24 : 0.165, {
        bold: !!ms,
        color: ms ? color : quiet,
      });
      context.textAlign = "left";
      context.fillStyle = "#121b27";
      context.beginPath();
      context.roundRect(0.26, top + 0.33, width - 0.52, 0.13, 0.065);
      context.fill();
      if (!ms) return;
      context.fillStyle = color;
      context.beginPath();
      context.roundRect(0.26, top + 0.33, Math.max(0.13, ((width - 0.52) * ms) / most), 0.13, 0.065);
      context.fill();
    });
  }

  /** The first press asks, and every one after it moves the answers. */
  press() {
    const { planet, host } = this;
    if (this.asked) {
      planet.nearby = !planet.nearby;
      planet.clear();
    }
    planet.ask(here(), 0.0085);
    const { last } = this;
    if (!last) return;
    const ms = Math.round(last.ms);
    // Both ends come around to the front.
    const middle = new Vector3(...toVector(last.from)).add(new Vector3(...toVector(last.to)));
    this.goal = -Math.atan2(middle.x, middle.z) + 0.08;
    this.watch = WATCH;
    host.sound?.ask();
    if (planet.nearby) {
      this.near = ms;
      this.nearName = last.to.name;
      host.note(
        "asked",
        `You brought an answer from ${this.far} milliseconds down to ${ms}, for somebody on the other side.`,
      );
      host.say(
        `${ms} milliseconds. The same page, from a copy in ${last.to.name}. Everybody up there just got it too.`,
      );
    } else {
      this.far = ms;
      if (!this.asked)
        host.say(
          `${ms} milliseconds until the page was here. The only copy is in Chile, and light doesn’t hurry for anybody.`,
        );
    }
    this.asked = true;
    this.board.write();
  }

  update(delta: number, near: boolean) {
    const { planet, host } = this;
    const { bright } = host.shared;
    this.time += delta;
    this.watch -= delta;
    const { rotation } = planet.group;
    if (this.watch > 0) rotation.y += nearestTurn(rotation.y, this.goal) * Math.min(1, delta * 1.8);
    else rotation.y += delta * 0.03;
    // Its sun stands to the left, so that a part of it is always asleep. At noon it comes to the front.
    planet.sunlight.set(-0.86 + bright.value * 0.42, 0.36 + bright.value * 0.1, 0.42 + bright.value * 0.6).normalize();
    planet.day.value = bright.value;
    planet.update(delta, near ? 1 : 0.6);
    for (const { ring, speed } of this.rings) ring.rotation.z += delta * speed;
    if (!near) return;
    // One stone after the other, like something that passes through all of them.
    this.lit.forEach((material, index) => {
      const beat = Math.max(0, Math.sin(this.time * 1.5 - index * 0.62)) ** 8;
      material.color.setRGB(0.2 + beat * 0.5, 0.45 + beat * 0.6, 0.95 + beat * 0.6).multiplyScalar(0.6 + beat * 0.6);
    });
  }
}
