import {
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  type ShaderMaterial,
} from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { type Air, air, finish, ground, light, noise, paint, skin, snow, snowColor } from "./air";
import { type Land, SIZE, spots } from "./land";
import { createLuck } from "./luck";
import type { Solid } from "./walker";

const grassVertex = /* glsl */ `
  attribute vec4 place; // where in the patch from 0 to 1, luck, luck
  uniform float time;
  uniform float wind;
  uniform float reach;
  uniform float wide;
  uniform float tall;
  uniform float inner;
  uniform vec3 feet;
  uniform vec4 will[4];
  varying vec3 world;
  varying vec3 side;
  varying float up;
  varying float tone;
  ${noise}
  ${ground}
  void main() {
    // The patch comes along with whoever looks at it, and every blade stays where it is.
    vec2 root = (place.xy + floor(cameraPosition.xz / reach - place.xy + 0.5)) * reach;
    vec4 here = landAt(root);
    float thick = noise(root * 0.13 + 3.0);
    float height = tall * (0.45 + 0.75 * place.z) * (0.4 + 0.95 * thick) * smoothstep(0.25, 0.9, here.a);
    float away = distance(root, cameraPosition.xz);
    // Most of it lies under the snow.
    height *= 1.0 - will[3].a * (0.42 + 0.3 * place.w);
    height *= 1.0 - smoothstep(reach * 0.34, reach * 0.5, away);
    // The wide blades only stand where they look narrow.
    height *= smoothstep(inner * 0.6, inner + 0.01, away);
    up = uv.y;
    float turn = place.w * 6.2831;
    vec2 across = vec2(cos(turn), sin(turn));
    vec2 facing = vec2(-across.y, across.x);
    float gust = clouds(root * 0.05 - vec2(time * 0.34, time * -0.12));
    float flutter = sin(time * (2.0 + place.z * 2.0) + place.w * 40.0 + root.x) * 0.05;
    float bend = (0.16 + 0.32 * place.w) + wind * (gust * 1.05 - 0.3 + flutter);
    vec2 lean = normalize(facing + vec2(0.9, -0.3) * wind) * bend * up * up * height;
    // Grass makes way for whoever walks through it.
    vec2 off = root - feet.xz;
    float near = length(off);
    float pressed = (1.0 - smoothstep(0.15, 0.95, near)) * (1.0 - smoothstep(0.3, 1.2, abs(feet.y - here.r)));
    lean += off / max(near, 0.05) * pressed * height * up * 0.9;
    height *= 1.0 - pressed * 0.62;
    vec3 at = vec3(root.x, 0.0, root.y);
    at.xz += across * position.x * wide * (0.6 + 0.8 * place.z) * (1.0 - up * up * 0.92) + lean;
    at.y = here.r - 0.03 + up * height * (1.0 - bend * bend * 0.22 * up);
    world = at;
    side = normalize(vec3(facing.x, 0.55, facing.y));
    tone = thick * 0.6 + place.z * 0.4;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
    // What has no height is not drawn at all.
    if (height < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const grassFragment = /* glsl */ `
  varying vec3 world;
  varying vec3 side;
  varying float up;
  varying float tone;
  ${air}
  ${light}
  void main() {
    vec3 way = normalize(world - cameraPosition);
    vec3 blade = mix(vec3(0.075, 0.120, 0.062), vec3(0.200, 0.235, 0.110), tone) * (0.16 + 0.84 * up);
    blade = tinted(blade, seasonAt(0, world.xz));
    blade = mix(blade, ${snowColor} * 0.85, seasonAt(3, world.xz).a * (0.25 + 0.55 * up));
    vec3 facing = side * sign(-dot(side, way));
    vec3 color = blade * (skyLight(vec3(facing.x * 0.4, 0.9, facing.z * 0.4)) + keyLight(facing) * 0.5);
    // Light that comes through a blade from behind it.
    float through = pow(max(dot(way, sun), 0.0), 3.0) * up;
    color += blade * mix(vec3(0.30, 0.13, 0.06), vec3(3.4, 1.9, 0.75), dawn) * through * (1.0 - day);
    color += blade * vec3(1.5, 1.6, 0.8) * pow(max(dot(way, noon), 0.0), 2.0) * up * day;
    color += blade * lampLight(world, facing, 0.8) * 1.2;
    color += waveLight(world.xz) * (0.3 + up);
    gl_FragColor = vec4(inAir(color, world), 1.0);
    ${finish}
  }
