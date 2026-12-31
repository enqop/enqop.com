import {
  BackSide,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  FrontSide,
  Group,
  Mesh,
  type MeshStandardMaterial,
  Vector2,
  Vector3,
} from "three";
import type { Air } from "./air";
import { Monitor } from "./monitor";
import { legs, type Outfit } from "./outfits";
import { BODY, createPerson } from "./person";
import { Spring } from "./spring";
import { SPRINT, turnTo, type Walker } from "./walker";

const AROUND = 30;
const DOWN = 8;
/** Length of the coat below the belt. */
const LONG = 0.31;

const joints = [
  "lean",
  "twist",
  "roll",
  "nod",
  "turn",
  "tilt",
  "armL",
  "armR",
  "elbowL",
  "elbowR",
  "wideL",
  "wideR",
  "legL",
  "legR",
  "kneeL",
  "kneeR",
  "footL",
  "footR",
  "apart",
  "up",
] as const;
type Pose = Record<(typeof joints)[number], number>;

const REST: Pose = {
  lean: 0,
  twist: 0,
  roll: 0,
  /** The head: down, to the side, and onto a shoulder. */
  nod: 0,
  turn: 0,
  tilt: 0,
  armL: 0.02,
  armR: 0.02,
  elbowL: 0.25,
  elbowR: 0.25,
  wideL: 0.3,
  wideR: 0.3,
  legL: 0.03,
  legR: -0.03,
  kneeL: -0.05,
  kneeR: -0.05,
  footL: 0,
  footR: 0,
  apart: 0.05,
  /** How much higher than standing. */
  up: 0,
};

/** Something that is done once, over everything else. */
const gestures = { wave: 2.1, point: 1.5, cheer: 1.7, kick: 0.62, shoot: 0.85, press: 0.7 } as const;
export type Gesture = keyof typeof gestures;

/** Seconds without a step, after which they look around, and after which they sit down. */
const BORED = 5;
const TIRED = 16;

/** A chain of points that only the wind and the point before pull at. The coat and the scarf hang on one each. */
class Chain {
  readonly links: Vector3[];
  private readonly before: Vector3[];
  private readonly link: number;
  private readonly moved = new Vector3();

  constructor(count: number, length: number) {
    this.links = Array.from({ length: count }, () => new Vector3());
    this.before = this.links.map((link) => link.clone());
    this.link = length / (count - 1);
  }

  reset(top: Vector3) {
    for (const [i, link] of this.links.entries()) {
      link.set(top.x, top.y - i * this.link, top.z);
      this.before[i]?.copy(link);
    }
  }

  update(top: Vector3, delta: number, weight: number, wind: (index: number) => readonly [number, number, number]) {
    const { links, before, moved } = this;
    if (top.distanceTo(links[0] ?? top) > 3) this.reset(top);
    const step = Math.min(delta, 0.033);
    const keep = Math.exp(-step * 5.5);
    for (const [i, link] of links.entries()) {
      const last = before[i];
      if (!last || i === 0) continue;
      moved.copy(link).sub(last).multiplyScalar(keep);
      last.copy(link);
      const [x, y, z] = wind(i);
      link.add(moved);
      link.x += x * step * step;
      link.y += (y - weight) * step * step;
      link.z += z * step * step;
    }
    links[0]?.copy(top);
    before[0]?.copy(top);
    for (let i = 1; i < links.length; i++) {
      const [link, held] = [links[i], links[i - 1]];
      if (link && held) link.sub(held).setLength(this.link).add(held);
    }
  }
}

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));
const ease = (t: number) => t * t * (3 - 2 * t);

/** The person who walks: a child in the coat of an engineer, with a monitor on the back. Every movement is worked out. */
export class Figure {
  readonly group = new Group();
  readonly coatColor = new Color(0xd8d2c4);
  readonly liningColor = new Color(0xff5a1f);
  readonly monitor: Monitor;
  /** Something that is worth a look, in the world. */
  gaze: Vector3 | undefined;
  /** Where Vesper would go, in the world. */
  way: Vector3 | undefined;
  /** There is something to see, and nobody sleeps. */
  awake = false;
  /** Carried through the air, by something larger. */
  carried = false;
  private readonly person;
  private readonly pose: Pose = { ...REST };
  private readonly skirt: Group;
  private readonly tail = new Chain(DOWN, LONG);
  private stride = 0;
  private time = 0;
  private turned = 0;
  private spread = 0;
  private rest = 0;
  private flip = 0;
  private blinks = 2;
  private gesture: { name: Gesture; time: number } | undefined;
  private fell = 0;
  private readonly spot = new Vector3();
  private readonly look = new Vector2();
  private readonly last = new Vector3();
  /** The soft parts: they come after the body, and arrive a little later. */
  private readonly soft = {
    squash: new Spring(260, 13, 1),
    push: new Spring(70, 11),
    side: new Spring(70, 10),
    head: new Spring(170, 10),
    pack: new Spring(230, 8),
    swing: new Spring(130, 7),
    tuft: new Spring(240, 5),
  };

