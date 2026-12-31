import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  Vector2,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type Air, air, finish, noise, paint, skin } from "./air";
import { createGlow } from "./kit";
import { Spring } from "./spring";

/** What Vesper feels. The numbers are the ones that the shader knows. */
export const moods = { calm: 0, happy: 1, wow: 2, asleep: 3, way: 4, worried: 5 } as const;
export type Mood = keyof typeof moods;

const screen = /* glsl */ `
  uniform float time;
  uniform float mood;
  uniform float last;
  uniform float change;
  uniform float blink;
  uniform float talk;
  uniform float way;
  uniform vec2 look;
  varying vec2 spot;
  varying vec3 inWorld;
  ${noise}
  ${air}
  float box(vec2 p, vec2 size, float round) {
    vec2 q = abs(p) - size + round;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - round;
  }
  float stroke(vec2 p, vec2 a, vec2 b) {
    vec2 q = p - a, r = b - a;
    return length(q - r * clamp(dot(q, r) / dot(r, r), 0.0, 1.0));
  }
  float faceOf(float kind, vec2 p) {
    vec2 q = vec2(abs(p.x), p.y);
    float open = 1.0 - blink;
    if (kind < 0.5) return box(q - vec2(0.38, 0.06), vec2(0.115, max(0.022, 0.21 * open)), 0.022 + 0.09 * open);
    if (kind < 1.5) return min(stroke(q, vec2(0.24, -0.02), vec2(0.38, 0.17)), stroke(q, vec2(0.38, 0.17), vec2(0.52, -0.02))) - 0.05;
    if (kind < 2.5) return abs(length(q - vec2(0.38, 0.06)) - 0.17) - 0.05;
    if (kind < 3.5) return box(q - vec2(0.38, -0.02), vec2(0.15, 0.028), 0.028);
    if (kind < 4.5) {
      float c = cos(way), s = sin(way);
      p = mat2(c, -s, s, c) * p;
      p.y -= 0.05 * sin(time * 6.0);
      return min(stroke(p, vec2(0.0, -0.32), vec2(0.0, 0.34)), stroke(vec2(abs(p.x), p.y), vec2(0.0, 0.34), vec2(0.27, 0.06))) - 0.062;
    }
    return stroke(q, vec2(0.24, 0.13), vec2(0.5, 0.0)) - 0.05;
  }
  void main() {
    vec2 p = (spot - 0.5) * vec2(2.4, 2.0);
    // The glass is round, and so is the picture on it.
    p *= 1.0 + dot(p, p) * 0.045;
    float edge = box(p, vec2(1.08, 0.9), 0.26);
    vec2 at = p - look * vec2(0.17, 0.12);
    float face = mix(faceOf(last, at), faceOf(mood, at), smoothstep(0.0, 1.0, change));
    float lit = smoothstep(0.022, -0.022, face) + 0.34 * exp(-max(face, 0.0) * 9.0);
    // The voice is a line under the eyes.
    float voice = abs(p.y + 0.46 - talk * 0.12 * sin(p.x * 13.0 + time * 21.0) * cos(p.x * 3.1)) - 0.024;
    lit += talk * smoothstep(0.02, -0.02, voice) * smoothstep(0.5, 0.34, abs(p.x));
    float line = 0.86 + 0.14 * sin(spot.y * 150.0);
    float roll = 1.0 + 0.10 * smoothstep(0.12, 0.0, abs(fract(spot.y - time * 0.16) - 0.5));
    vec3 color = vec3(0.012, 0.030, 0.042) * (1.2 - dot(p, p) * 0.5);
    color += vec3(0.46, 0.90, 1.0) * lit * line * roll * 1.55;
    color *= smoothstep(0.02, -0.05, edge);
    color += vec3(0.05, 0.06, 0.075) * smoothstep(0.55, 0.0, length(p - vec2(-0.7, 0.62)));
    gl_FragColor = vec4(inAir(color, inWorld), 1.0);
    ${finish}
  }
`;

/** Vesper lives in an old monitor, and the monitor lives on somebody's back. */
export class Monitor {
  readonly group = new Object3D();
  /** From 0 for silent to 1. */
  talking = 0;
  private readonly face = {
    mood: { value: 0 },
    last: { value: 0 },
    change: { value: 1 },
    blink: { value: 0 },
    talk: { value: 0 },
    way: { value: 0 },
    look: { value: new Vector2() },
  };
  private readonly ears: Object3D[] = [];
  private readonly bend = [new Spring(190, 4.5), new Spring(150, 3.8)];
  private mood: Mood = "calm";
  private held = 0;
  private blinks = 2;
  private time = 0;

