import {
  type BufferGeometry,
  CapsuleGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  type Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { finish } from "./air";
import type { HallAir } from "./hall-air";

/** Height of the neck, around which a head turns. */
const NECK = 1.45;

const vertex = /* glsl */ `
  attribute float head;
  attribute vec4 place; // where they stand, and which way they face
  attribute vec2 nature; // luck, luck
  uniform float time;
  uniform float turned;
  uniform float busy;
  uniform vec3 target;
  varying vec3 at;
  varying vec3 side;
  varying vec3 world;
  varying float isHead;
  varying float awake;
  varying float scale;
  mat2 turn(float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
  }
  void main() {
    at = position;
    scale = length(modelMatrix[0].xyz);
    isHead = head;
    vec3 p = position;
    vec3 n = normal;
    float size = 0.94 + 0.12 * nature.x;
    // They all turn at once. Only a few need a moment longer.
    float late = nature.y * nature.y * 0.12;
    float share = clamp((turned - late) / (1.0 - 0.12), 0.0, 1.0);
    share = share * share * (3.0 - 2.0 * share);
    awake = share;
    vec2 to = target.xz - place.xz;
    float towards = atan(-to.x, -to.y);
    float way = atan(sin(towards - place.w), cos(towards - place.w));

    float work = busy * (1.0 - share);
    float sway = sin(time * (0.7 + nature.x) + nature.y * 40.0) * work;
    // Hands move over the pane.
    float hand = smoothstep(0.16, 0.42, -p.z) * (1.0 - head);
    p.y += hand * 0.07 * sin(time * (1.6 + nature.y * 2.2) + sign(p.x) * 1.4 + nature.x * 30.0) * work;
    p.x += hand * 0.05 * sin(time * (1.1 + nature.x * 1.7) + sign(p.x) * 0.8 + nature.y * 30.0) * work;
    // And fall when they turn around.
    p.y -= hand * 0.42 * share;
    p.z += hand * 0.26 * share;

    if (head > 0.5) {
      float up = atan(target.y - (place.y + ${NECK.toFixed(2)}), length(to)) * share;
      float nod = 0.12 * (1.0 - share) + 0.05 * sway - up;
      p.y -= ${NECK.toFixed(2)};
      p.yz = turn(-nod) * p.yz;
      n.yz = turn(-nod) * n.yz;
      p.y += ${NECK.toFixed(2)};
      float look = sway * 0.35;
      p.xz = turn(-look) * p.xz;
      n.xz = turn(-look) * n.xz;
    }
    float yaw = place.w + way * share + sway * 0.05;
    p.xz = turn(-yaw) * p.xz;
    n.xz = turn(-yaw) * n.xz;
    side = normalize(mat3(modelMatrix) * n);
    vec4 seen = modelMatrix * vec4(p * size + place.xyz, 1.0);
    world = seen.xyz;
    gl_Position = projectionMatrix * viewMatrix * seen;
  }
`;
const fragment = /* glsl */ `
  uniform samplerCube dream;
  uniform float light;
  uniform float power;
  uniform vec3 deep;
  uniform vec3 own;
  varying vec3 at;
  varying vec3 side;
  varying vec3 world;
  varying float isHead;
  varying float awake;
  varying float scale;
  void main() {
    vec3 n = normalize(side);
    vec3 way = normalize(world - cameraPosition);
    // The panes light everybody from where they are looking.
    vec3 around = textureCube(dream, n, 5.0).rgb * light * power;
    float rim = pow(max(1.0 - abs(dot(n, way)), 0.0), 2.2);
    // The large one is only an outline. The small one has to be found.
    float large = smoothstep(1.0, 3.0, scale);
    float small = 1.0 - smoothstep(0.1, 0.9, scale);
    vec3 color = vec3(0.006, 0.007, 0.009) * (1.0 - large) + around * (0.07 + 0.55 * rim) * (1.0 - 0.93 * large);
    color += own * (0.012 * (1.0 - large) + 0.45 * small + 1.1 * rim * rim);
    // A face is an oval of light, and there is nothing in it.
    vec2 spot = vec2(at.x / 0.075, (at.y - 1.615) / 0.115);
    float face = isHead * step(at.z, -0.02) * (1.0 - smoothstep(0.72, 1.0, length(spot)));
    color = mix(color, vec3(0.80, 0.92, 1.0) * (0.10 + 2.1 * awake), face);
    float far = distance(world, cameraPosition) / scale;
    color = mix(color, deep, 1.0 - exp(-pow(far * 0.0062, 1.5)));
    gl_FragColor = vec4(color, 1.0);
    ${finish}
  }
`;

const mark = (geometry: BufferGeometry, head: number) => {
  geometry.setAttribute(
    "head",
    new Float32BufferAttribute(new Float32Array(geometry.getAttribute("position").count).fill(head), 1),
  );
  return geometry;
};

/** Somebody without a name: a body in one piece, two arms, and a head with a face of light. Looks north. */
export function createBody(fine: boolean) {
  const [round, turns] = fine ? [14, 6] : [6, 2];
  const outline = (
    fine
      ? [
          [0.001, 0],
          [0.13, 0.0],
          [0.115, 0.25],
          [0.13, 0.62],
          [0.155, 0.86],
          [0.14, 1.02],
          [0.17, 1.22],
          [0.2, 1.34],
          [0.17, 1.41],
          [0.07, 1.45],
          [0.05, 1.5],
          [0.05, 1.54],
        ]
      : [
          [0.13, 0.0],
          [0.13, 0.62],
          [0.15, 0.95],
          [0.2, 1.33],
          [0.05, 1.46],
          [0.05, 1.54],
        ]
  ).map(([x = 0, y = 0]) => new Vector2(x, y));
  const body = new LatheGeometry(outline, round).scale(1, 1, 0.62);
  const arm = (side: number) => {
    const upper = new CapsuleGeometry(0.043, 0.28, turns, round / 2);
    upper
      .translate(0, -0.14, 0)
      .rotateX(0.5)
      .rotateZ(side * 0.16);
    upper.translate(side * 0.205, 1.35, 0);
    const lower = new CapsuleGeometry(0.036, 0.27, turns, round / 2);
    lower
      .translate(0, -0.135, 0)
      .rotateX(1.62)
      .rotateZ(side * -0.1);
    lower.translate(side * 0.25, 1.09, -0.15);
    return [upper, lower];
  };
  const head = new SphereGeometry(1, round, fine ? 14 : 6).scale(0.098, 0.14, 0.118).translate(0, 1.62, 0);
  const parts = [body, ...arm(-1), ...arm(1)].map((part) => mark(part, 0));
  return mergeGeometries([...parts, mark(head, 1)].map((part) => part.toNonIndexed().deleteAttribute("uv")));
}

export interface Stand {
  at: Vector3;
  yaw: number;
}

/** Many of them, drawn in one go. */
export function createAgents(stands: readonly Stand[], fine: boolean, shared: HallAir, luck: () => number) {
  const body = createBody(fine);
  const geometry = new InstancedBufferGeometry();
  for (const name of ["position", "normal", "head"]) geometry.setAttribute(name, body.getAttribute(name));
  geometry.setAttribute(
    "place",
    new InstancedBufferAttribute(new Float32Array(stands.flatMap(({ at, yaw }) => [at.x, at.y, at.z, yaw])), 4),
  );
  geometry.setAttribute(
    "nature",
    new InstancedBufferAttribute(Float32Array.from({ length: stands.length * 2 }, luck), 2),
  );
  geometry.instanceCount = stands.length;
  const material = new ShaderMaterial({ uniforms: shared, vertexShader: vertex, fragmentShader: fragment });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
