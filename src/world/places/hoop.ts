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
  TorusGeometry,
  Vector3,
} from "three";
import { skin } from "../air";
import { createGlow, type Kit, type Materials } from "../kit";
import type { Host, Thing } from "../thing";

/** The ring hangs a little lower than the real one, and so is whoever throws. */
const HIGH = 2.75;
const RING = 0.29;
const BALL = 0.15;
const WEIGHT = 12.5;

/** A ball and a ring. A throw goes in when it leaves the hands at the top of a jump, as with a real one. */
export class Hoop {
  readonly group = new Group();
  readonly things: Thing[];
  private readonly host: Host;
  private readonly ring: Vector3;
  private readonly floor: number;
  private readonly rack: Vector3;
  private readonly ball: Mesh;
  private readonly at = new Vector3();
  private readonly speed = new Vector3();
  private readonly net: LineSegments;
  private readonly last = new Vector3();
  private state: "rest" | "held" | "air" = "rest";
  private time = 0;
  private shaken = 0;
  private hits = 0;
  private missed = 0;
  private counted = false;

  /** `x` and `z` are under the ring, which looks to the west. */
  constructor(host: Host, x: number, y: number, z: number, kit: Kit, { iron, dark, pale }: Materials) {
    this.host = host;
    this.floor = y + 0.06;
    this.ring = new Vector3(x, y + HIGH, z);
    this.rack = new Vector3(x - 5.2, this.floor + BALL, z + 1.6);
    kit.block([0.2, 3.5, 0.2], iron, x + 1.5, y - 0.2, z);
    kit.add(new BoxGeometry(1.2, 0.12, 0.12), iron, x + 0.95, y + 3.1, z);
    kit.box([0.06, 1.05, 1.8], pale, x + 0.36, y + HIGH - 0.12, z);
    for (const [size, up, side] of [
      [[0.02, 0.05, 0.6], 0.55, 0],
      [[0.02, 0.05, 0.6], 0.12, 0],
      [[0.02, 0.45, 0.05], 0.12, 0.29],
      [[0.02, 0.45, 0.05], 0.12, -0.29],
    ] as const)
      kit.box(size, dark, x + 0.32, y + HIGH + up, z + side, 0, 0.005);
    const rim = new Mesh(
      new TorusGeometry(RING, 0.02, 8, 36).rotateX(Math.PI / 2),
      createGlow(host.shared, 0xff6a2a, 1.5),
    );
    rim.position.copy(this.ring);
    // Lines on the floor: the throw, and the edge.
    const line = createGlow(host.shared, 0xdfe6f2, 0.55);
    for (const [w, d, u, v] of [
      [0.06, 3.4, -4.3, 0],
      [4.3, 0.06, -2.15, 1.7],
      [4.3, 0.06, -2.15, -1.7],
      [0.06, 9, -9.4, 0],
      [10.4, 0.06, -4.2, 4.5],
      [10.4, 0.06, -4.2, -4.5],
      [0.06, 9, 1, 0],
    ] as const) {
      const mark = new Mesh(new BoxGeometry(w, 0.012, d), line);
      mark.position.set(x + u, this.floor + 0.004, z + v);
      this.group.add(mark);
    }

    const threads: number[] = [];
    const [many, rows] = [12, 4];
    const knot = (i: number, row: number) => {
      const turn = ((i + (row % 2) / 2) / many) * Math.PI * 2;
      const out = RING * (1 - row * 0.13);
      return [Math.sin(turn) * out, -row * 0.11, Math.cos(turn) * out];
    };
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < many; i++) {
        const back = row % 2 ? 1 : -1;
        threads.push(...knot(i, row), ...knot(i, row + 1), ...knot(i, row), ...knot(i + back, row + 1));
      }
    const woven = new BufferGeometry();
    woven.setAttribute("position", new Float32BufferAttribute(threads, 3));
    this.net = new LineSegments(woven, skin(new LineBasicMaterial({ color: 0xaab4c2 }), host.shared));
    this.net.position.copy(this.ring);

