import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  Points,
  type ShaderMaterial,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Air, finish, LAMPS, paint, skin } from "./air";
import { type Land, paths, spots } from "./land";
import type { Solid } from "./walker";

const TALL = 3.2;
export const WARM = new Color(1, 0.6, 0.27);
const ALARM = new Color(1, 0.16, 0.08);
const FAR = 44;

const haloVertex = /* glsl */ `
  attribute float strength;
  uniform float density;
  uniform float power;
  uniform float bright;
  varying float glow;
  void main() {
    vec4 seen = viewMatrix * vec4(position, 1.0);
    float far = -seen.z;
    glow = strength * power * smoothstep(1.0, 9.0, far) * exp(-far * 0.0045) * (1.0 - bright * 0.85);
    gl_PointSize = clamp(1500.0 / far, 3.0, 130.0) * density;
    gl_Position = projectionMatrix * seen;
  }
`;
const haloFragment = /* glsl */ `
  uniform vec3 lampColor;
  varying float glow;
  void main() {
    float far = length(gl_PointCoord - 0.5) * 2.0;
    float shape = pow(max(1.0 - far, 0.0), 3.4) * 0.30;
    gl_FragColor = vec4(lampColor * shape * glow, 1.0);
    ${finish}
  }
`;

export interface Glow {
  at: Vector3;
  /** 1 for a lamp on the road. */
  strength: number;
  /** Without a halo around it. */
  bare?: boolean;
}

/** Every lamp on every road. They hang on the shop at the shore: when it struggles, the valley can see it. */
export class Lamps {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  /** Lamps, windows, and whatever else is warm. */
  readonly glows: Glow[] = [];
  /** From 0 for dark to 1. */
  power = 1;
  /** From 0 to 1: how much is wrong. */
  alarm = 0;
  /** Where the lamps on the roads stand. They are the first of the glows, in the same order. */
  readonly posts: Vector3[] = [];
  /** The colour of all of them, which goes with the season. */
  readonly warm = WARM.clone();
  private readonly bulbs: InstancedMesh;
  private readonly shared: Air;
  private readonly bulb = new MeshBasicMaterial();
  private readonly lights = Array.from({ length: LAMPS }, () => new PointLight(WARM, 0, 26, 1.7));
  private halos: Points<BufferGeometry, ShaderMaterial> | undefined;

