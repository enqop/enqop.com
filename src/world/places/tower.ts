import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { floors as steps } from "@/content/orders";
import { finish, noise, paint, SUN, skin } from "../air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import { People } from "../people";
import type { Host } from "../thing";

const FLOORS = [
  { y: 8, out: 8.6, agents: 22 },
  { y: 12.6, out: 7.9, agents: 20 },
  { y: 17.2, out: 7.2, agents: 18 },
  { y: 21.8, out: 6.5, agents: 16 },
  { y: 26.4, out: 5.8, agents: 14 },
] as const;
/** The gate that every change has to pass, and the morning over it. */
const GATE = 32.5;
export const TOP = 40;
const CHANGES = 84;
/** Seconds from an idea to an answer. */
const LONG = 15;
const [BLUE, GREEN, RED] = [new Color(0.35, 0.85, 1.4), new Color(0.4, 1.5, 0.8), new Color(2, 0.28, 0.14)];

const smooth = (t: number) => {
  const s = Math.max(0, Math.min(1, t));
  return s * s * (3 - 2 * s);
};
const luck = (value: number) => {
  const s = Math.sin(value * 91.7) * 43758.5;
  return s - Math.floor(s);
};

/** Agents that never stop, on floors that turn. What they make goes up to a gate: most of it goes live, some of it goes back. */
export class Tower {
  readonly group = new Group();
  private readonly floors: Group[];
  private readonly people: People;
  private readonly changes: InstancedMesh;
  private readonly gate: MeshBasicMaterial;
  private readonly rims: MeshBasicMaterial[] = [];
  /** The floor that works on an order now, and whether it doesn’t go well. */
  private busy = -1;
  private bad = false;
  private readonly rings: Mesh[];
  private readonly morning: Mesh;
  private readonly rounds = new Int32Array(CHANGES);
  private readonly pose = { at: new Vector3(), turn: new Quaternion(), size: new Vector3(), all: new Matrix4() };
  private readonly axis = new Vector3(0.3, 1, 0.2).normalize();
  private readonly color = new Color();
  private time = 0;
  private flash = 0;
  private verdict = GREEN;
  private rise = 0;