  constructor(shared: Air) {
    this.person = createPerson(shared, this.coatColor, this.liningColor);
    this.monitor = new Monitor(shared);
    const { body, chest, cloth, inner } = this.person;
    this.monitor.group.position.set(0, 0.155, 0.225);
    chest.add(this.monitor.group);
    this.group.add(body);
    this.skirt = this.createSkirt(cloth, inner);
    this.group.traverse((object) => {
      object.castShadow = true;
      object.frustumCulled = false;
    });
  }

  /** What goes with the coat, for the season. */
  wear(outfit: Outfit) {
    this.person.outfits.wear(outfit);
    this.person.dark.color.copy(legs[outfit]);
  }

  /** What hangs on the body, in the space of the world. */
  get cloth() {
    return this.skirt;
  }

  /** The cloth is seen from both sides, and each of them has its own colour. */
  private createSkirt(cloth: MeshStandardMaterial, inner: MeshStandardMaterial) {
    const geometry = new BufferGeometry();
    const places = new Float32BufferAttribute(new Float32Array((AROUND + 1) * DOWN * 3), 3);
    places.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", places);
    const index: number[] = [];
    for (let j = 0; j < DOWN - 1; j++)
      for (let i = 0; i < AROUND; i++) {
        const a = j * (AROUND + 1) + i;
        index.push(a, a + AROUND + 1, a + 1, a + 1, a + AROUND + 1, a + AROUND + 2);
      }
    geometry.setIndex(index);
    const skirt = new Group();
    for (const [material, side] of [
      [cloth, BackSide],
      [inner, FrontSide],
    ] as const) {
      const own = material.clone();
      own.onBeforeCompile = material.onBeforeCompile;
      own.customProgramCacheKey = material.customProgramCacheKey;
      own.color = material.color;
      own.emissive = material.emissive;
      own.side = side;
      own.shadowSide = side;
      const mesh = new Mesh(geometry, own);
      mesh.castShadow = side === BackSide;
      mesh.frustumCulled = false;
      skirt.add(mesh);
    }
    return skirt;
  }

  /** After a jump to another place. */
  arrive({ x, y, z }: Walker) {
    this.tail.reset(this.spot.set(x, y + BODY.hip, z));
    this.last.set(0, 0, 0);
    this.rest = 0;
  }

  land(strength: number) {
    const { squash, head, pack } = this.soft;
    squash.push(-3 - strength * 7);
    head.push(2 + strength * 6);
    pack.push(-1.5 - strength * 2.5);
    this.fell = strength > 0.42 ? strength : 0;
    if (strength > 0.55) this.monitor.feel("worried", 0.8);
  }

  /** The second jump, in the middle of the air. */
  leap() {
    this.flip = 1;
    this.soft.squash.push(3);
    this.monitor.feel("wow", 0.8);
  }

  jump() {
    this.soft.squash.push(4.4);
    this.soft.pack.push(-1.6);
  }

  /** Sits down at once, and stays awake. */
  sit() {
    this.gesture = undefined;
    this.rest = TIRED;
    this.seated = true;
  }
  private seated = false;

  act(name: Gesture) {
    this.gesture = { name, time: 0 };
    this.rest = 0;
  }

