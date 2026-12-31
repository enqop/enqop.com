import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createBody } from "./agents";
import { type Air, air, finish, light, noise, paint } from "./air";

const NECK = 1.45;

const vertex = /* glsl */ `
  attribute float head;
  attribute vec4 place; // where they stand, and which way they face
  attribute vec4 state; // awake, here, carries something, luck
  uniform float time;
  uniform vec3 feet;
  varying vec3 at;
  varying vec3 side;
  varying vec3 world;
  varying float part;
  varying float awake;
  varying float here;
  varying float kind;
  ${noise}
  mat2 turn(float angle) { return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)); }
  void main() {
    at = position;
    part = head;
    awake = state.x;
    here = state.y;
    kind = state.w;
    vec3 p = position;
    vec3 n = normal;
    float hand = smoothstep(0.16, 0.42, -p.z) * (1.0 - step(0.5, head));
    float work = 1.0 - awake;
    p.y += hand * 0.03 * sin(time * 1.7 + state.w * 30.0 + sign(p.x)) * work;
    p.y -= hand * 0.42 * awake * (1.0 - state.z);
    p.z += hand * 0.26 * awake * (1.0 - state.z);
    if (head > 1.5) p *= state.z;
    if (head > 0.5 && head < 1.5) {
      float up = atan(feet.y + 1.6 - place.y - ${NECK.toFixed(2)} , distance(feet.xz, place.xz)) * awake * 0.8;
      p.y -= ${NECK.toFixed(2)};
      p.yz = turn(up - 0.1 * work) * p.yz;
      n.yz = turn(up - 0.1 * work) * n.yz;
      p.y += ${NECK.toFixed(2)};
    }
    // The coat of somebody who walks swings a little.
    p.z += 0.05 * sin(time * 5.0 + state.w * 40.0 + p.y * 3.0) * (1.0 - smoothstep(0.0, 0.8, p.y)) * work;
    p.xz = turn(-place.w) * p.xz;
    n.xz = turn(-place.w) * n.xz;
    side = n;
    world = p * (0.95 + 0.1 * state.w) + place.xyz;
    // Somebody who comes or goes does it in slices.
    float slice = floor(position.y * 14.0);
    float slip = (1.0 - here) * step(0.02, here) * step(here, 0.98);
    world.x += (luck(vec2(slice, floor(time * 24.0))) - 0.5) * 1.6 * slip;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    if (here < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const fragment = /* glsl */ `
  uniform float time;
  varying vec3 at;
  varying vec3 side;
  varying vec3 world;
  varying float part;
  varying float awake;
  varying float here;
  varying float kind;
  ${noise}
  ${air}
  ${light}
  void main() {
    if (here < 0.98 && luck(vec2(floor(at.y * 14.0), floor(time * 24.0) + kind)) > here) discard;
    vec3 n = normalize(side);
    vec3 way = normalize(world - cameraPosition);
    vec3 cloth = mix(vec3(0.030, 0.034, 0.044), vec3(0.085, 0.088, 0.098), kind);
    vec3 color = cloth * (skyLight(n) + keyLight(n) + lampLight(world, n, 0.25));
    float rim = pow(max(1.0 - abs(dot(n, way)), 0.0), 3.0);
    color += rim * mix(vec3(0.045, 0.060, 0.085), vec3(0.60, 0.34, 0.18) * max(dot(n, sun) + 0.4, 0.0), dawn);
    // A face is an oval of light, and there is nothing in it.
    vec2 spot = vec2(at.x / 0.075, (at.y - 1.615) / 0.115);
    float face = step(0.5, part) * step(part, 1.5) * step(at.z, -0.02) * (1.0 - smoothstep(0.72, 1.0, length(spot)));
    color = mix(color, vec3(0.80, 0.92, 1.0) * (0.22 + 1.7 * awake), face);
    if (part > 1.5) {
      vec2 cell = abs(fract(at.xy * vec2(9.0, 9.0)) - 0.5);
      float beat = step(0.45, luck(floor(at.xy * 9.0) + floor(time * 2.0 + kind * 9.0)));
      color = vec3(0.35, 0.72, 1.0) * (0.35 + 1.5 * beat * step(max(cell.x, cell.y), 0.36));
    }
    gl_FragColor = vec4(inAir(color, world), 1.0);
    ${finish}
  }
`;

export interface Person {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** From 0 for at work to 1 for looking at the visitor. */
  awake: number;
  /** From 0 for not there to 1. */
  here: number;
  /** Whether they carry a piece of the world. */
  carries: boolean;
}

/** Agents outside of the hall. They have no name, and nobody has seen all of them. */
export class People {
  readonly mesh: Mesh<InstancedBufferGeometry>;
  private readonly places: InstancedBufferAttribute;
  private readonly states: InstancedBufferAttribute;

  constructor(shared: Air, count: number, fine: boolean) {
    const body = createBody(fine);
    const pane = new PlaneGeometry(0.5, 0.36).translate(0, 1.1, -0.46).toNonIndexed().deleteAttribute("uv");
    pane.setAttribute("head", new Float32BufferAttribute(new Float32Array(6).fill(2), 1));
    const shape = mergeGeometries([body, pane]);
    const geometry = new InstancedBufferGeometry();
    for (const name of ["position", "normal", "head"]) geometry.setAttribute(name, shape.getAttribute(name));
    this.places = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.states = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute("place", this.places);
    geometry.setAttribute("state", this.states);
    geometry.instanceCount = count;
    this.mesh = new Mesh(geometry, paint(shared, { vertexShader: vertex, fragmentShader: fragment, side: 2 }));
    this.mesh.frustumCulled = false;
  }

  set(index: number, { x, y, z, yaw, awake, here, carries }: Person) {
    this.places.setXYZW(index, x, y, z, yaw);
    this.states.setXYZW(index, awake, here, carries ? 1 : 0, (index * 0.618) % 1);
    this.places.needsUpdate = this.states.needsUpdate = true;
  }

  set count(count: number) {
    this.mesh.geometry.instanceCount = count;
  }
}
