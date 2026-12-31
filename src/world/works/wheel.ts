import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { skin } from "../air";
import type { Host } from "../thing";
import { ease, type Work } from "./work";

const CABINS = 8;
const RIM = 16;
const OUT = 9.6;
const HUB = 12.6;
/** On the lake, beside the bridge, where the visitor can see all of it. */
const PLACE = new Vector3(-29, 0, 17);
const DRONES = 14;
const TONES = [0xff7a45, 0xffc94a, 0x6fd3ff, 0xd79bff].map((tone) => new Color(tone));

interface Part {
  /** Where it belongs, and whether it turns with the wheel. */
  at: Vector3;
  turn: Quaternion;
  size: Vector3;
  turns: boolean;
  /** When it arrives, as a share of the time for building. */
  due: number;
}

const AXIS = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);

/** A beam from one point to another. */
const beam = (a: Vector3, b: Vector3, thick: number, turns: boolean, due: number): Part => ({
  at: a.clone().lerp(b, 0.5),
  turn: new Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()),
  size: new Vector3(thick, a.distanceTo(b), thick),
  turns,
  due,
});

/** A wheel that comes together in the air, part by part. */
export class Wheel implements Work {
  readonly group = new Group();
  private readonly host: Host;
  private readonly beams: Part[];
  private readonly iron: InstancedMesh;
  private readonly cabins: InstancedMesh;
  private readonly bulbs: InstancedMesh;
  private readonly drones: InstancedMesh;
  private readonly bulb: MeshBasicMaterial;
  private readonly from = new Vector3(0, 19, 0);
  private angle = 0;
  private speed = 0;
  private built = 0;
  private lit = 0;
  private lost = 0;
  private placed = 0;
  private live = false;
  private time = 0;

