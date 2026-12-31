import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CircleGeometry,
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  DataUtils,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PlaneGeometry,
  Points,
  RGBAFormat,
  type ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from "three";
import { type Air, air, finish, ground, light, MOON, NOON, noise, paint, SUN, skin, snowColor } from "./air";
import { CELLS, type Land, SHAFT, SIZE, WATER } from "./land";
import { createLuck } from "./luck";
import { createRocks, Forest, Grass } from "./plants";
import type { Solid } from "./walker";

/** Lights far away that the lake shows. */
const GLINTS = 4;

const wayVertex = /* glsl */ `
  varying vec3 way;
  void main() {
    way = position;
    gl_Position = projectionMatrix * viewMatrix * vec4(position * 900.0 + cameraPosition, 1.0);
  }
`;
const skyFragment = /* glsl */ `
  varying vec3 way;
  uniform float time;
  ${noise}
  ${air}
  void main() {
    vec3 at = normalize(way);
    vec3 color = skyAt(at);
    // Long clouds that are lit from below, by a sun that is not there yet.
    vec2 p = at.xz / (abs(at.y) + 0.16);
    float veil = clouds(vec2(p.x * 0.7 + p.y * 0.3, p.y * 1.9 - p.x * 0.4) + time * 0.004);
    float wisp = smoothstep(0.46, 0.80, veil) * smoothstep(0.015, 0.22, at.y);
    float side = pow(max(dot(normalize(at.xz), normalize(sun.xz)), 0.0) , 2.0);
    vec3 lit = mix(mix(vec3(0.028, 0.034, 0.052), vec3(0.24, 0.085, 0.045), side * exp(-at.y * 4.0)),
                   mix(vec3(0.60, 0.42, 0.42), vec3(1.25, 0.52, 0.24), side * exp(-at.y * 2.5)), dawn);
    lit = mix(lit, vec3(1.15, 1.17, 1.2), day);
    color = mix(color, lit, wisp * mix(0.62, 0.8, day));
    float disc = dot(at, sun);
    color += vec3(1.0, 0.70, 0.40) * smoothstep(0.99955, 0.9997, disc) * dawn * (1.0 - day) * 9.0;
    color += vec3(1.0, 0.95, 0.85) * smoothstep(0.9994, 0.9996, dot(at, noon)) * day * 8.0;
    float crescent = smoothstep(0.99945, 0.9996, dot(at, moon)) * (1.0 - smoothstep(0.99925, 0.9995, dot(at, normalize(moon + vec3(0.014, 0.008, -0.004)))));
    color += vec3(0.86, 0.92, 1.0) * crescent * mix(1.6, 0.25, dawn) * (1.0 - day * 0.8);
    gl_FragColor = vec4(color + (luck(gl_FragCoord.xy) - 0.5) * 0.003, 1.0);
    ${finish}
  }
`;

const starVertex = /* glsl */ `
  attribute vec2 nature; // how bright, luck
  uniform float time;
  uniform float density;
  uniform float bright;
  varying float glow;
  void main() {
    glow = nature.x * (0.72 + 0.28 * sin(time * (1.0 + nature.y * 3.0) + nature.y * 60.0));
    glow *= smoothstep(0.03, 0.35, position.y) * (1.0 - smoothstep(0.1, 0.75, bright));
    gl_PointSize = (1.1 + nature.x * 2.0) * density;
    gl_Position = projectionMatrix * viewMatrix * vec4(position * 850.0 + cameraPosition, 1.0);
  }
`;
const starFragment = /* glsl */ `
  varying float glow;
  void main() {
    float shape = 1.0 - smoothstep(0.2, 0.5, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vec3(0.86, 0.92, 1.0) * glow * shape, 1.0);
    ${finish}
  }
`;

