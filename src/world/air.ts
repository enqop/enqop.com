import {
  Color,
  type DataTexture,
  type IUniform,
  type Material,
  ShaderMaterial,
  type ShaderMaterialParameters,
  Vector3,
  Vector4,
} from "three";
import { SIZE } from "./land";

/** Lamps that light what is around them at the same time. */
export const LAMPS = 5;

/** What everything in the valley shares. */
export interface Air {
  [name: string]: IUniform;
  time: IUniform<number>;
  /** From 0 for one minute to six, to 1 for the morning. */
  dawn: IUniform<number>;
  /** From 0 to 1: the light mode of the page, at noon. */
  day: IUniform<number>;
  noon: IUniform<Vector3>;
  /** The brighter one of the two above. */
  bright: IUniform<number>;
  /** The season that was, and the one that comes: grass, pines, sky, and the edge of the sky with the snow. */
  was: IUniform<Vector4[]>;
  will: IUniform<Vector4[]>;
  /** The new season comes as a ring: its middle, how far it is, and how brightly it burns. */
  wave: IUniform<Vector4>;
  waveColor: IUniform<Color>;
  /** Towards the place where the sun comes up. */
  sun: IUniform<Vector3>;
  moon: IUniform<Vector3>;
  /** The valley from above: height, path, forest, grass. */
  land: IUniform<DataTexture | null>;
  /** The nearest lamps, and how bright each of them is. */
  lamps: IUniform<Vector4[]>;
  lampColor: IUniform<Color>;
  /** Where the visitor is, so that grass can make way. */
  feet: IUniform<Vector3>;
  wind: IUniform<number>;
}

export const SUN = new Vector3(0.4, 0.175, -1).normalize();
export const MOON = new Vector3(-0.55, 0.62, 0.42).normalize();

export const NOON = new Vector3(0.42, 0.74, 0.36).normalize();

const tints = () => [0, 1, 2, 3].map((part) => (part < 3 ? new Vector4(1, 1, 1, 0) : new Vector4(0, 0, 0, 0)));

export const createAir = (): Air => ({
  time: { value: 0 },
  dawn: { value: 0 },
  day: { value: 0 },
  noon: { value: NOON.clone() },
  bright: { value: 0 },
  was: { value: tints() },
  will: { value: tints() },
  wave: { value: new Vector4(0, 0, 9999, 0) },
  waveColor: { value: new Color(1, 1, 1) },
  sun: { value: SUN.clone() },
  moon: { value: MOON.clone() },
  land: { value: null },
  lamps: { value: Array.from({ length: LAMPS }, () => new Vector4(0, -999, 0, 0)) },
  lampColor: { value: new Color(1, 0.62, 0.3) },
  feet: { value: new Vector3() },
  wind: { value: 1 },
});

export const noise = /* glsl */ `
  float luck(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 cell = floor(p);
    vec2 t = fract(p);
    t = t * t * (3.0 - 2.0 * t);
    return mix(mix(luck(cell), luck(cell + vec2(1.0, 0.0)), t.x),
               mix(luck(cell + vec2(0.0, 1.0)), luck(cell + vec2(1.0, 1.0)), t.x), t.y);
  }
  float clouds(vec2 p) {
    return noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15 + noise(p * 8.3 + 1.9) * 0.08;
  }
`;

/** The sky in any direction, and how much of it lies in front of something far away. */
export const air = /* glsl */ `
  uniform float dawn;
  uniform float day;
  uniform vec3 noon;
  uniform vec3 sun;
  uniform vec3 moon;
  uniform vec4 was[4];
  uniform vec4 will[4];
  uniform vec4 wave;
  uniform vec3 waveColor;
  // How far the new season has come at a place. Its edge is not a circle, because a valley isn't flat.
  float waveAt(vec2 p) {
    return distance(p, wave.xy) - wave.z + 2.6 * sin(p.x * 0.23 + p.y * 0.08) * cos(p.y * 0.19 - p.x * 0.05);
  }
  vec4 seasonAt(int part, vec2 p) { return mix(will[part], was[part], smoothstep(-7.0, 0.0, waveAt(p))); }
  vec3 tinted(vec3 color, vec4 tint) { return mix(color, dot(color, vec3(0.3, 0.58, 0.12)) * tint.rgb, tint.a); }
  vec3 waveLight(vec2 p) {
    float far = waveAt(p);
    return waveColor * wave.w * (exp(-far * far * 0.55) + 0.16 * exp(-max(-far, 0.0) * 0.16) * step(far, 0.0));
  }
  vec3 skyAt(vec3 way) {
    float up = max(way.y, 0.0);
    float side = dot(normalize(way.xz + 1e-5), normalize(sun.xz)) * 0.5 + 0.5;
    float low = exp(-up * 7.0);
    vec3 night = mix(vec3(0.0050, 0.0085, 0.0200), vec3(0.0150, 0.0270, 0.0480), exp(-up * 3.2));
    night += vec3(0.034, 0.052, 0.074) * low * (0.25 + 0.75 * side * side);
    night += vec3(0.30, 0.105, 0.032) * exp(-up * 15.0) * pow(side, 5.0) * 0.8;
    night += vec3(0.05, 0.034, 0.05) * exp(-up * 6.0) * pow(side, 3.0);
    // The sky has no place on the ground, so the season comes over all of it at once.
    float turned = clamp(wave.z / 260.0, 0.0, 1.0);
    vec4 tint = mix(was[2], will[2], turned);
    vec3 edge = mix(was[3], will[3], turned).rgb;
    night = tinted(night, tint) + edge * exp(-up * 4.5) * (0.35 + 0.65 * side);
    vec3 morning = mix(vec3(0.085, 0.17, 0.36), vec3(0.36, 0.38, 0.46), exp(-up * 3.0));
    morning = mix(morning, vec3(0.95, 0.50, 0.26), exp(-up * 5.5) * (0.2 + 0.8 * pow(side, 2.0)));
    float disc = max(dot(way, sun), 0.0);
    morning += vec3(1.0, 0.62, 0.30) * (pow(disc, 14.0) * 0.3 + pow(disc, 160.0) * 0.9);
    vec3 high = mix(vec3(0.055, 0.19, 0.56), vec3(0.42, 0.62, 0.86), exp(-up * 3.4));
    float glare = max(dot(way, noon), 0.0);
    high = tinted(high, vec4(tint.rgb, tint.a * 0.4)) + edge * 1.6 * exp(-up * 4.0);
    high += vec3(1.0, 0.90, 0.74) * (pow(glare, 10.0) * 0.06 + pow(glare, 220.0) * 0.8);
    return mix(mix(night, morning, dawn), high, day);
  }
  vec3 inAir(vec3 color, vec3 world) {
    vec3 way = world - cameraPosition;
    float far = length(way);
    way /= far;
    // Mist lies on the lake and in the low places.
    float low = exp(-max(world.y - 1.0, 0.0) * 0.13);
    float share = 1.0 - exp(-pow(far * (0.0021 + 0.0026 * low) * mix(1.0, 0.46, day), 1.35));
    vec3 mist = skyAt(normalize(vec3(way.x, max(way.y, 0.0) * 0.6 + 0.045, way.z)));
    return mix(color, mist * mix(mix(0.92, 0.8, dawn), 0.9, day), min(share, 0.94));
  }
`;

