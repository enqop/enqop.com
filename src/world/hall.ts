import {
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  RingGeometry,
  ShaderMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createAgents, type Stand } from "./agents";
import { finish, noise } from "./air";
import type { HallAir } from "./hall-air";
import { SHAFT } from "./land";
import { createLuck } from "./luck";

/** The well under the lake: rings of agents, each with one pane of the valley. Heights are in the world. */
export const HALL = {
  radius: 46,
  /** Height of the rim, of the platform in the middle, and of the ceiling. */
  rim: -36,
  floor: -48,
  ceiling: -24,
  rings: 26,
  ring: 2.7,
  around: 240,
} as const;
export const AGENTS = HALL.rings * HALL.around;
export const PLATFORM = 6.5;
/** The lift comes down in the middle of it. */
export const LIFT = 2.7;

/** Heights in here count from the platform. */
const RIM = HALL.rim - HALL.floor;
const DEPTH = HALL.rings * HALL.ring;
const EYES = 1.62;
/** Rings this close to the platform are drawn with every detail. */
const CLOSE = 8;

const inDeep = /* glsl */ `
  uniform vec3 deep;
  varying float scale;
  vec3 inDeep(vec3 color, vec3 world) {
    float far = distance(world, cameraPosition) / scale;
    return mix(color, deep, 1.0 - exp(-pow(far * 0.0062, 1.5)));
  }
`;

const paneVertex = /* glsl */ `
  attribute vec4 pane; // angle, height, luck, luck
  varying vec2 spot;
  varying vec3 local;
  varying vec3 world;
  varying float scale;
  flat varying vec2 nature;
  void main() {
    spot = uv;
    nature = pane.zw;
    scale = length(modelMatrix[0].xyz);
    float wide = position.x * 1.02;
    float angle = pane.x + wide / ${HALL.radius.toFixed(1)};
    local = vec3(sin(angle) * ${HALL.radius.toFixed(1)}, pane.y + position.y * 1.5, cos(angle) * ${HALL.radius.toFixed(1)});
    world = (modelMatrix * vec4(local, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;
const paneFragment = /* glsl */ `
  uniform samplerCube dream;
  uniform float light;
  uniform float power;
  uniform float served;
  uniform float busy;
  uniform float time;
  varying vec2 spot;
  varying vec3 local;
  varying vec3 world;
  flat varying vec2 nature;
  ${noise}
  ${inDeep}
  void main() {
    // Together the panes are the valley, as it looks from the island.
    vec3 way = normalize(local - vec3(0.0, ${EYES.toFixed(2)}, 0.0));
    vec3 color = textureCube(dream, way).rgb * light;
    // Now and then one of them is built again.
    float turn = time * (0.05 + 0.09 * nature.x) + nature.y * 10.0;
    float again = smoothstep(0.93, 0.95, fract(turn)) * busy;
    vec2 cell = abs(fract(spot * vec2(6.0, 8.0)) - 0.5);
    float plan = smoothstep(0.42, 0.5, max(cell.x, cell.y));
    color = mix(color, vec3(0.20, 0.34, 0.46) * (0.12 + plan), again * step(fract(turn * 1.0) * 14.3 - 13.3, 1.0 - spot.y));
    color *= 0.86 + 0.28 * luck(vec2(nature.x * 91.0, floor(time * (1.0 + 5.0 * nature.y)))) * busy + 0.14 * (1.0 - busy);
    // Nobody serves the ones that are dark.
    float line = step(nature.x * 0.98 + 0.01, served);
    float wait = 0.03 + 0.05 * step(0.5, fract(time * 1.4 + nature.y));
    color = mix(vec3(0.7, 0.16, 0.10) * wait, color, line);
    vec2 edge = min(spot, 1.0 - spot);
    color *= smoothstep(0.0, 0.03, min(edge.x, edge.y * 1.4));
    gl_FragColor = vec4(inDeep(color * power, world), 1.0);
    ${finish}
  }