/** What the ground is made of: grass, a path, sand at the water, and rock where it is steep. */
const soil = /* glsl */ `
  if (dot(inWorld.xz, inWorld.xz) < ${(SHAFT * SHAFT).toFixed(2)}) discard;
  vec4 here = landAt(inWorld.xz);
  float e = 1.6;
  vec3 up = normalize(vec3(landAt(inWorld.xz - vec2(e, 0.0)).r - landAt(inWorld.xz + vec2(e, 0.0)).r, 2.0 * e,
                           landAt(inWorld.xz - vec2(0.0, e)).r - landAt(inWorld.xz + vec2(0.0, e)).r));
  float rough_ = clouds(inWorld.xz * 0.9);
  float large = clouds(inWorld.xz * 0.045);
  float fine = noise(inWorld.xz * 6.0) * 0.5 + noise(inWorld.xz * 19.0) * 0.5;
  float pebble = smoothstep(0.62, 0.95, noise(inWorld.xz * 15.0 + 4.0)) * 0.8;
  vec3 grass = mix(vec3(0.026, 0.042, 0.022), vec3(0.062, 0.078, 0.036), large) * (0.6 + 0.8 * rough_);
  grass *= 1.0 + day * vec3(0.95, 1.05, 0.45);
  grass = tinted(grass, seasonAt(0, inWorld.xz));
  vec3 dirt = mix(vec3(0.060, 0.050, 0.042), vec3(0.135, 0.115, 0.095), rough_) * (0.55 + 0.8 * fine) + pebble * vec3(0.05, 0.05, 0.052);
  vec3 sand = mix(vec3(0.075, 0.070, 0.062), vec3(0.120, 0.110, 0.095), rough_);
  float strata = clouds(vec2(inWorld.x * 0.05 + inWorld.z * 0.05, inWorld.y * 0.42 + large * 3.0));
  vec3 rock = mix(vec3(0.040, 0.043, 0.052), vec3(0.120, 0.122, 0.132), strata * 0.7 + rough_ * 0.3);
  // By day the walls of the valley are warm stone, with moss on whatever is flat enough.
  vec3 moss = tinted(vec3(0.085, 0.12, 0.05), seasonAt(0, inWorld.xz));
  rock = mix(rock, mix(rock * vec3(1.9, 1.72, 1.45), moss, smoothstep(0.38, 0.62, up.y + large * 0.25) * 0.75), day);
  vec3 earth = mix(sand, grass, smoothstep(0.4, 1.7, here.r + rough_ * 0.5));
  earth = mix(earth, dirt, smoothstep(0.25, 0.75, here.g + (rough_ - 0.5) * 0.35));
  float steep = smoothstep(0.86, 0.68, up.y + (rough_ - 0.5) * 0.12);
  float bare = max(steep, smoothstep(40.0, 66.0, here.r + rough_ * 14.0));
  earth = mix(earth, rock, bare);
  float white = seasonAt(3, inWorld.xz).a * smoothstep(0.6, 0.85, up.y) * smoothstep(0.2, 1.2, here.r) * (1.0 - 0.75 * smoothstep(0.3, 0.8, here.g));
  white *= smoothstep(0.02, 0.30, rough_ + 0.1);
  vec3 drift = ${snowColor} * (0.80 + 0.20 * large + 0.16 * clouds(inWorld.xz * vec2(0.35, 0.8)) + 0.05 * fine);
  earth = mix(earth, drift, white);
  // Old snow in the high cracks.
  earth = mix(earth, vec3(0.42, 0.46, 0.54), smoothstep(78.0, 100.0, here.r + rough_ * 26.0) * smoothstep(0.55, 0.8, up.y));
  diffuseColor.rgb = earth * (0.8 + 0.4 * fine) * (0.45 + 0.55 * smoothstep(-4.0, 0.3, here.r));
`;