  update(walker: Walker, delta: number) {
    this.time += delta;
    this.person.outfits.update(delta);
    const { x, y, z, heading, gliding, swimming, vx, vy, vz } = walker;
    const { soft, last, person } = this;
    const still = walker.speed < 0.3 && walker.grounded;
    this.rest = still && !this.carried ? this.rest + delta : 0;
    if (!still) this.seated = false;
    if (this.awake || this.seated) this.rest = Math.min(this.rest, TIRED + 4);

    // What the body feels: how it is pushed forward, to the side, and up.
    const [s, c] = [Math.sin(heading), Math.cos(heading)];
    const share = 1 / Math.max(delta, 0.004);
    const [ax, ay, az] = [(vx - last.x) * share, (vy - last.y) * share, (vz - last.z) * share];
    last.set(vx, vy, vz);
    const ahead = clamp(-(ax * s + az * c), 60);
    const aside = clamp(ax * c - az * s, 60);
    soft.push.update(ahead * 0.006, delta);
    soft.side.update(aside * 0.005, delta);
    const lift = clamp(ay, 90);
    soft.head.update(-lift * 0.0022, delta);
    soft.pack.update(clamp(-lift * 0.0007, 0.03), delta);
    soft.swing.update(-aside * 0.006, delta);
    soft.tuft.update(-soft.head.speed * 0.12, delta);
    soft.squash.update(1 + (walker.grounded ? 0 : clamp(vy * 0.006, 0.07)), delta);

    const { goal, quick } = this.aim(walker, delta);
    this.perform(goal, delta);
    this.watch(goal, walker);
    this.move(goal, 1 - Math.exp(-delta * quick));

    this.group.position.set(x, y, z);
    this.group.rotation.y = heading;
    this.flip = Math.max(0, this.flip - delta * 2.1);
    const { body } = person;
    const tall = Math.max(0.66, Math.min(1.22, soft.squash.value));
    body.scale.set(1 / Math.sqrt(tall), tall, 1 / Math.sqrt(tall));
    body.position.y = (BODY.hip + this.pose.up) * tall;
    const turn = ease(1 - this.flip) * Math.PI * 2;
    // Around the middle of the body, and not around the belt.
    body.rotation.x += this.flip > 0 ? -turn : 0;
    if (this.flip > 0) {
      body.position.y += 0.24 * (1 - Math.cos(turn));
      body.position.z = -0.24 * Math.sin(-turn);
    } else body.position.z = 0;
    this.blink(delta);
    this.group.updateMatrixWorld(true);

    this.spread += ((gliding ? 1 : 0) - this.spread) * Math.min(1, delta * 9);
    const calm = walker.speed < 0.5 ? 0.3 : 1;
    const wave = (i: number, fast: number) => Math.sin(this.time * fast - i * 0.8) * (2.4 + walker.speed * 0.9) * calm;
    const blow = (i: number): readonly [number, number, number] => [
      -vx * 1.25 + c * wave(i, 8) + s * 1.2,
      -vy * 0.9 + wave(i, 10) * 0.4,
      -vz * 1.25 - s * wave(i, 8) + c * 1.2,
    ];
    person.chest.localToWorld(this.spot.set(0, -0.005, 0));
    this.tail.update(this.spot, delta, swimming ? 2 : 24, blow);
    this.drawSkirt();
    this.face(walker, delta, aside, lift);
  }

  /** Vesper feels the same journey, and sees where it goes. */
  private face(walker: Walker, delta: number, aside: number, lift: number) {
    const { monitor, way, rest } = this;
    let turn = 0;
    const { x, z, heading, speed } = walker;
    if (way) {
      const goal = Math.atan2(-(way.x - x), -(way.z - z));
      turn = turnTo(heading, goal);
    }
    // Somebody who runs the wrong way for a while gets a hint.
    const lost = way && Math.abs(turn) > 0.5 && Math.hypot(way.x - x, way.z - z) > 24;
    if (rest > TIRED + 5) monitor.feel("asleep");
    else if (walker.gliding || this.carried) monitor.feel("happy");
    else if (lost && monitor.talking === 0 && this.time % 9 < 3.4) monitor.feel("way");
    else monitor.feel("calm");
    const idle = speed < 1 ? Math.sin(this.time * 0.6) * Math.sin(this.time * 0.23) : 0;
    this.look.set(clamp(-turn * 0.6 + idle, 1), clamp(-walker.vy * 0.06, 1));
    monitor.update(delta, [aside * 0.12, lift * 0.08], this.look, turn);
  }