  constructor(host: Host) {
    this.host = host;
    const { shared } = host;
    const beams: Part[] = [];
    for (const z of [-1.5, 1.5])
      for (const x of [-5.4, 5.4])
        beams.push(beam(new Vector3(x, -2, z * 1.7), new Vector3(0, HUB, z), 0.34, false, 0.06 + beams.length * 0.03));
    beams.push(beam(new Vector3(0, HUB, -2), new Vector3(0, HUB, 2), 0.9, false, 0.24));
    const rim = (i: number, z: number) => {
      const turn = (i / RIM) * Math.PI * 2;
      return new Vector3(Math.sin(turn) * OUT, Math.cos(turn) * OUT, z);
    };
    for (let i = 0; i < CABINS; i++)
      for (const z of [-0.8, 0.8])
        beams.push(beam(new Vector3(0, 0, z), rim(i * 2, z), 0.12, true, 0.28 + (i / CABINS) * 0.2));
    for (let i = 0; i < RIM; i++)
      for (const z of [-0.8, 0.8]) beams.push(beam(rim(i, z), rim(i + 1, z), 0.17, true, 0.5 + (i / RIM) * 0.22));
    this.beams = beams;
    const metal = skin(new MeshStandardMaterial({ color: 0xaeb6c4, roughness: 0.45, metalness: 0.4 }), shared);
    this.iron = new InstancedMesh(new BoxGeometry(1, 1, 1), metal, beams.length);
    this.cabins = new InstancedMesh(
      new RoundedBoxGeometry(1.7, 1.75, 1.35, 3, 0.35),
      skin(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0x3a2a1a }), shared),
      CABINS,
    );
    for (let i = 0; i < CABINS; i++) this.cabins.setColorAt(i, TONES[i % TONES.length] ?? new Color());
    this.bulb = skin(new MeshBasicMaterial({ color: 0x000000 }), shared);
    this.bulbs = new InstancedMesh(new SphereGeometry(0.13, 8, 6), this.bulb, RIM * 2);
    this.drones = new InstancedMesh(
      new OctahedronGeometry(0.24),
      skin(new MeshBasicMaterial({ color: new Color(0.7, 1.7, 2.4) }), shared),
      DRONES,
    );
    for (const mesh of [this.iron, this.cabins, this.bulbs, this.drones]) {
      mesh.frustumCulled = false;
      mesh.castShadow = mesh !== this.bulbs && mesh !== this.drones;
      this.group.add(mesh);
    }
    this.group.position.copy(PLACE);
    this.group.rotation.y = 0.5;
    this.from.set(-PLACE.x, 19, -PLACE.z).applyAxisAngle(UP, -0.5);
    this.group.visible = false;
  }

  finish() {
    this.live = true;
    this.built = 1;
    this.lit = 1;
    this.placed = CABINS;
  }

  update(delta: number, act: string, share: number) {
    const { host } = this;
    this.time += delta;
    if (act === "wait") return;
    this.group.visible = true;
    if (act === "build") this.built = share;
    // The test shakes it, and the fifth cabin comes off.
    const test = act === "test" || act === "again";
    const goal = test ? Math.sin(Math.min(1, share * 1.3) * Math.PI) * 0.9 : this.live || act === "release" ? 0.16 : 0;
    this.speed += (goal - this.speed) * Math.min(1, delta * 1.6);
    this.angle += this.speed * delta;
    if (act === "test" && share > 0.5 && this.lost === 0) {
      this.lost = 0.001;
      host.sound?.slip(1);
    }
    if (this.lost > 0 && this.lost < 9) {
      const before = this.lost;
      this.lost += delta;
      if (before < 1.25 && this.lost >= 1.25) host.sound?.happen("splash", 1, "water");
    }
    if (act === "repair" && share > 0.7 && this.lost) {
      this.lost = 0;
      host.sound?.weld();
    }
    if (act === "release") {
      this.lit = Math.min(1, this.lit + delta * 0.6);
      this.live = share > 0.9 || this.live;
    }
    this.draw(act, share);
  }

  private draw(act: string, share: number) {
    const all = new Matrix4();
    const [at, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
    const wheel = new Quaternion().setFromAxisAngle(AXIS, -this.angle);
    const hub = new Vector3(0, HUB, 0);
    const busy: Vector3[] = [];
    const FLIGHT = 0.16;
    /** Between the tower and its place, on an arc. */
    const bring = (due: number, goal: Vector3) => {
      const way = (this.built - due + FLIGHT) / FLIGHT;
      if (way <= 0) return false;
      at.copy(goal);
      if (way < 1) {
        const t = ease(way);
        at.lerpVectors(this.from, goal, t);
        at.y += Math.sin(t * Math.PI) * 6;
        busy.push(at.clone());
      }
      return true;
    };
    this.beams.forEach((part, index) => {
      const goal = part.at.clone();
      turn.copy(part.turn);
      if (part.turns) {
        goal.applyQuaternion(wheel).add(hub);
        turn.premultiply(wheel);
      }
      const there = bring(part.due, goal);
      this.iron.setMatrixAt(index, all.compose(at, turn, there ? part.size : size.setScalar(0)));
    });
    let hanging = 0;
    for (let i = 0; i < CABINS; i++) {
      const angle = (i / CABINS) * Math.PI * 2 + this.angle;
      const goal = new Vector3(Math.sin(angle) * OUT, HUB + Math.cos(angle) * OUT - 1.1, 0);
      const there = bring(0.76 + (i / CABINS) * 0.22, goal);
      turn.setFromAxisAngle(AXIS, Math.sin(this.time * 1.7 + i) * 0.03 + this.speed * 0.25);
      if (i === 4 && this.lost > 0) {
        at.y = Math.max(-0.4, at.y - 6.5 * this.lost ** 2);
        turn.setFromAxisAngle(AXIS, this.lost * 1.4);
      }
      if (there && this.built >= 0.76 + (i / CABINS) * 0.22) hanging++;
      // The one that is being put back comes from the tower again.
      if (i === 4 && act === "repair" && share > 0.3) {
        const t = ease((share - 0.3) / 0.4);
        at.lerpVectors(this.from, goal, t);
        if (t < 1) busy.push(at.clone(), at.clone().add(new Vector3(1.2, 0.6, 0)));
      }
      this.cabins.setMatrixAt(i, all.compose(at, turn, there ? size.setScalar(1) : size.setScalar(0)));
    }
    if (hanging > this.placed) {
      this.placed = hanging;
      this.host.sound?.note(293.66 * 2 ** (([0, 2, 4, 7, 9, 12, 14, 16][hanging - 1] ?? 0) / 12), 0.05);
    }
    for (let i = 0; i < RIM * 2; i++) {
      const angle = (i / (RIM * 2)) * Math.PI * 2 + this.angle;
      at.set(Math.sin(angle) * OUT, HUB + Math.cos(angle) * OUT, 0.95);
      this.bulbs.setMatrixAt(i, all.compose(at, turn, size.setScalar(this.lit)));
    }
    const beat = 0.8 + 0.2 * Math.sin(this.time * 3);
    this.bulb.color.setRGB(2.2 * beat, 1.3 * beat, 0.55 * beat);
    for (let i = 0; i < DRONES; i++) {
      const load = busy[i];
      if (load) at.copy(load).setY(load.y + 0.9);
      this.drones.setMatrixAt(
        i,
        all.compose(at, turn.setFromAxisAngle(UP, this.time * 4 + i), size.setScalar(load ? 1 : 0)),
      );
    }
    for (const mesh of [this.iron, this.cabins, this.bulbs, this.drones]) mesh.instanceMatrix.needsUpdate = true;
  }
}