  constructor(shared: Air) {
    const shell = skin(new MeshStandardMaterial({ color: 0x3a3f49, roughness: 0.5 }), shared);
    const dark = skin(new MeshStandardMaterial({ color: 0x15171b, roughness: 0.6 }), shared);
    const metal = skin(new MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.3, metalness: 0.8 }), shared);
    const add = (mesh: Mesh, x: number, y: number, z: number, to: Object3D = this.group) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      to.add(mesh);
      return mesh;
    };
    add(new Mesh(new RoundedBoxGeometry(0.37, 0.31, 0.12, 4, 0.034), shell), 0, 0, 0.07);
    add(new Mesh(new RoundedBoxGeometry(0.3, 0.25, 0.13, 4, 0.04), shell), 0, 0, -0.02);
    add(new Mesh(new RoundedBoxGeometry(0.318, 0.246, 0.02, 3, 0.03), dark), 0, 0.012, 0.124);
    for (const x of [-0.13, -0.105, -0.08])
      add(new Mesh(new CylinderGeometry(0.0065, 0.0065, 0.012, 10).rotateX(Math.PI / 2), metal), x, -0.133, 0.131);
    const light = new Mesh(new SphereGeometry(0.0062, 8, 6), createGlow(shared, 0x59e0a8, 2));
    add(light, 0.14, -0.133, 0.131);
    for (let i = 0; i < 6; i++)
      for (const side of [-1, 1])
        add(new Mesh(new RoundedBoxGeometry(0.006, 0.13, 0.01, 1, 0.002), dark), side * 0.186, 0, 0.035 + i * 0.0145);
    // The glass is a piece of a ball.
    const glass = new PlaneGeometry(0.296, 0.226, 14, 12);
    const places = glass.getAttribute("position");
    for (let i = 0; i < places.count; i++) {
      const [x, y] = [places.getX(i) / 0.148, places.getY(i) / 0.113];
      places.setZ(i, 0.018 * (1 - (x * x + y * y) / 2));
    }
    const material = paint(shared, {
      uniforms: this.face,
      vertexShader: /* glsl */ `
        varying vec2 spot;
        varying vec3 inWorld;
        void main() {
          spot = uv;
          inWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(inWorld, 1.0);
        }
      `,
      fragmentShader: screen,
    });
    add(new Mesh(glass, material), 0, 0.012, 0.133).castShadow = false;
    // Two ears for the news, one of them a little bent.
    add(new Mesh(new SphereGeometry(0.03, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), dark), 0, 0.15, 0.05);
    for (const [index, side] of [-1, 1].entries()) {
      const ear = createEar(metal, shared, index ? 0.21 : 0.25);
      ear.position.set(side * 0.012, 0.17, 0.05);
      ear.rotation.z = side * -0.5;
      this.group.add(ear);
      this.ears.push(ear);
    }
  }

  /** Feels something for a while, in seconds. Nothing smaller comes in between. */
  feel(mood: Mood, seconds = 0) {
    if (this.held > 0 && seconds === 0) return;
    this.held = seconds;
    if (mood === this.mood) return;
    this.face.last.value = moods[this.mood];
    this.face.mood.value = moods[mood];
    this.face.change.value = 0;
    this.mood = mood;
  }

  /** `pull` is how hard it is thrown around: to the side, and up. `way` is where it points, if it does. */
  update(delta: number, pull: readonly [side: number, up: number], look: Vector2, way: number) {
    this.time += delta;
    this.held -= delta;
    const { face, bend, ears } = this;
    this.blinks -= delta;
    if (this.blinks < -0.16) this.blinks = 1.4 + Math.random() * 3.6;
    face.blink.value = this.blinks < 0 ? Math.sin((-this.blinks / 0.16) * Math.PI) : 0;
    face.change.value = Math.min(1, face.change.value + delta * 7);
    face.talk.value += (this.talking - face.talk.value) * Math.min(1, delta * 10);
    face.way.value = way;
    face.look.value.lerp(look, Math.min(1, delta * 7));
    ears.forEach((ear, index) => {
      const side = index ? 1 : -1;
      const spring = bend[index];
      if (!spring) return;
      const by = spring.update(-pull[0] * 0.05 - side * pull[1] * 0.035, delta);
      ear.rotation.z = -side * 0.5 + Math.max(-0.9, Math.min(0.9, by));
      ear.rotation.x = 0.1 + Math.max(-0.5, Math.min(0.5, by * 0.5 * side));
    });
  }
}

function createEar(metal: MeshStandardMaterial, shared: Air, long: number) {
  const ear = new Group();
  const rod = new Mesh(new CylinderGeometry(0.0032, 0.005, long, 6).translate(0, long / 2, 0), metal);
  const ball = new Mesh(new SphereGeometry(0.0125, 12, 8), createGlow(shared, 0x8fe6ff, 1.7));
  ball.position.y = long;
  ear.add(rod, ball);
  return ear;
}