`;

interface Sowing {
  count: number;
  reach: number;
  wide: number;
  tall: number;
  inner: number;
}

function sow(shared: Air, { count, reach, wide, tall, inner }: Sowing) {
  const blade = new PlaneGeometry(1, 1, 1, 4).translate(0, 0.5, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.index = blade.index;
  geometry.setAttribute("position", blade.getAttribute("position"));
  geometry.setAttribute("uv", blade.getAttribute("uv"));
  const places = Float32Array.from({ length: count * 4 }, createLuck(count));
  geometry.setAttribute("place", new InstancedBufferAttribute(places, 4));
  geometry.instanceCount = count;
  const mesh = new Mesh<InstancedBufferGeometry, ShaderMaterial>(
    geometry,
    paint(shared, {
      uniforms: { reach: { value: reach }, wide: { value: wide }, tall: { value: tall }, inner: { value: inner } },
      vertexShader: grassVertex,
      fragmentShader: grassFragment,
      side: DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** Grass around whoever looks at it. */
export class Grass {
  readonly layers;

  constructor(shared: Air) {
    this.layers = [
      sow(shared, { count: 92_000, reach: 36, wide: 0.03, tall: 0.52, inner: 0 }),
      sow(shared, { count: 60_000, reach: 150, wide: 0.11, tall: 0.75, inner: 14 }),
    ];
  }

  /** `share` of it, for computers that are slow. */
  set share(share: number) {
    for (const { geometry } of this.layers)
      geometry.instanceCount = Math.round(geometry.getAttribute("place").count * share);
  }
}

/** A pine, with branches that hang a little. */
function growPine() {
  const luck = createLuck(77);
  const trunk = new CylinderGeometry(0.07, 0.24, 3, 6, 1, true).translate(0, 1.4, 0);
  const parts: BufferGeometry[] = [trunk];
  const tiers = 7;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const [radius, height] = [2.15 * (1 - t) ** 0.85 + 0.34, 2.3 - t * 0.8];
    const tier = new ConeGeometry(radius, height, 11, 1, true).rotateY(luck() * 6);
    const at = tier.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      if (at.getY(k) > 0) continue;
      const reach = 0.72 + luck() * 0.42;
      at.setXYZ(k, at.getX(k) * reach, at.getY(k) - luck() * 0.35, at.getZ(k) * reach);
    }
    parts.push(tier.translate((luck() - 0.5) * 0.14, 1.9 + t * 7.1, (luck() - 0.5) * 0.14));
  }
  const pine = mergeGeometries(parts.map((part) => part.toNonIndexed()));
  pine.computeVertexNormals();
  return pine;
}

const pineColor = /* glsl */ `
  float needles = smoothstep(0.4, 1.6, inWorld.y - trunk);
  diffuseColor.rgb = mix(vec3(0.050, 0.036, 0.027), tinted(mix(vec3(0.020, 0.042, 0.032), vec3(0.036, 0.066, 0.040), kind) * (0.9 + 0.9 * seasonAt(1, inWorld.xz).a), seasonAt(1, inWorld.xz)), needles);
  diffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor}, snowOn(inWorld) * needles * 0.85);