    const leather = skin(new MeshStandardMaterial({ color: 0xc8632a, roughness: 0.75 }), host.shared);
    this.ball = new Mesh(new SphereGeometry(BALL, 24, 16), leather);
    const seam = skin(new MeshStandardMaterial({ color: 0x1c1512, roughness: 0.9 }), host.shared);
    for (const turn of [0, Math.PI / 2]) {
      const line_ = new Mesh(new TorusGeometry(BALL, 0.005, 6, 30), seam);
      line_.rotation.y = turn;
      this.ball.add(line_);
    }
    this.ball.castShadow = true;
    this.at.copy(this.rack);
    kit.add(new CylinderGeometry(0.17, 0.2, 0.05, 20), iron, this.rack.x, y + 0.06, this.rack.z);
    this.group.add(rim, this.net, this.ball);
    this.things = [
      {
        id: "ball",
        at: this.at,
        reach: 1.7,
        label: () => (this.state === "held" ? "Throw" : this.state === "rest" ? "Pick up the ball" : undefined),
        use: () => (this.state === "held" ? this.shoot() : this.take()),
      },
    ];
  }

  private take() {
    this.state = "held";
    this.time = 0;
    this.host.act("press");
    this.host.sound?.bounce(0.4);
  }

  private shoot() {
    const { host, at, ring, speed } = this;
    const { walker } = host;
    const from = new Vector3(
      walker.x - Math.sin(walker.heading) * 0.2,
      walker.y + 1.42,
      walker.z - Math.cos(walker.heading) * 0.2,
    );
    const [dx, dz] = [ring.x - from.x, ring.z - from.z];
    const far = Math.hypot(dx, dz);
    walker.heading = Math.atan2(-dx, -dz);
    // Best at the top of a jump. From the floor it falls short, and on the way up or down it goes too far.
    const top = walker.grounded ? -1 : Math.abs(walker.vy);
    const off = far > 16 ? 0.3 : top < 0 ? -0.13 : top < 2.6 ? 0 : 0.07 + (top - 2.6) * 0.015;
    const reach = far * (1 + off);
    // High enough to come down through the ring.
    const rise = ring.y - from.y;
    const tall = Math.max(1.1, 0.7 + far * 0.24) + Math.max(0, rise);
    const up = Math.sqrt(2 * WEIGHT * tall);
    const seconds = up / WEIGHT + Math.sqrt((2 * (tall - rise)) / WEIGHT);
    speed.set((dx / far) * (reach / seconds), up, (dz / far) * (reach / seconds));
    at.copy(from);
    this.last.copy(at);
    this.state = "air";
    this.time = 0;
    this.counted = false;
    host.act("shoot");
    host.sound?.happen("jump", 0.4, "stone");
  }

  private fly(delta: number) {
    const { at, last, speed, ring, floor, host } = this;
    speed.y -= WEIGHT * delta;
    at.addScaledVector(speed, delta);
    // Through the ring, or against it.
    if (last.y >= ring.y && at.y < ring.y) {
      const off = Math.hypot(at.x - ring.x, at.z - ring.z);
      if (off < RING - 0.05) {
        this.score();
        speed.x *= 0.25;
        speed.z *= 0.25;
      } else if (off < RING + BALL) {
        const [nx, nz] = [(at.x - ring.x) / off, (at.z - ring.z) / off];
        speed.set(nx * 1.7, 2.6, nz * 1.7);
        at.y = ring.y + 0.02;
        host.sound?.clack(0.35);
      }
    }
    if (
      at.x + BALL > ring.x + 0.33 &&
      last.x + BALL <= ring.x + 0.33 &&
      Math.abs(at.z - ring.z) < 0.95 &&
      Math.abs(at.y - ring.y - 0.4) < 0.65
    ) {
      speed.x *= -0.5;
      at.x = ring.x + 0.33 - BALL;
      host.sound?.bounce(0.5);
    }
    const ground = Math.max(floor, host.land.height(at.x, at.z)) + BALL;
    if (at.y < ground) {
      at.y = ground;
      if (speed.y < -0.9) host.sound?.bounce(Math.min(1, -speed.y / 9));
      speed.y = speed.y < -0.9 ? -speed.y * 0.66 : 0;
      speed.x *= 0.8;
      speed.z *= 0.8;
    }
    last.copy(at);
    if (this.time > 1.6 && Math.hypot(speed.x, speed.z) < 1.4 && at.y < ground + 0.6) {
      this.state = "rest";
      if (!this.counted) this.miss();
    }
    if (Math.hypot(at.x - this.rack.x, at.z - this.rack.z) > 22 || this.time > 7) {
      at.copy(this.rack);
      speed.set(0, 0, 0);
      this.state = "rest";
    }
  }

  private miss() {
    this.missed++;
    if (this.missed === 1 && !this.hits) this.host.say("Close. Jump first, and let go when you are at the top.");
  }

  private score() {
    const { host } = this;
    this.counted = true;
    this.hits++;
    this.shaken = 1;
    host.sound?.swish();
    host.act("cheer");
    if (this.hits === 1) {
      host.say("Nothing but net. Enrique plays, too. The wind is easier in here.");
      host.note("hoop", "You threw a ball until it went in.");
      host.find("hoop");
    } else if (this.hits === 5) host.say("Five. You know that there is a whole portfolio out there?");
  }

  update(delta: number) {
    this.time += delta;
    const { ball, at, host, net } = this;
    const { walker } = host;
    this.shaken = Math.max(0, this.shaken - delta * 1.6);
    net.scale.set(1 - this.shaken * 0.2, 1 + Math.sin(this.shaken * 14) * 0.35 * this.shaken, 1 - this.shaken * 0.2);
    if (this.state === "held") {
      const [s, c] = [Math.sin(walker.heading), Math.cos(walker.heading)];
      const beat = Math.abs(Math.sin(this.time * 5.4));
      const down = walker.grounded ? 0.18 + beat * 0.6 : 0.95;
      if (walker.grounded && beat < 0.09 && this.time - this.beaten > 0.3) {
        this.beaten = this.time;
        host.sound?.bounce(0.4);
      }
      at.set(walker.x - s * 0.34 + c * 0.24, walker.y + down, walker.z - c * 0.34 - s * 0.24);
      // Nobody takes it out of the yard.
      if (Math.hypot(at.x - this.rack.x, at.z - this.rack.z) > 24) {
        at.copy(this.rack);
        this.state = "rest";
      }
    } else if (this.state === "air" || this.speed.lengthSq() > 0.02) {
      const step = Math.min(delta, 0.05) / 3;
      for (let i = 0; i < 3; i++) this.fly(step);
      ball.rotation.x += delta * 6;
    }
    ball.position.copy(at);
  }
  private beaten = 0;
}