`;

const stoneVertex = /* glsl */ `
  varying vec3 world;
  varying vec3 local;
  varying vec3 side;
  varying float scale;
  void main() {
    scale = length(modelMatrix[0].xyz);
    local = position;
    side = normalize(mat3(modelMatrix) * normal);
    world = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;
/** Dark, and so smooth that the panes can be seen in it. */
const stoneFragment = /* glsl */ `
  uniform samplerCube dream;
  uniform float light;
  uniform float power;
  uniform float gloss;
  uniform float time;
  varying vec3 world;
  varying vec3 local;
  varying vec3 side;
  ${noise}
  ${inDeep}
  void main() {
    vec3 n = normalize(side);
    vec3 way = normalize(world - cameraPosition);
    float bare = pow(max(1.0 - max(dot(n, -way), 0.0), 0.0), 4.0);
    vec3 bent = n + (vec3(noise(local.xz * 3.0), 0.0, noise(local.zx * 3.0 + 7.0)) - vec3(0.5, 0.0, 0.5)) * 0.02 * n.y;
    // Only what lies flat is polished. The walls are rough.
    float flat_ = smoothstep(0.7, 0.95, abs(n.y));
    vec3 back = textureCube(dream, reflect(way, normalize(bent)), mix(5.0, 1.2, flat_)).rgb * light * power;
    vec3 around = textureCube(dream, n, 6.0).rgb * light * power;
    vec3 color = vec3(0.007, 0.008, 0.010) + around * 0.05 + back * (0.05 + 0.75 * bare) * gloss * mix(0.4, 1.0, flat_);
    // Fine lines in the floor, around the lift and out from it.
    float out_ = length(local.xz);
    float floor_ = step(0.9, n.y) * step(abs(local.y), 0.05) * step(out_, ${PLATFORM.toFixed(1)});
    float ring = 1.0 - smoothstep(0.0, fwidth(out_) * 1.2 + 0.006, abs(fract(out_ * 1.25) - 0.5) / 1.25);
    float spoke = 1.0 - smoothstep(0.0, 0.012, abs(fract(atan(local.x, local.z) * 7.6394) - 0.5) * out_ / 7.6394);
    color += vec3(0.30, 0.42, 0.52) * (ring * 0.16 + spoke * 0.05 * step(2.7, out_)) * floor_ * power * gloss;
    gl_FragColor = vec4(inDeep(color, world), 1.0);
    ${finish}
  }
`;
const pitFragment = /* glsl */ `
  uniform float power;
  varying vec3 local;
  varying vec3 world;
  ${inDeep}
  void main() {
    float out_ = length(local.xz) / ${HALL.radius.toFixed(1)};
    vec3 color = mix(vec3(0.045, 0.08, 0.115), vec3(0.004, 0.007, 0.011), smoothstep(0.0, 0.95, out_));
    gl_FragColor = vec4(mix(inDeep(color, world), color, 0.6) * power, 1.0);
    ${finish}
  }
`;
const lightFragment = /* glsl */ `
  uniform float power;
  uniform float strength;
  varying vec3 world;
  ${inDeep}
  void main() {
    gl_FragColor = vec4(inDeep(vec3(0.72, 0.86, 1.0) * strength * power, world), 1.0);
    ${finish}
  }
`;

function createPanes(shared: HallAir) {
  const luck = createLuck(31);
  const panes: number[] = [];
  for (let ring = 0; ring < HALL.rings; ring++)
    for (let i = 0; i < HALL.around; i++)
      panes.push(((i + 0.5) / HALL.around) * Math.PI * 2, RIM - (ring + 0.5) * HALL.ring + 0.18, luck(), luck());
  const plane = new PlaneGeometry(1.06, 1.12).rotateY(Math.PI);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute("position", plane.getAttribute("position"));
  geometry.setAttribute("uv", plane.getAttribute("uv"));
  geometry.setAttribute("pane", new InstancedBufferAttribute(new Float32Array(panes), 4));
  geometry.instanceCount = panes.length / 4;
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({ uniforms: shared, vertexShader: paneVertex, fragmentShader: paneFragment, side: DoubleSide }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** The valley is kept in here: a well, a lift to its middle, and somebody at every pane. */
export class Hall {
  readonly group = new Group();
  private readonly core = new Group();
  private readonly far;
  private readonly near;
  private readonly plain;

  constructor(shared: HallAir) {
    const stone = (gloss: number) =>
      new ShaderMaterial({
        uniforms: { ...shared, gloss: { value: gloss } },
        vertexShader: stoneVertex,
        fragmentShader: stoneFragment,
      });
    const glow = (strength: number) =>
      new ShaderMaterial({
        uniforms: { ...shared, strength: { value: strength } },
        vertexShader: stoneVertex,
        fragmentShader: lightFragment,
      });
    const add = (geometry: BufferGeometry, material: ShaderMaterial) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.core.add(mesh);
      return mesh;
    };

    this.core.add(createPanes(shared));
    const { radius, rings, ring } = HALL;
    const ledges = Array.from({ length: rings }, (_, index) => {
      const y = RIM - (index + 1) * ring + 0.02;
      const top = new RingGeometry(radius - 1.7, radius + 0.4, 240, 1).rotateX(-Math.PI / 2).translate(0, y, 0);
      const front = new CylinderGeometry(radius - 1.7, radius - 1.7, 0.16, 240, 1, true).scale(-1, 1, 1);
      return [top, front.translate(0, y - 0.08, 0)];
    }).flat();
    add(mergeGeometries(ledges), stone(0.5));
    const wall = new CylinderGeometry(radius + 0.4, radius + 0.4, DEPTH + 1, 120, 1, true).scale(-1, 1, 1);
    add(wall.translate(0, RIM - DEPTH / 2, 0), stone(0.2)).material.side = DoubleSide;
    add(new RingGeometry(radius - 1.7, radius + 3, 240).rotateX(-Math.PI / 2).translate(0, RIM + 0.02, 0), stone(0.7));
    add(new TorusGeometry(radius - 1.7, 0.045, 6, 240).rotateX(Math.PI / 2).translate(0, RIM + 0.03, 0), glow(0.8));

    const pit = new ShaderMaterial({ uniforms: shared, vertexShader: stoneVertex, fragmentShader: pitFragment });
    add(new RingGeometry(0.5, radius, 96, 8).rotateX(-Math.PI / 2).translate(0, RIM - DEPTH - 0.4, 0), pit);

    // The platform has a hole in it, where the lift comes down.
    const platform: BufferGeometry[] = [
      new RingGeometry(LIFT, PLATFORM, 96).rotateX(-Math.PI / 2),
      new CylinderGeometry(PLATFORM, PLATFORM * 0.72, 0.9, 96, 1, true).translate(0, -0.45, 0),
      new CylinderGeometry(PLATFORM * 0.72, 0.9, 6, 64, 1, true).translate(0, -3.9, 0),
      new CylinderGeometry(0.9, 0.9, DEPTH, 32, 1, true).translate(0, -6.9 - DEPTH / 2, 0),
    ];
    add(mergeGeometries(platform.map((part) => part.toNonIndexed())), stone(1));
    const edges = [PLATFORM - 0.03, LIFT + 0.03].map((size) =>
      new TorusGeometry(size, 0.02, 6, 160).rotateX(Math.PI / 2).translate(0, 0.012, 0),
    );
    add(mergeGeometries(edges), glow(0.5));

    // Over it is the bottom of the lake, with the shaft in the middle.
    const top = HALL.ceiling - HALL.floor;
    const roof = add(new RingGeometry(SHAFT, radius + 3, 96, 1).rotateX(Math.PI / 2).translate(0, top, 0), stone(0.6));
    roof.material.side = DoubleSide;
    const upper = new CylinderGeometry(radius + 3, radius + 3, top - RIM, 120, 1, true).scale(-1, 1, 1);
    add(upper.translate(0, (top + RIM) / 2, 0), stone(0.3)).material.side = DoubleSide;
    const high = 1.9 - HALL.ceiling;
    const shaft = new CylinderGeometry(SHAFT, SHAFT, high, 64, 1, true).scale(-1, 1, 1).translate(0, top + high / 2, 0);
    add(shaft, stone(0.9)).material.side = DoubleSide;
    const rings_ = Array.from({ length: 9 }, (_, index) =>
      new TorusGeometry(SHAFT - 0.03, 0.03, 6, 80).rotateX(Math.PI / 2).translate(0, top + 0.4 + index * 2.75, 0),
    );
    add(mergeGeometries(rings_), glow(1.1));

    const [near, far]: [Stand[], Stand[]] = [[], []];
    for (let row = 0; row < rings; row++)
      for (let i = 0; i < HALL.around; i++) {
        const angle = ((i + 0.5) / HALL.around) * Math.PI * 2;
        const y = RIM - (row + 1) * ring + 0.03;
        const stand = {
          at: new Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(radius - 0.95).setY(y),
          yaw: angle + Math.PI,
        };
        (row < CLOSE ? near : far).push(stand);
      }
    this.near = createAgents(near, true, shared, createLuck(5));
    this.far = createAgents(far, false, shared, createLuck(6));
    this.plain = createAgents(near, false, shared, createLuck(5));
    this.plain.visible = false;
    this.group.add(this.core, this.near, this.far, this.plain);
    this.group.position.set(0, HALL.floor, 0);
  }

  /** Draws everybody in the simple way, for computers that are slow. */
  set simple(simple: boolean) {
    this.near.visible = !simple;
    this.plain.visible = simple;
  }
}