const waterVertex = /* glsl */ `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;
/** The lake. It shows the sky, the mountains as a dark edge, and every lamp on the road around it. */
const waterFragment = /* glsl */ `
  varying vec3 world;
  uniform float time;
  uniform float power;
  uniform vec3 feet;
  uniform float swimming;
  uniform vec4 glints[${GLINTS}];
  uniform vec3 glintColors[${GLINTS}];
  ${noise}
  ${air}
  ${light}
  ${ground}
  float ripple(vec2 p) {
    return noise(p * 0.55 + vec2(time * 0.22, time * 0.11)) + 0.55 * noise(p * 1.4 - vec2(time * 0.28, time * -0.19))
      + 0.22 * noise(p * 4.1 + vec2(time * 0.5, -time * 0.4));
  }
  void main() {
    vec2 p = world.xz;
    vec3 way = normalize(world - cameraPosition);
    float far = distance(world, cameraPosition);
    float e = 0.12 + far * 0.004;
    float here = ripple(p);
    vec2 slope = vec2(ripple(p + vec2(e, 0.0)) - here, ripple(p + vec2(0.0, e)) - here) / e;
    vec2 off = p - feet.xz;
    float near = length(off);
    slope += off / max(near, 0.2) * sin(near * 5.0 - time * 7.0) * exp(-near * 0.45) * swimming * 1.3;
    vec3 n = normalize(vec3(-slope.x * 0.075, 1.0, -slope.y * 0.075));
    vec3 back = reflect(way, n);
    back.y = abs(back.y) + 0.004;
    back = normalize(back);
    vec3 color = skyAt(back);
    // The mountains stand in the way of the lowest part of the sky.
    float turn = atan(back.x, back.z);
    float ridge = 0.20 + 0.075 * noise(vec2(turn * 4.0, 1.0)) + 0.045 * noise(vec2(turn * 13.0, 4.0));
    vec3 wall = mix(vec3(0.0065, 0.0090, 0.0150), vec3(0.10, 0.085, 0.095), dawn);
    wall = mix(wall, vec3(0.10, 0.15, 0.17), day);
    color = mix(wall, color, smoothstep(ridge - 0.015, ridge + 0.02, back.y));
    // Where the way back meets the road, there may be a lamp.
    vec2 flat_ = back.xz;
    float a = dot(flat_, flat_);
    float b = dot(p, flat_);
    float along = (-b + sqrt(max(b * b - a * (dot(p, p) - 78.5 * 78.5), 0.0))) / max(a, 1e-4);
    vec3 hit = vec3(p.x, 0.0, p.y) + back * along;
    float slot = atan(hit.x, hit.z) * 36.0 / 6.28318;
    float aside = abs(fract(slot) - 0.5);
    aside = (0.5 - aside) * 13.7;
    float tall = (hit.y - 5.9) * 0.55;
    color += lampColor * power * 1.5 * exp(-(aside * aside * 3.2 + tall * tall * 0.9)) * mix(1.0, 0.12, dawn) * (1.0 - day);
    for (int i = 0; i < ${GLINTS}; i++) {
      vec3 to = normalize(glints[i].xyz - world);
      color += glintColors[i] * glints[i].w * pow(max(dot(back, to), 0.0), 420.0);
      color += glintColors[i] * glints[i].w * 0.05 * pow(max(dot(back, to), 0.0), 40.0);
    }
    float bare = 0.04 + 0.96 * pow(1.0 - max(dot(-way, n), 0.0), 4.0);
    float deep = -landAt(p).r;
    vec3 body = mix(vec3(0.010, 0.026, 0.032), vec3(0.003, 0.008, 0.014), smoothstep(0.3, 4.0, deep)) * mix(1.0, 6.0, dawn);
    body = mix(body, mix(vec3(0.10, 0.26, 0.28), vec3(0.018, 0.085, 0.125), smoothstep(0.3, 5.0, deep)), day);
    color = mix(body, color, clamp(bare, 0.0, 1.0));
    color += lampLight(world, vec3(0.0, 1.0, 0.0), 0.2) * 0.008;
    float line = smoothstep(0.10, 0.0, abs(deep - 0.14 - 0.10 * sin(time * 0.7 + noise(p * 0.3) * 9.0)));
    color += skyLight(vec3(0.0, 1.0, 0.0)) * line * 0.22;
    gl_FragColor = vec4(inAir(color, world), smoothstep(0.0, 0.7, deep + 0.05) * 0.96);
    ${finish}
  }