  constructor(host: Host, { dark, iron, brass }: Materials) {
    const { shared } = host;
    this.floors = FLOORS.map(({ y, out }, index) => {
      const floor = new Group();
      const kit = new Kit();
      kit.add(new CylinderGeometry(out + 0.75, out + 0.55, 0.32, 56, 1, true), iron, 0, 0, 0);
      kit.add(new CylinderGeometry(out - 1.7, out - 1.5, 0.32, 56, 1, true), iron, 0, 0, 0);
      const plate = new TorusGeometry(out - 0.45, 1.16, 4, 56).rotateX(Math.PI / 2).scale(1, 0.13, 1);
      kit.add(plate, dark, 0, 0, 0);
      // Struts to the middle, so that it is a machine and not a cake.
      for (let i = 0; i < 5; i++) {
        const turn = (i / 5) * Math.PI * 2 + index;
        const long = out - 3.6;
        kit.box(
          [0.12, 0.12, long],
          brass,
          Math.sin(turn) * (2 + long / 2),
          -0.05,
          Math.cos(turn) * (2 + long / 2),
          turn,
        );
      }
      kit.build(floor);
      const edge = createGlow(shared, 0x8fd8ff, 1.3);
      this.rims.push(edge);
      const rim = new Mesh(new TorusGeometry(out + 0.74, 0.035, 6, 96).rotateX(Math.PI / 2), edge);
      rim.position.y = 0.14;
      floor.add(rim);
      floor.position.y = y;
      // What happens on this floor, for whoever comes over the bridge.
      const name = new Sign(
        shared,
        5,
        1,
        ({ context, width, write }) => {
          context.textAlign = "center";
          write(steps[index]?.name ?? "", width / 2, 0.02, 0.72, { bold: true });
        },
        { sky: true },
      );
      name.at(0, y + 1.1, out + 1.2);
      this.group.add(name.mesh);
      this.group.add(floor);
      return floor;
    });
    this.people = new People(
      shared,
      FLOORS.reduce((sum, { agents }) => sum + agents, 0),
      false,
    );
    this.changes = new InstancedMesh(new BoxGeometry(0.36, 0.36, 0.36), skin(new MeshBasicMaterial(), shared), CHANGES);
    this.changes.frustumCulled = false;
    const core = new Mesh(
      new CylinderGeometry(1.5, 1.5, GATE, 32, 1, true).translate(0, GATE / 2, 0),
      paint(shared, {
        vertexShader: /* glsl */ `
          varying vec3 inView;
          varying vec3 side;
          varying vec2 at;
          void main() {
            vec4 seen = modelViewMatrix * vec4(position, 1.0);
            inView = seen.xyz;
            side = normalMatrix * normal;
            at = uv;
            gl_Position = projectionMatrix * seen;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time;
          uniform float bright;
          varying vec3 inView;
          varying vec3 side;
          varying vec2 at;
          ${noise}
          void main() {
            float facing = pow(abs(dot(normalize(side), normalize(inView))), 1.6);
            float flow = 0.45 + 0.55 * noise(vec2(at.x * 9.0, at.y * 16.0 - time * 1.6));
            float ends = smoothstep(0.0, 0.12, at.y) * smoothstep(1.0, 0.8, at.y);
            gl_FragColor = vec4(vec3(0.16, 0.42, 0.62) * facing * flow * ends * 0.6 * (1.0 - bright * 0.7), 1.0);
            ${finish}
          }
        `,
        transparent: true,
        depthWrite: false,
        side: 2,
        blending: AdditiveBlending,
      }),
    );
    this.gate = createGlow(shared, 0x8fd8ff, 1.4);
    const gate = new Mesh(new TorusGeometry(3.6, 0.17, 10, 80).rotateX(Math.PI / 2), this.gate);
    gate.position.y = GATE;
    const frame = new Kit();
    frame.add(new TorusGeometry(4.05, 0.3, 10, 80).rotateX(Math.PI / 2), brass, 0, GATE, 0);
    for (let i = 0; i < 3; i++) {
      const turn = (i / 3) * Math.PI * 2 + 0.4;
      const [c, s] = [Math.sin(turn), Math.cos(turn)];
      frame.box([0.2, GATE + 1, 0.2], iron, c * 4.15, 0, s * 4.15);
    }
    frame.build(this.group);

    this.morning = new Mesh(
      new SphereGeometry(2.5, 40, 28),
      paint(shared, {
        vertexShader: /* glsl */ `
          varying vec3 at;
          varying vec3 side;
          varying vec3 inView;
          void main() {
            vec4 seen = modelViewMatrix * vec4(position, 1.0);
            at = position;
            side = normalMatrix * normal;
            inView = seen.xyz;
            gl_Position = projectionMatrix * seen;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time;
          varying vec3 at;
          varying vec3 side;
          varying vec3 inView;
          ${noise}
          void main() {
            float facing = max(0.0, dot(normalize(side), normalize(-inView)));
            float grain = clouds(at.xy * 1.1 + at.z + time * 0.12);
            vec3 color = mix(vec3(1.5, 0.36, 0.08), vec3(2.3, 1.25, 0.5), smoothstep(0.25, 0.75, grain) * (0.35 + 0.65 * facing));
            gl_FragColor = vec4(color, 1.0);
            ${finish}
          }
        `,
      }),
    );
    this.rings = [3.3, 3.75, 4.2].map((out) => {
      const ring = new Mesh(new TorusGeometry(out, 0.07, 8, 80), brass);
      ring.position.y = TOP;
      return ring;
    });
    this.group.add(this.people.mesh, this.changes, core, gate, this.morning, ...this.rings);
  }

  /** The morning is let go, and becomes the sun. */
  release(delta: number) {
    this.rise = Math.min(1, this.rise + delta / 9);
  }

  /** Shows on which floor somebody’s order is. */
  focus(floor = -1, bad = false) {
    this.busy = floor;
    this.bad = bad;
  }