  private blink(delta: number) {
    this.blinks -= delta;
    if (this.blinks < -0.14) this.blinks = 1.2 + Math.random() * 3.4;
    const sleepy = this.rest > TIRED + 5 ? 0.94 : 0;
    const shut = Math.max(sleepy, this.blinks < 0 ? Math.sin((-this.blinks / 0.14) * Math.PI) : 0);
    const { eyes, brows, tuft, mouth } = this.person;
    const { gliding, vy, grounded } = this.now;
    const thrill = this.carried || gliding || (!grounded && vy > 2) ? 1 : 0;
    this.thrill += (thrill - this.thrill) * Math.min(1, delta * 9);
    for (const eye of eyes) eye.scale.set(1 + shut * 0.12, Math.max(0.07, (1 - shut) * (1 + this.thrill * 0.12)), 1);
    brows.forEach((brow, index) => {
      brow.position.y = 0.0205 + this.thrill * 0.012 - shut * 0.003;
      brow.rotation.z = (index ? 1 : -1) * (-0.02 - this.thrill * 0.16);
    });
    mouth.scale.set(1 + this.thrill * 0.15, 1 + this.thrill * 2.4, 1);
    tuft.rotation.set(clamp(this.soft.tuft.value, 0.8), 0, clamp(this.soft.swing.value, 0.6));
  }
  private thrill = 0;
  private now: Pick<Walker, "gliding" | "vy" | "grounded"> = { gliding: false, vy: 0, grounded: true };