`;

const flyVertex = /* glsl */ `
  attribute vec4 nature;
  uniform float time;
  uniform float density;
  uniform float bright;
  varying float glow;
  void main() {
    vec3 at = position;
    float t = time * (0.18 + nature.x * 0.2) + nature.y * 50.0;
    at += vec3(sin(t * 1.3 + nature.z * 9.0), 0.4 * sin(t * 2.1), cos(t + nature.w * 9.0)) * (1.2 + nature.z * 2.2);
    vec4 seen = viewMatrix * vec4(at, 1.0);
    float beat = smoothstep(0.35, 0.95, sin(time * (1.1 + nature.w) + nature.x * 40.0));
    glow = beat * smoothstep(75.0, 25.0, -seen.z) * (1.0 - bright);
    gl_PointSize = min(14.0, 1.0 + 70.0 / -seen.z) * density;
    gl_Position = projectionMatrix * seen;
  }
`;
const flyFragment = /* glsl */ `
  varying float glow;
  void main() {
    float far = length(gl_PointCoord - 0.5);
    float shape = pow(max(1.0 - far * 2.0, 0.0), 3.0) + smoothstep(0.16, 0.05, far);
    gl_FragColor = vec4(vec3(0.95, 0.86, 0.36) * glow * shape * 0.9, 1.0);
    ${finish}
  }
