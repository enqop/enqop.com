import { AdditiveBlending, BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Points, Vector3 } from "three";
import { type Air, finish, paint } from "./air";
import type { Walker } from "./walker";

const TAIL = 34;

const vertex = /* glsl */ `
  attribute float age;
  uniform float density;
  uniform float talk;
  varying float glow;
  varying float core;
  void main() {
    vec4 seen = viewMatrix * vec4(position, 1.0);
    core = step(age, 0.001);
    glow = mix(pow(1.0 - age, 2.0) * 0.5, 1.0 + talk * 0.7, core);
    float size = mix(0.07 * (1.0 - age), 0.42 + talk * 0.14, core);
    gl_PointSize = clamp(size * 900.0 / -seen.z, 1.0, 84.0) * density;
    gl_Position = projectionMatrix * seen;
  }
`;
const fragment = /* glsl */ `
  varying float glow;
  varying float core;
  void main() {
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    float far = length(at);
    // An evening star: a point, a soft light, and four rays.
    float rays = exp(-abs(at.x) * 26.0) * exp(-abs(at.y) * 3.6) + exp(-abs(at.y) * 26.0) * exp(-abs(at.x) * 3.6);
    float star = smoothstep(0.13, 0.05, far) * 1.7 + pow(max(1.0 - far, 0.0), 4.0) * 0.5 + rays * 0.5 * (1.0 - far);
    float dust = pow(max(1.0 - far, 0.0), 2.0);
    vec3 color = mix(vec3(0.55, 0.78, 1.0), vec3(0.93, 0.97, 1.0), core);
    gl_FragColor = vec4(color * glow * mix(dust, max(star, 0.0), core), 1.0);
    ${finish}
  }
`;

/** The evening star, which is also the morning star. It flies ahead, and waits. */
export class Vesper {
  readonly points: Points;
  readonly at = new Vector3(0, 17, 118);
  private readonly speed = new Vector3();
  private readonly tail: Vector3[] = [];
  private readonly places: Float32BufferAttribute;
  private readonly uniforms;
  private readonly goal = new Vector3();
  private time = 0;
  private dust = 0;

  constructor(shared: Air) {
    this.tail = Array.from({ length: TAIL }, () => this.at.clone());
    const geometry = new BufferGeometry();
    this.places = new Float32BufferAttribute(new Float32Array((TAIL + 1) * 3), 3);
    this.places.setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", this.places);
    geometry.setAttribute(
      "age",
      new Float32BufferAttribute(
        Array.from({ length: TAIL + 1 }, (_, i) => i / TAIL),
        1,
      ),
    );
    const material = paint(shared, {
      uniforms: { density: { value: 1 }, talk: { value: 0 } },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.uniforms = material.uniforms;
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
  }

  set density(density: number) {
    if (this.uniforms.density) this.uniforms.density.value = density;
  }

  /** `towards` is where it wants to go, and `over` something that can be used here. */
  update(
    delta: number,
    walker: Walker,
    floor: number,
    towards: Vector3 | undefined,
    over: Vector3 | undefined,
    talking: boolean,
  ) {
    this.time += delta;
    const { time, goal, at, speed } = this;
    if (over) goal.set(over.x, over.y + 0.85, over.z);
    else {
      const [ahead, up] = [3.6 + walker.speed * 0.32, 2.7];
      goal.set(walker.x, walker.y + up, walker.z);
      if (towards) {
        const [dx, dz] = [towards.x - walker.x, towards.z - walker.z];
        const far = Math.hypot(dx, dz);
        const share = Math.min(ahead, far) / Math.max(0.1, far);
        goal.x += dx * share;
        goal.z += dz * share;
      } else {
        goal.x += Math.sin(time * 0.7) * 2.4;
        goal.z += Math.cos(time * 0.7) * 2.4;
      }
      goal.y = Math.max(goal.y, floor + 1.6);
    }
    goal.x += Math.sin(time * 1.9) * 0.22;
    goal.y += Math.sin(time * 2.7) * 0.14;
    goal.z += Math.cos(time * 1.6) * 0.22;
    if (at.distanceTo(goal) > 60) at.copy(goal).setY(goal.y + 6);
    // A spring that is a little too eager.
    const step = Math.min(delta, 0.033);
    speed.addScaledVector(goal.sub(at), 34 * step).multiplyScalar(Math.exp(-step * 6.2));
    at.addScaledVector(speed, step);

    this.dust -= delta;
    if (this.dust <= 0) {
      this.dust = 0.028;
      const last = this.tail.pop();
      if (last) this.tail.unshift(last.copy(at));
    }
    this.places.setXYZ(0, at.x, at.y, at.z);
    this.tail.forEach((dust, index) => {
      dust.y -= delta * 0.16;
      this.places.setXYZ(index + 1, dust.x, dust.y, dust.z);
    });
    this.places.needsUpdate = true;
    const { talk } = this.uniforms;
    if (talk) talk.value += ((talking ? 0.6 + 0.4 * Math.sin(time * 11) : 0) - talk.value) * Math.min(1, delta * 8);
  }
}