  private drawSkirt() {
    const { skirt, tail, spread, pose, person } = this;
    const [mesh] = skirt.children;
    const top = tail.links[0];
    if (!(mesh instanceof Mesh) || !top) return;
    const places = mesh.geometry.getAttribute("position");
    const { chest } = person;
    // The belt is where the chest is, whichever way that is turned.
    const across = new Vector3(1, 0, 0).transformDirection(chest.matrixWorld);
    const back = new Vector3(0, 0, 1).transformDirection(chest.matrixWorld);
    const reach = Math.abs(pose.legL - pose.legR);
    const [front, behind] = [new Vector3(), new Vector3()];
    for (let j = 0; j < DOWN; j++) {
      const t = j / (DOWN - 1);
      behind.copy(tail.links[j] ?? top).sub(top);
      // The front hangs on the legs, and the back on the wind.
      front.copy(behind).multiplyScalar(0.3);
      front.y = Math.min(behind.y * 0.4, 0) - t * LONG * 0.6;
      const wide = 0.171 + t * (0.05 + reach * 0.03) + spread * t * 0.52;
      const deep = 0.144 + t * (0.05 + reach * 0.07) + spread * t * 0.05;
      for (let i = 0; i <= AROUND; i++) {
        // Open in the front.
        const gap = 0.07 + t * (0.16 + reach * 0.12);
        const angle = gap + (i / AROUND) * (Math.PI * 2 - gap * 2);
        const fold = 1 + Math.sin(angle * 8 + 0.6) * 0.055 * t;
        const [u, v] = [Math.sin(angle) * wide * fold, -Math.cos(angle) * deep * fold];
        const share = 0.5 - Math.cos(angle) * 0.5;
        places.setXYZ(
          j * (AROUND + 1) + i,
          top.x + front.x + (behind.x - front.x) * share + across.x * u + back.x * v,
          top.y +
            front.y +
            (behind.y - front.y) * share +
            (across.y * u + back.y * v) * (1 - t * 0.5) +
            spread * Math.abs(u) * 0.3,
          top.z + front.z + (behind.z - front.z) * share + across.z * u + back.z * v,
        );
      }
    }
    places.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  /** The eyes find what is worth it, and the head comes with them. */
  private watch(goal: Pose, { x, y, z, heading, speed }: Walker) {
    const { gaze } = this;
    if (!gaze || this.rest > TIRED + 5) return;
    const [dx, dy, dz] = [gaze.x - x, gaze.y - y - 1.05, gaze.z - z];
    const turn = turnTo(heading, Math.atan2(-dx, -dz));
    if (Math.abs(turn) > 2) return;
    const share = speed > 5 ? 0.45 : 1;
    goal.turn += clamp(turn, 1.05) * share;
    goal.twist += clamp(turn, 0.9) * 0.22 * share;
    goal.nod -= clamp(Math.atan2(dy, Math.hypot(dx, dz)), 0.6) * share;
  }

  private perform(goal: Pose, delta: number) {
    const { gesture } = this;
    if (!gesture) return;
    gesture.time += delta;
    const long = gestures[gesture.name];
    if (gesture.time > long) {
      this.gesture = undefined;
      return;
    }
    const share = ease(Math.min(1, gesture.time / 0.22, (long - gesture.time) / 0.3));
    const to = (joint: keyof Pose, value: number) => {
      goal[joint] += (value - goal[joint]) * share;
    };
    if (gesture.name === "wave") {
      to("wideR", 2.35);
      to("armR", 0.25);
      to("elbowR", 0.35);
      goal.wideR += Math.sin(gesture.time * 13) * 0.3 * share;
      to("tilt", 0.16);
    } else if (gesture.name === "kick") {
      // The knee first, then the foot, and the arms keep the balance.
      const out = ease(Math.max(0, Math.min(1, (gesture.time - 0.12) / 0.12, (long - gesture.time) / 0.22)));
      to("legR", 1.25 + out * 0.42);
      to("kneeR", -1.5 + out * 1.5);
      to("legL", -0.12);
      to("kneeL", -0.18);
      to("lean", 0.42 * out + 0.05);
      to("twist", 0.4);
      to("armL", 0.9);
      to("elbowL", 1.5);
      to("armR", -0.4);
      to("elbowR", 1.1);
      to("nod", -0.1);
    } else if (gesture.name === "shoot") {
      const out = ease(Math.max(0, Math.min(1, (gesture.time - 0.1) / 0.14)));
      for (const side of ["L", "R"] as const) {
        to(`arm${side}`, 2.35 + out * 0.45);
        to(`wide${side}`, 0.12);
        to(`elbow${side}`, 1.2 - out * 1.1);
      }
      to("nod", -0.3);
    } else if (gesture.name === "press") {
      to("armR", 1.15);
      to("elbowR", 0.5);
      to("wideR", 0.05);
      to("lean", -0.22);
      to("nod", 0.2);
    } else if (gesture.name === "point") {
      to("armR", 1.6);
      to("wideR", 0.1);
      to("elbowR", 0.02);
      to("lean", -0.12);
    } else {
      for (const side of ["L", "R"] as const) {
        to(`wide${side}`, 2.5);
        to(`arm${side}`, 0.1);
      }
      goal.up += Math.abs(Math.sin(gesture.time * 9)) * 0.09 * share;
      to("nod", -0.25);
    }
  }

  private aim(walker: Walker, delta: number): { goal: Pose; quick: number } {
    const { speed, vy, grounded, gliding, sliding, swimming, heading } = walker;
    this.now = walker;
    const bend = turnTo(this.turned, heading) / Math.max(delta, 0.001);
    this.turned = heading;
    const roll = clamp(bend * speed * 0.0075, 0.4) + clamp(this.soft.side.value, 0.2);
    const push = clamp(this.soft.push.value, 0.34);
    const { time } = this;
    const breath = Math.sin(time * 1.8);
    this.fell = Math.max(0, this.fell - delta * 2.6);

    if (this.carried) {
      const [a, b] = [Math.sin(time * 1.3), Math.sin(time * 0.9 + 1)];
      return {
        goal: {
          ...REST,
          lean: 0.12 + a * 0.05,
          roll: b * 0.07,
          armL: 2.85,
          armR: 2.85,
          wideL: 0.28,
          wideR: 0.28,
          elbowL: 0.2,
          elbowR: 0.2,
          legL: 0.25 + a * 0.3,
          legR: 0.05 - a * 0.3,
          kneeL: -0.5 - b * 0.25,
          kneeR: -0.35 + b * 0.25,
          nod: 0.15,
          turn: b * 0.4,
        },
        quick: 7,
      };
    }
    if (swimming) {
      this.stride += delta * (2.6 + speed * 0.9);
      const [a, b] = [Math.sin(this.stride), Math.cos(this.stride)];
      const go = Math.min(1, speed / 3);
      return {
        goal: {
          ...REST,
          lean: -0.2 - 0.75 * go,
          nod: -0.55 * go,
          armL: 1 + go * (0.9 + a * 1.2),
          armR: 1 + go * (0.9 - a * 1.2),
          wideL: 0.75 + b * 0.35,
          wideR: 0.75 - b * 0.35,
          elbowL: 0.6,
          elbowR: 0.6,
          legL: a * 0.5,
          legR: -a * 0.5,
          kneeL: -0.45,
          kneeR: -0.45,
          up: 0.3 + 0.045 * Math.sin(time * 1.9),
        },
        quick: 9,
      };
    }
    if (sliding)
      return {
        goal: {
          ...REST,
          lean: 0.42,
          roll,
          armL: -0.4,
          armR: -0.2,
          wideL: 1.5 + Math.sin(time * 9) * 0.12,
          wideR: 1.2 + Math.cos(time * 8) * 0.12,
          legL: 1.35,
          legR: 1.05,
          kneeL: -0.35,
          kneeR: -0.75,
          nod: -0.3,
          up: -0.27,
        },
        quick: 11,
      };
    if (gliding)
      return {
        goal: {
          ...REST,
          lean: -1.02,
          roll: roll * 1.7,
          nod: -0.72,
          armL: -0.1,
          armR: -0.1,
          wideL: 1.52 + Math.sin(time * 5) * 0.05,
          wideR: 1.52 + Math.cos(time * 4.6) * 0.05,
          elbowL: 0.08,
          elbowR: 0.08,
          legL: -0.24 + Math.sin(time * 6) * 0.06,
          legR: -0.12 - Math.sin(time * 6) * 0.06,
          kneeL: -0.2,
          kneeR: -0.35,
          up: 0.12,
        },
        quick: 9,
      };
    if (!grounded) {
      const up = clamp(vy / 7, 1);
      const fall = Math.max(0, -up);
      const flap = Math.sin(time * 24) * 0.35 * fall;
      return {
        goal: {
          ...REST,
          lean: -0.14 - 0.1 * up,
          roll,
          armL: up > 0 ? 1.5 : 0.2,
          armR: up > 0 ? -0.6 : 0.2,
          wideL: 0.5 + fall * 1.2 + flap,
          wideR: 0.5 + fall * 1.2 - flap,
          elbowL: 0.8 - fall * 0.5,
          elbowR: 0.8 - fall * 0.5,
          legL: this.flip > 0 ? 1.5 : 1.05 - fall * 0.5,
          legR: this.flip > 0 ? 1.5 : -0.35 + fall * 0.4,
          kneeL: this.flip > 0 ? -1.9 : -1.35 + fall * 0.7,
          kneeR: this.flip > 0 ? -1.9 : -0.8 + fall * 0.35,
          nod: -0.1 + fall * 0.25,
        },
        quick: this.flip > 0 ? 20 : 14,
      };
    }
    if (speed < 0.3) return { goal: this.idle(breath), quick: this.rest > TIRED ? 5 : 11 };

    const pace = Math.min(1, speed / SPRINT);
    const fast = ease(clamp(Math.max(0, (speed - 8) / 3.5), 1));
    const go = Math.min(1, speed / 2.4);
    // One turn of this is two steps, and a foot never slides far on the ground.
    this.stride += (delta * speed * Math.PI) / (0.62 + speed * 0.098);
    const phase = this.stride;
    const leg = (at: number) => {
      const swing = Math.sin(at);
      const lift = Math.max(0, Math.cos(at + 0.35));
      return {
        hip: swing * (0.62 + pace * 0.62) + 0.14 + pace * 0.2,
        knee: -(0.14 + lift ** 1.3 * (1.05 + pace * 1.15)),
        foot: -0.5 * Math.max(0, -swing) + 0.35 * Math.max(0, swing),
      };
    };
    const [left, right] = [leg(phase), leg(phase + Math.PI)];
    const swing = Math.sin(phase) * go;
    const beat = Math.cos(phase);
    const arms = 0.62 + pace * 0.55;
    // At full speed the arms are wings, as they are for every child.
    const mix = (run: number, dash: number) => run + (dash - run) * fast;
    return {
      goal: {
        ...REST,
        lean: (-0.06 - pace * 0.16 - fast * 0.24) * go - push,
        twist: swing * mix(0.16 + pace * 0.1, 0.1),
        roll: roll + beat * 0.055 * go,
        nod: (-0.02 - pace * 0.06 - fast * 0.12) * go + Math.abs(beat) * 0.05,
        tilt: -beat * 0.05 * go,
        armL: mix(-swing * arms, -1.05 + beat * 0.06),
        armR: mix(swing * arms, -1.05 - beat * 0.06),
        elbowL: mix(0.5 + go * 0.7, 0.1),
        elbowR: mix(0.5 + go * 0.7, 0.1),
        wideL: mix(0.34, 0.62) + Math.abs(swing) * 0.06,
        wideR: mix(0.34, 0.62) + Math.abs(swing) * 0.06,
        legL: left.hip * go,
        legR: right.hip * go,
        kneeL: left.knee * go,
        kneeR: right.knee * go,
        footL: left.foot * go,
        footR: right.foot * go,
        apart: 0.03,
        up: (Math.abs(beat) * (0.05 + pace * 0.055) - 0.02) * go,
      },
      quick: 26,
    };
  }

  /** Nobody stands still. They breathe, look around, and sit down when it takes too long. */
  private idle(breath: number): Pose {
    const { time, rest } = this;
    const pose = { ...REST };
    const shift = Math.sin(time * 0.55);
    pose.up = breath * 0.004 - 0.004 - Math.sin(Math.min(1, this.fell * 1.6) * Math.PI) * 0.16;
    if (this.fell > 0) {
      const deep = Math.sin(Math.min(1, this.fell * 1.6) * Math.PI);
      pose.legL = pose.legR = 1.1 * deep;
      pose.kneeL = pose.kneeR = -1.9 * deep;
      pose.lean = -0.4 * deep;
      return pose;
    }
    pose.wideL += breath * 0.025;
    pose.wideR += breath * 0.025;
    pose.lean = breath * 0.012;
    pose.roll = shift * 0.02;
    pose.tilt = -shift * 0.05;
    if (rest > BORED && rest < TIRED) {
      // To the left, to the right, and up to see what the weather does.
      const t = (rest - BORED) % 7;
      const at = (from: number, long: number) =>
        ease(Math.max(0, Math.min(1, (t - from) / 0.35, (from + long - t) / 0.35)));
      pose.turn = at(0.2, 1.7) * 0.7 - at(2.3, 1.7) * 0.75;
      pose.nod = -at(4.4, 1.8) * 0.5 + at(0.2, 3.8) * 0.05;
      const kick = at(5.2, 0.9);
      pose.legR += kick * Math.sin((t - 5.2) * 9) * 0.45;
      pose.kneeR -= kick * 0.3;
    }
    if (rest > TIRED) {
      const down = ease(Math.min(1, (rest - TIRED) / 0.9));
      const swing = Math.sin(time * 2.2) * 0.07;
      pose.up = -0.395 * down;
      // On the ground they lie in front, and on a bench they hang.
      const hang = this.seated ? 1.35 : 0;
      pose.legL = (1.5 + swing) * down;
      pose.legR = (1.42 - swing) * down;
      pose.kneeL = (-0.12 - hang - swing) * down;
      pose.kneeR = (-0.2 - hang + swing) * down;
      pose.apart = 0.05 + 0.13 * down;
      pose.lean = (0.12 + breath * 0.02) * down;
      pose.armL = pose.armR = 0.55 * down;
      pose.wideL = pose.wideR = 0.3;
      pose.elbowL = pose.elbowR = 0.5;
      pose.footL = pose.footR = 0.25 * down;
      const nap = ease(Math.max(0, Math.min(1, (rest - TIRED - 5) / 2)));
      pose.nod = nap * (0.42 + breath * 0.04);
      pose.tilt = nap * 0.2;
    }
    return pose;
  }

  private move(goal: Pose, share: number) {
    const { pose, person, soft } = this;
    for (const key of joints) pose[key] += (goal[key] - pose[key]) * share;
    const { body, chest, head, limbs } = person;
    body.rotation.set(pose.lean * 0.45, 0, pose.roll);
    chest.rotation.set(pose.lean * 0.55, pose.twist, 0);
    head.rotation.set(
      -pose.nod - pose.lean * 0.55 - clamp(soft.head.value, 0.4),
      pose.turn - pose.twist * 0.9,
      pose.tilt - pose.roll * 0.5 + clamp(soft.swing.value, 0.2) * 0.5,
      "YXZ",
    );
    this.monitor.group.position.y = 0.155 + clamp(soft.pack.value, 0.05);
    this.monitor.group.rotation.set(-0.05 + clamp(soft.pack.value * 3, 0.2), 0, clamp(soft.swing.value, 0.25) * 0.6);
    for (const side of ["L", "R"] as const) {
      const out = side === "L" ? -1 : 1;
      const [arm, leg] = [limbs[`arm${side}`], limbs[`leg${side}`]];
      arm.upper.rotation.set(pose[`arm${side}`], 0, out * pose[`wide${side}`]);
      arm.lower.rotation.x = pose[`elbow${side}`];
      leg.upper.rotation.set(pose[`leg${side}`], 0, out * pose.apart);
      leg.lower.rotation.x = pose[`knee${side}`];
      leg.end.rotation.x = pose[`foot${side}`];
    }
  }
}