`;

const NIGHT = { sky: new Color(0.3, 0.42, 0.68), ground: new Color(0.13, 0.12, 0.14), key: new Color(0.55, 0.7, 1) };
const DAY = { sky: new Color(0.62, 0.7, 0.95), ground: new Color(0.42, 0.32, 0.26), key: new Color(1, 0.6, 0.32) };
const HIGH = { sky: new Color(0.72, 0.84, 1), ground: new Color(0.4, 0.4, 0.32), key: new Color(1, 0.94, 0.82) };

/** The ground, the lake, the sky and everything that grows. */
export class Valley {
  /** Everything but the lights, so it can be left out where nobody sees it. */
  readonly group = new Group();
  readonly lights = new Group();
  readonly solids: Solid[] = [];
  readonly forest: Forest;
  readonly grass: Grass;
  readonly key = new DirectionalLight(0xffffff, 1);
  private readonly fill = new HemisphereLight(0xffffff, 0xffffff, 1);
  private readonly shared: Air;
  private readonly lake: ShaderMaterial;
  private readonly points: Points<BufferGeometry, ShaderMaterial>[];
  private readonly towards = new Vector3();

  constructor(shared: Air, land: Land) {
    this.shared = shared;
    const side = CELLS + 1;
    const half = Uint16Array.from(land.data, (value) => DataUtils.toHalfFloat(value));
    const map = new DataTexture(half, side, side, RGBAFormat, HalfFloatType);
    map.minFilter = map.magFilter = LinearFilter;
    map.wrapS = map.wrapT = ClampToEdgeWrapping;
    map.needsUpdate = true;
    shared.land.value = map;

    this.forest = new Forest(shared, land);
    this.grass = new Grass(shared);
    const rocks = createRocks(shared, land);
    this.solids.push(...this.forest.solids, ...rocks.solids);
    this.lake = paint(shared, {
      uniforms: {
        power: { value: 1 },
        swimming: { value: 0 },
        glints: { value: Array.from({ length: GLINTS }, () => new Vector4(0, 99, 0, 0)) },
        glintColors: { value: Array.from({ length: GLINTS }, () => new Color()) },
      },
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
      transparent: true,
      depthWrite: false,
    });
    const lake = new Mesh(new CircleGeometry(74, 72).rotateX(-Math.PI / 2), this.lake);
    lake.position.y = WATER;
    this.points = [this.createStars(), this.createFlies(land)];
    this.group.add(this.createSky(), this.createGround(land), lake, this.forest.mesh, rocks.mesh, ...this.grass.layers);
    this.group.add(...this.points);
    this.lights.add(this.fill, this.key, this.key.target);

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.06;
    Object.assign(this.key.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 260 });
  }

  static prepare(renderer: WebGLRenderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
  }

  private createGround(land: Land) {
    const plane = new PlaneGeometry(SIZE, SIZE, CELLS, CELLS).rotateX(-Math.PI / 2);
    const at = plane.getAttribute("position");
    for (let i = 0; i < at.count; i++) at.setY(i, land.heights[i] ?? 0);
    plane.computeVertexNormals();
    const material = skin(new MeshStandardMaterial({ roughness: 0.94 }), this.shared, {
      before: `${noise}\n${ground}`,
      color: soil,
    });
    const mesh = new Mesh(plane, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  private createSky() {
    const material = paint(this.shared, {
      vertexShader: wayVertex,
      fragmentShader: skyFragment,
      side: BackSide,
      depthWrite: false,
    });
    const sky = new Mesh(new SphereGeometry(1, 48, 32), material);
    sky.frustumCulled = false;
    sky.renderOrder = -3;
    return sky;
  }

  private createPoints(
    places: number[],
    natures: number[],
    size: number,
    vertexShader: string,
    fragmentShader: string,
  ) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(places, 3));
    geometry.setAttribute("nature", new Float32BufferAttribute(natures, size));
    const points = new Points(
      geometry,
      paint(this.shared, {
        uniforms: { density: { value: 1 } },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    points.frustumCulled = false;
    return points;
  }

  private createStars() {
    const luck = createLuck(9);
    const [places, natures]: [number[], number[]] = [[], []];
    for (let i = 0; i < 2800; i++) {
      const [around, y] = [luck() * Math.PI * 2, luck() ** 1.2];
      const ring = Math.sqrt(1 - y * y);
      places.push(Math.cos(around) * ring, y, Math.sin(around) * ring);
      natures.push(luck() ** 6 * 1.1 + 0.1, luck());
    }
    const stars = this.createPoints(places, natures, 2, starVertex, starFragment);
    stars.renderOrder = -2;
    return stars;
  }

  private createFlies(land: Land) {
    const luck = createLuck(15);
    const [places, natures]: [number[], number[]] = [[], []];
    while (natures.length < 420 * 4) {
      const [turn, out] = [luck() * 6.283, 62 + luck() * 90];
      const [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
      const height = land.height(x, z);
      if (height < 0.4 || height > 24 || luck() > land.read(x, z, "grass")) continue;
      places.push(x, height + 0.5 + luck() * 1.6, z);
      natures.push(luck(), luck(), luck(), luck());
    }
    return this.createPoints(places, natures, 4, flyVertex, flyFragment);
  }

  set density(density: number) {
    for (const { material } of this.points) if (material.uniforms.density) material.uniforms.density.value = density;
  }

  /** Something that shines on the lake from far away, beside the lamps on the road. */
  glint(index: number, at: Vector3, color: Color, strength: number) {
    const { glints, glintColors } = this.lake.uniforms;
    (glints?.value as Vector4[] | undefined)?.[index]?.set(at.x, at.y, at.z, strength);
    (glintColors?.value as Color[] | undefined)?.[index]?.copy(color);
  }

  /** `under` is true below the lake, where neither the sun nor the moon gets. */
  update(focus: Vector3, power: number, swimming: number, under: boolean) {
    const dawn = this.shared.dawn.value;
    const { power: lit, swimming: rings } = this.lake.uniforms;
    if (lit) lit.value = power;
    if (rings) rings.value = swimming;
    // The moon goes out before the sun comes up, so nothing ever has two shadows.
    const early = dawn > 0.5;
    const day = this.shared.day.value;
    this.towards.copy(day > 0.5 ? NOON : early ? SUN : MOON);
    this.key.color.copy(day > 0.5 ? HIGH.key : early ? DAY.key : NIGHT.key);
    const low = early ? (dawn - 0.5) * 2 * 6.2 : (1 - dawn * 2) * 2.1;
    this.key.intensity = day > 0.5 ? (day - 0.5) * 2 * 6.4 : (1 - day * 2) * low;
    if (under) this.key.intensity = 0;
    this.fill.color.copy(NIGHT.sky).lerp(DAY.sky, dawn).lerp(HIGH.sky, day);
    this.fill.groundColor.copy(NIGHT.ground).lerp(DAY.ground, dawn).lerp(HIGH.ground, day);
    this.fill.intensity = (0.82 + 0.9 * dawn) * (1 - day) + 2.5 * day;
    // The shadows come along in steps, so their edges don't swim.
    const step = 92 / 1024;
    const at = this.key.target.position;
    at.set(Math.round(focus.x / step) * step, Math.round(focus.y / 2) * 2, Math.round(focus.z / step) * step);
    this.key.position.copy(at).addScaledVector(this.towards, 130);
  }
}