/** Light for what has no material of its own: the moon or the sun, the sky, and the nearest lamps. */
export const light = /* glsl */ `
  uniform vec4 lamps[${LAMPS}];
  uniform vec3 lampColor;
  vec3 lampLight(vec3 world, vec3 side, float soft) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 way = lamps[i].xyz - world;
      float far = dot(way, way);
      float facing = max(dot(side, way) / sqrt(far), 0.0);
      sum += lampColor * lamps[i].w * mix(facing, 1.0, soft) / (1.0 + far * 0.55) * smoothstep(420.0, 60.0, far);
    }
    return sum * 5.0;
  }
  vec3 skyLight(vec3 side) {
    vec3 night = mix(vec3(0.040, 0.049, 0.068), vec3(0.105, 0.144, 0.216), side.y * 0.5 + 0.5);
    night += vec3(0.115, 0.060, 0.034) * max(dot(side, sun) * 0.6 + 0.4, 0.0) * 0.8;
    vec3 day_ = mix(vec3(0.16, 0.13, 0.12), vec3(0.36, 0.42, 0.60), side.y * 0.5 + 0.5);
    vec3 high = mix(vec3(0.30, 0.30, 0.25), vec3(0.62, 0.74, 0.92), side.y * 0.5 + 0.5);
    return mix(mix(night, day_, dawn), high, day);
  }
  vec3 keyLight(vec3 side) {
    vec3 low = mix(vec3(0.36, 0.47, 0.68) * max(dot(side, moon), 0.0), vec3(1.95, 1.08, 0.56) * max(dot(side, sun), 0.0), dawn);
    return mix(low, vec3(2.5, 2.3, 1.95) * max(dot(side, noon), 0.0), day);
  }
`;

/** Height and nature of the ground at a place, from the same grid that somebody walks on. */
export const ground = /* glsl */ `
  uniform sampler2D land;
  vec4 landAt(vec2 p) {
    float side = float(textureSize(land, 0).x);
    return texture2D(land, ((p / ${SIZE.toFixed(1)} + 0.5) * (side - 1.0) + 0.5) / side);
  }
`;

export const finish = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/** A material of our own, with everything the valley shares. */
export const paint = (shared: Air, parameters: ShaderMaterialParameters) =>
  new ShaderMaterial({ ...parameters, uniforms: { ...shared, ...parameters.uniforms } });

/** The colours change with the hour. The shaders do the same sum for the sky. */
export interface SkinParts {
  /** Runs after the colour of the surface is known, as `diffuseColor`, at `inWorld`. */
  color?: string;
  /** Functions and variables for it. */
  before?: string;
}

/** Snow that lies on whatever looks up, where the season has any. Needs `noise`. */
export const snow = /* glsl */ `
  float snowOn(vec3 world) {
    float lies = seasonAt(3, world.xz).a;
    if (lies < 0.01) return 0.0;
    vec3 up = normalize(cross(dFdx(world), dFdy(world)));
    return lies * smoothstep(0.35, 0.8, abs(up.y) + (noise(world.xz * 7.0 + world.y * 5.0) - 0.5) * 0.2);
  }
`;
export const snowColor = "vec3(0.46, 0.54, 0.60)";

/** Puts the air of the valley in front of one of the materials that Three.js comes with. */
export function skin<M extends Material>(material: M, shared: Air, { color = "", before = "" }: SkinParts = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace("void main() {", "varying vec3 inWorld;\nvoid main() {").replace(
      "#include <project_vertex>",
      `#include <project_vertex>
        vec4 placed = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        inWorld = (modelMatrix * placed).xyz;`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `varying vec3 inWorld;\n${air}\n${before}\nvoid main() {`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
      .replace(
        "#include <opaque_fragment>",
        "outgoingLight = inAir(outgoingLight + waveLight(inWorld.xz) * 0.5, inWorld);\n#include <opaque_fragment>",
      );
  };
  material.customProgramCacheKey = () => color + before;
  return material;
}