  constructor(shared: Air, land: Land) {
    this.shared = shared;
    const iron = skin(new MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.6, metalness: 0.5 }), shared);
    const post = mergeGeometries(
      [
        new CylinderGeometry(0.035, 0.06, TALL, 8).translate(0, TALL / 2, 0),
        new CylinderGeometry(0.11, 0.14, 0.16, 8).translate(0, 0.08, 0),
        new BoxGeometry(0.34, 0.03, 0.34).translate(0, TALL + 0.32, 0),
        new BoxGeometry(0.24, 0.03, 0.24).translate(0, TALL, 0),
      ].map((shape) => shape.toNonIndexed()),
    );
    const places = this.along();
    const posts = new InstancedMesh(post, iron, places.length);
    this.bulbs = new InstancedMesh(
      new RoundedBoxGeometry(0.2, 0.27, 0.2, 2, 0.03),
      skin(this.bulb, shared),
      places.length,
    );
    posts.castShadow = true;
    const { bulbs } = this;
    posts.frustumCulled = bulbs.frustumCulled = false;
    places.forEach(([x, z], index) => {
      const y = land.height(x, z) - 0.05;
      posts.setMatrixAt(index, new Matrix4().makeTranslation(x, y, z));
      bulbs.setMatrixAt(index, new Matrix4().makeTranslation(x, y + TALL + 0.16, z));
      this.solids.push({ x, z, wide: 0.09, deep: 0.09, round: true, bottom: -99, top: 99 });
      this.posts.push(new Vector3(x, y, z));
      this.glows.push({ at: new Vector3(x, y + TALL + 0.16, z), strength: 1 });
    });
    this.group.add(posts, bulbs, ...this.lights);
  }

  /** Beside every road. Around the lake there is one for every ten degrees. */
  private along() {
    const places: [number, number][] = [];
    for (let i = 0; i < 36; i++) {
      const angle = ((i + 0.5) / 36) * Math.PI * 2;
      const [x, z] = [Math.sin(angle) * 78.8, Math.cos(angle) * 78.8];
      if (Math.abs(x) > 6 || z < 0) places.push([x, z]);
    }
    for (const line of paths.slice(1)) {
      let [left, turn] = [7, 1];
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        if (!a || !b) continue;
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const long = Math.hypot(dx, dz);
        for (; left < long; left += 12.5) {
          const [x, z] = [a[0] + (dx * left) / long, a[1] + (dz * left) / long];
          turn = -turn;
          const place = [x + (dz / long) * 2.3 * turn, z - (dx / long) * 2.3 * turn] as [number, number];
          const free = Object.values(spots).every(
            (spot) => Math.hypot(place[0] - spot.x, place[1] - spot.z) > spot.radius + 1,
          );
          if (free && Math.hypot(...place) > 66 && places.every(([u, v]) => Math.hypot(u - place[0], v - place[1]) > 5))
            places.push(place);
        }
        left -= long;
      }
    }
    return places;
  }

  /** After something that glows has been added. */
  finish() {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(
        this.glows.flatMap(({ at }) => at.toArray()),
        3,
      ),
    );
    geometry.setAttribute(
      "strength",
      new Float32BufferAttribute(
        this.glows.map(({ strength, bare }) => (bare ? 0 : strength)),
        1,
      ),
    );
    if (this.halos) {
      this.halos.geometry.dispose();
      this.halos.geometry = geometry;
      return;
    }
    this.halos = new Points(
      geometry,
      paint(this.shared, {
        uniforms: { density: { value: 1 }, power: { value: 1 } },
        vertexShader: haloVertex,
        fragmentShader: haloFragment,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.halos.frustumCulled = false;
    this.group.add(this.halos);
  }

  set density(density: number) {
    const uniform = this.halos?.material.uniforms.density;
    if (uniform) uniform.value = density;
  }

  /** One lamp on its own, from 0 for dark to 1. */
  dim(index: number, share: number) {
    const [glow, post] = [this.glows[index], this.posts[index]];
    if (!glow || !post) return;
    glow.strength = share;
    const size = Math.max(0.001, share);
    this.bulbs.setMatrixAt(
      index,
      new Matrix4().makeScale(size, size, size).setPosition(post.x, post.y + TALL + 0.16, post.z),
    );
    this.bulbs.instanceMatrix.needsUpdate = true;
    const strength = this.halos?.geometry.getAttribute("strength");
    strength?.setX(index, share);
    if (strength) strength.needsUpdate = true;
  }

  /** How bright all of them are now, with the unrest in it. */
  get bright() {
    const { time } = this.shared;
    const unrest =
      this.alarm * (0.3 * Math.sin(time.value * 23) * Math.sin(time.value * 7.3) + 0.2 * Math.sin(time.value * 3.1));
    return Math.max(0.02, this.power * (1 - this.alarm * 0.42 + unrest));
  }

  update(eye: Vector3) {
    const { shared, bright } = this;
    shared.lampColor.value.copy(this.warm).lerp(ALARM, this.alarm);
    this.bulb.color.copy(shared.lampColor.value).multiplyScalar(0.05 + bright * 2.6 * (1 - shared.bright.value * 0.85));
    const power = this.halos?.material.uniforms.power;
    if (power) power.value = bright;

    const near = this.glows
      .map((glow) => ({ glow, far: glow.at.distanceTo(eye) }))
      .sort((a, b) => a.far - b.far)
      .slice(0, LAMPS + 1);
    // One lamp goes out slowly before another one comes in its place.
    const last = near[LAMPS]?.far ?? FAR;
    for (const [i, light] of this.lights.entries()) {
      const found = near[i];
      const slot = shared.lamps.value[i];
      if (!found || !slot) continue;
      const { glow, far } = found;
      const share = Math.min(1, (last - far) / 5) * Math.max(0, Math.min(1, (FAR - far) / 8));
      const strength = share * glow.strength * bright * (1 - shared.bright.value * 0.8);
      light.position.copy(glow.at);
      light.color.copy(shared.lampColor.value);
      light.intensity = strength * 22;
      slot.set(glow.at.x, glow.at.y, glow.at.z, strength);
    }
  }
}