`;

export interface Tree {
  x: number;
  y: number;
  z: number;
  size: number;
  yaw: number;
}

/** All the pines. Any of them can be replaced while somebody looks at it. */
export class Forest {
  readonly mesh: InstancedMesh;
  readonly trees: Tree[] = [];
  readonly solids: Solid[] = [];
  private readonly pose = new Object3D();

  constructor(shared: Air, land: Land) {
    const luck = createLuck(4711);
    for (let tries = 0; tries < 60_000 && this.trees.length < 620; tries++) {
      const [x, z] = [(luck() - 0.5) * SIZE * 0.8, (luck() - 0.5) * SIZE * 0.8];
      if (luck() > land.read(x, z, "forest") * 0.9) continue;
      if (land.normal(x, z)[1] < 0.72) continue;
      const size = 0.7 + luck() ** 2 * 0.85;
      if (this.trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 2.6 + size)) continue;
      this.trees.push({ x, y: land.height(x, z) - 0.15, z, size, yaw: luck() * 6.28 });
    }
    const material = skin(new MeshLambertMaterial(), shared, {
      before: `varying float trunk;\nvarying float kind;\n${noise}\n${snow}`,
      color: pineColor,
    });
    const patch = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      patch.call(material, shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", "varying float trunk;\nvarying float kind;\nvoid main() {")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\ntrunk = instanceMatrix[3].y;\nkind = fract(instanceMatrix[3].x * 0.37);",
        );
    };
    this.mesh = new InstancedMesh(growPine(), material, this.trees.length);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.trees.forEach((tree, index) => {
      this.set(index, tree);
      this.solids.push({ x: tree.x, z: tree.z, wide: 0.24 * tree.size, deep: 0.24, round: true, bottom: -99, top: 99 });
    });
  }

  set(index: number, { x, y, z, size, yaw }: Tree) {
    this.pose.position.set(x, y, z);
    this.pose.rotation.y = yaw;
    this.pose.scale.set(size, size * (0.9 + (yaw % 0.4)), size);
    this.pose.updateMatrix();
    this.mesh.setMatrixAt(index, this.pose.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Stones on the shore and on the slopes. */
export function createRocks(shared: Air, land: Land) {
  const luck = createLuck(99);
  const rock = mergeVertices(new IcosahedronGeometry(1, 2).deleteAttribute("uv").deleteAttribute("normal"));
  const at = rock.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const out = 0.8 + 0.22 * Math.sin(x * 3.1 + y * 2.3) * Math.cos(z * 2.7 - x) + (luck() - 0.5) * 0.16;
    at.setXYZ(i, x * out, y * out * 0.72, z * out);
  }
  const shape = rock.toNonIndexed();
  shape.computeVertexNormals();
  const pose = new Object3D();
  const [places, solids]: [Object3D["matrix"][], Solid[]] = [[], []];
  for (let tries = 0; tries < 6000 && places.length < 210; tries++) {
    const [turn, out] = [luck() * 6.283, 46 + luck() ** 0.7 * 160];
    const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
    const height = land.height(x, z);
    const shore = height > -1.2 && height < 1.1;
    const slope = land.normal(x, z)[1] < 0.86;
    if (!(shore ? luck() < 0.8 : slope && out < 172 && luck() < 0.4) || land.read(x, z, "path") > 0.02) continue;
    if (Object.values(spots).some((spot) => Math.hypot(spot.x - x, spot.z - z) < spot.radius)) continue;
    const size = (shore ? 0.3 : 0.6) + luck() ** 3 * (shore ? 1.5 : 3.4);
    pose.position.set(x, height - size * (shore ? 0.2 : 0.5), z);
    pose.rotation.set(luck() - 0.5, luck() * 6, luck() - 0.5);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    places.push(pose.matrix.clone());
    if (size > 0.6)
      solids.push({ x, z, wide: size * 0.78, deep: 0, round: true, bottom: -99, top: height + size * 0.42 });
  }
  const mesh = new InstancedMesh(
    shape,
    skin(new MeshLambertMaterial({ color: 0x4a4e57 }), shared, {
      before: `${noise}\n${snow}`,
      color: `diffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor}, snowOn(inWorld));`,
    }),
    places.length,
  );
  places.forEach((matrix, index) => {
    mesh.setMatrixAt(index, matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return { mesh, solids };
}