  update(delta: number) {
    this.time += delta;
    const { time, floors, people, pose, rings, morning, rise } = this;
    let next = 0;
    for (const [index, { y, out, agents }] of FLOORS.entries()) {
      const turn = time * (index % 2 ? -0.05 : 0.05) + index;
      const lit = index === this.busy ? 2.2 + 0.8 * Math.sin(time * 7) : this.busy >= 0 ? 0.45 : 1.3;
      const tone = index === this.busy && this.bad ? RED : BLUE;
      this.rims[index]?.color.copy(tone).multiplyScalar(lit * (tone === RED ? 0.8 : 0.9));
      const floor = floors[index];
      if (floor) floor.rotation.y = turn;
      for (let i = 0; i < agents; i++) {
        const at = turn + (i / agents) * Math.PI * 2;
        people.set(next++, {
          x: Math.sin(at) * (out - 0.5),
          y: y + 0.15,
          z: Math.cos(at) * (out - 0.5),
          yaw: Math.atan2(-Math.sin(at), -Math.cos(at)),
          awake: rise > 0 || index === this.busy ? 1 : 0,
          here: 1,
          carries: true,
        });
      }
    }

    this.flash = Math.max(0, this.flash - delta * 2.4);
    for (let i = 0; i < CHANGES; i++) {
      const life = time / LONG + i / CHANGES;
      const round = Math.floor(life);
      const share = life - round;
      const good = luck(i * 1.37 + round * 7.1) > 0.28;
      const way = i * 2.39996 + round * 1.7;
      const { at, size, turn, all } = pose;
      const color = this.color;
      if (share < 0.62) {
        const up = share / 0.62;
        const out = 2.5 + 0.7 * Math.sin(i * 3.1);
        at.set(Math.sin(way + up * 11) * out, 2 + (GATE - 2) * up ** 1.15, Math.cos(way + up * 11) * out);
        size.setScalar(0.55 + 0.5 * up);
        color.copy(BLUE);
      } else {
        const on = (share - 0.62) / 0.38;
        if (this.rounds[i] !== round + 1) {
          // The gate says what it thinks of it, once.
          if (this.rounds[i] !== 0) {
            this.flash = 1;
            this.verdict = good ? GREEN : RED;
          }
          this.rounds[i] = round + 1;
        }
        if (good) {
          const out = 3 + 78 * on ** 1.7;
          at.set(Math.sin(way) * out, GATE + 5 * Math.sin(on * 2) - 27 * on ** 2.4, Math.cos(way) * out);
          size.setScalar(1.05 * (1 - smooth((on - 0.75) / 0.25)));
          color.copy(GREEN);
        } else {
          const out = 3 + 7.6 * smooth(on * 2.2);
          at.set(Math.sin(way + on * 3) * out, GATE - (GATE - 3) * on ** 2, Math.cos(way + on * 3) * out);
          size.setScalar(1 - smooth((on - 0.85) / 0.15));
          color.copy(RED);
        }
      }
      turn.setFromAxisAngle(this.axis, time * 1.6 + i);
      this.changes.setMatrixAt(i, all.compose(at, turn, size));
      this.changes.setColorAt(i, color);
    }
    this.changes.instanceMatrix.needsUpdate = true;
    if (this.changes.instanceColor) this.changes.instanceColor.needsUpdate = true;
    this.gate.color.setRGB(0.42, 0.92, 1.3).lerp(this.verdict, this.flash);

    rings.forEach((ring, index) => {
      const fast = 0.28 + index * 0.17 + rise * 3;
      ring.rotation.set(time * fast + index, time * fast * 0.7, 0);
      ring.scale.setScalar(1 + smooth(rise * 3) * 0.5);
    });
    const far = smooth(rise) ** 1.6;
    morning.position.set(
      SUN.x * 620 * far,
      TOP + Math.sin(time * 0.9) * 0.12 + (SUN.y * 620 + 6) * far,
      SUN.z * 620 * far,
    );
    morning.scale.setScalar(1 + 5 * far);
    morning.visible = rise < 1;
  }
}
