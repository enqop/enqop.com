import { BufferGeometry, Float32BufferAttribute, Points } from "three";
import { type Air, air, finish, light, paint } from "./air";
import { createLuck } from "./luck";
import type { Season } from "./seasons";

const COUNT = 1500;
const KINDS = ["nothing", "petals", "leaves", "snow"] as const satisfies readonly Season["falls"][];

const vertexShader = /* glsl */ `
  attribute vec4 nature;
  uniform float time;
  uniform float density;
  uniform float kind;
  uniform float amount;
  varying float seen_;
  varying float turn;
  varying float luck_;
  varying vec3 world;
  void main() {
    // They fall in a box that comes along with whoever looks, and leave it on one side to come in on the other.
    vec3 size = vec3(44.0, 20.0, 44.0);
    float slow = kind > 2.5 ? 0.9 : 1.15;
    vec3 at = position * size;
    at.y -= time * slow * (0.7 + nature.x * 0.6);
    at.x += time * 0.7 + sin(time * (0.6 + nature.y) + nature.z * 40.0) * (kind > 2.5 ? 0.5 : 1.3);
    at.z += cos(time * (0.5 + nature.w) + nature.y * 30.0) * (kind > 2.5 ? 0.5 : 1.1);
    at = mod(at - cameraPosition + size * 0.5, size) - size * 0.5 + cameraPosition;
    world = at;
    vec4 seen = viewMatrix * vec4(at, 1.0);
    float far = -seen.z;
    luck_ = nature.x;
    turn = time * (0.8 + nature.w * 2.0) + nature.z * 60.0;
    seen_ = step(nature.y, amount) * smoothstep(0.4, 2.0, far) * smoothstep(22.0, 15.0, far);
    float wide = kind > 2.5 ? 0.045 + 0.05 * nature.w : 0.11 + 0.08 * nature.w;
    gl_PointSize = seen_ > 0.0 ? clamp(wide * 900.0 / far, 1.0, 46.0) * density : 0.0;
    gl_Position = projectionMatrix * seen;
  }
`;
const fragmentShader = /* glsl */ `
  uniform float kind;
  varying float seen_;
  varying float turn;
  varying float luck_;
  varying vec3 world;
  ${air}
  ${light}
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
    float shape;
    vec3 color;
    if (kind > 2.5) {
      shape = smoothstep(1.0, 0.2, length(p));
      color = vec3(0.9, 0.96, 1.0);
    } else {
      // A petal or a leaf turns in the air, so it is seen from the side now and then.
      p.y /= 0.25 + 0.75 * abs(sin(turn * 1.7));
      float half_ = 0.52 * (1.0 - p.x * p.x);
      shape = smoothstep(0.02, -0.08, abs(p.y) - half_);
      color = kind < 1.5 ? mix(vec3(0.92, 0.50, 0.62), vec3(0.98, 0.74, 0.70), luck_)
                         : mix(vec3(0.62, 0.17, 0.035), vec3(0.85, 0.47, 0.08), luck_);
      color *= 1.0 - 0.35 * smoothstep(0.08, 0.0, abs(p.y));
    }
    color *= skyLight(vec3(0.0, 1.0, 0.0)) * 1.5 + keyLight(vec3(0.0, 1.0, 0.0)) * 0.5 + lampLight(world, vec3(0.0, 1.0, 0.0), 0.9);
    gl_FragColor = vec4(color, shape * seen_);
    ${finish}
  }
`;

/** Petals, leaves or snow, around whoever looks. */
export class Falls {
  readonly points;
  private next: Season["falls"] = "nothing";

  constructor(shared: Air) {
    const luck = createLuck(31);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(Float32Array.from({ length: COUNT * 3 }, luck), 3));
    geometry.setAttribute("nature", new Float32BufferAttribute(Float32Array.from({ length: COUNT * 4 }, luck), 4));
    this.points = new Points(
      geometry,
      paint(shared, {
        uniforms: { density: { value: 1 }, kind: { value: 0 }, amount: { value: 0 } },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  set density(density: number) {
    this.write("density", density);
  }

  private write(name: "density" | "kind" | "amount", value: number) {
    const uniform = this.points.material.uniforms[name];
    if (uniform) uniform.value = value;
  }

  turn(falls: Season["falls"]) {
    this.next = falls;
  }

  update(delta: number, under: boolean) {
    const { uniforms } = this.points.material;
    const now = KINDS[uniforms.kind?.value ?? 0];
    const amount: number = uniforms.amount?.value ?? 0;
    const goal = now === this.next && now !== "nothing" ? 1 : 0;
    const next = amount + Math.sign(goal - amount) * Math.min(Math.abs(goal - amount), delta * 0.45);
    this.write("amount", next);
    if (next === 0 && now !== this.next) this.write("kind", KINDS.indexOf(this.next));
    this.points.visible = next > 0 && !under;
  }
}
