import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { cities, dataCenters, land } from "@/content/earth";
import { toVector } from "./globe";

const [WIDE, HIGH] = [360, 180];

/** Land as a picture with a point for each degree, from the south to the north. */
function landMap() {
  const bits = Uint8Array.from(atob(land), (letter) => letter.charCodeAt(0));
  const points = new Uint8Array(WIDE * HIGH);
  for (let row = 0; row < HIGH; row++)
    for (let column = 0; column < WIDE; column++) {
      const bit = row * WIDE + column;
      if (((bits[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1) points[(HIGH - 1 - row) * WIDE + column] = 255;
    }
  const map = new DataTexture(points, WIDE, HIGH, RedFormat);
  map.wrapS = RepeatWrapping;
  map.wrapT = ClampToEdgeWrapping;
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

const vertex = /* glsl */ `
  varying vec2 spot;
  void main() {
    spot = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/** Noise in space, so that it has no seam on a ball. */
export const noise3 = /* glsl */ `
  float luck3(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 p) {
    vec3 cell = floor(p);
    vec3 t = fract(p);
    t = t * t * (3.0 - 2.0 * t);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(luck3(cell), luck3(cell + e.yxx), t.x), mix(luck3(cell + e.xyx), luck3(cell + e.yyx), t.x), t.y),
      mix(mix(luck3(cell + e.xxy), luck3(cell + e.yxy), t.x), mix(luck3(cell + e.xyy), luck3(cell + e.yyy), t.x), t.y),
      t.z);
  }
  float layers(vec3 p) {
    float sum = 0.0;
    float share = 0.5;
    for (int i = 0; i < 6; i++) {
      sum += noise3(p) * share;
      p = p * 2.03 + 17.1;
      share *= 0.5;
    }
    return sum;
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  layout(location = 1) out vec4 more;
  uniform sampler2D map;
  uniform vec3 towns[TOWNS];
  varying vec2 spot;
  ${noise3}
  vec3 toward(float lat, float lon) {
    lat = radians(lat);
    lon = radians(lon);
    return vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  }
  float around(vec3 p, float lat, float lon, float wide) {
    float far = acos(clamp(dot(p, toward(lat, lon)), -1.0, 1.0)) / radians(wide);
    return exp(-far * far);
  }
  float landNear(vec2 at, float wide) {
    float sum = 0.0;
    float shrink = max(cos((at.y - 0.5) * 3.14159), 0.12);
    for (int i = -2; i <= 2; i++)
      for (int j = -2; j <= 2; j++)
        sum += texture2D(map, at + vec2(float(i) / shrink, float(j)) * wide / vec2(360.0, 180.0)).r;
    return sum / 25.0;
  }
  void main() {
    float lat = (spot.y - 0.5) * 180.0;
    vec3 p = toward(lat, (spot.x - 0.5) * 360.0);
    float pole = abs(lat) / 90.0;

    // The coast of a map with a point for each degree, broken up by noise.
    float near = landNear(spot, 0.42);
    float wideNear = landNear(spot, 1.9);
    float rough = layers(p * 26.0);
    float shore = near + (rough - 0.5) * 0.62;
    float ground = smoothstep(0.47, 0.53, shore);

    // Deserts are where they are. Everything else follows from the latitude, and luck.
    float dry = around(p, 23.0, 2.0, 17.0) + around(p, 23.0, 22.0, 14.0) + around(p, 23.0, 46.0, 10.0);
    dry += around(p, -25.0, 134.0, 13.0) + around(p, 42.0, 102.0, 11.0) + around(p, 39.0, 66.0, 8.0);
    dry += around(p, 34.0, -111.0, 8.0) + around(p, -23.0, 19.0, 7.0) + around(p, -26.0, -69.0, 6.0);
    dry += around(p, 31.0, 58.0, 9.0) + around(p, -44.0, -69.0, 6.0);
    float wet = layers(p * 7.0 + 4.0);
    dry = clamp(dry * 1.15 + (0.5 - wet) * 0.8, 0.0, 1.0);
    vec3 forest = mix(vec3(0.030, 0.088, 0.026), vec3(0.055, 0.090, 0.040), smoothstep(0.2, 0.6, pole));
    vec3 plain = vec3(0.150, 0.160, 0.058);
    vec3 sand = mix(vec3(0.46, 0.30, 0.150), vec3(0.62, 0.47, 0.28), layers(p * 19.0 + 2.0));
    vec3 soil = mix(forest, plain, smoothstep(0.42, 0.62, layers(p * 11.0 + 9.0)));
    soil = mix(soil, sand, smoothstep(0.35, 0.75, dry));
    soil = mix(soil, vec3(0.17, 0.155, 0.110), smoothstep(0.66, 0.78, pole));

    // Mountains: long and sharp, and never at the shore.
    float ridge = 1.0 - abs(layers(p * 13.0 + 31.0) * 2.0 - 1.0);
    float belt = around(p, 33.0, 86.0, 12.0) + around(p, 42.0, -112.0, 11.0) + around(p, -12.0, -73.0, 7.0);
    belt += around(p, -30.0, -70.0, 6.0) + around(p, 46.0, 10.0, 5.0) + around(p, 8.0, 38.0, 7.0) + around(p, 52.0, -122.0, 9.0);
    float high = pow(ridge, 5.0) * (0.35 + 1.1 * min(belt, 1.0)) * smoothstep(0.5, 0.95, wideNear);
    high += rough * 0.16;
    soil *= 0.72 + 0.55 * rough;
    soil = mix(soil, vec3(0.20, 0.165, 0.130), smoothstep(0.35, 0.7, high) * 0.7);

    float cold = pole + (rough - 0.5) * 0.09 + high * 0.17;
    float ice = smoothstep(0.80, 0.86, cold);
    ice = max(ice, step(lat, -58.0) * smoothstep(0.40, 0.55, near + rough * 0.2));
    // Greenland is white, too.
    ice = max(ice, smoothstep(0.35, 0.6, around(p, 73.0, -40.0, 11.0)));
    float seaIce = smoothstep(0.885, 0.93, pole + (rough - 0.5) * 0.12);
    soil = mix(soil, vec3(0.80, 0.86, 0.92), ice);

    float shelf = smoothstep(0.02, 0.5, wideNear + (rough - 0.5) * 0.2);
    vec3 sea = mix(vec3(0.0030, 0.0140, 0.050), vec3(0.0080, 0.0750, 0.115), shelf * shelf);
    sea *= 0.82 + 0.36 * layers(p * 5.0 + 50.0);
    sea = mix(sea, vec3(0.70, 0.80, 0.88), seaIce);

    // People live near water, where it is neither dry nor cold, and most of all where the towns are.
    float people = 0.0;
    for (int i = 0; i < TOWNS; i++) {
      float far = acos(clamp(dot(p, towns[i]), -1.0, 1.0));
      people += exp(-far * far / 0.0008) * 0.9 + exp(-far * far / 0.010) * 0.17;
    }
    float sparks = pow(noise3(p * 190.0), 5.0) * 2.2 + pow(noise3(p * 88.0 + 5.0), 6.0) * 1.6;
    float warm = (1.0 - smoothstep(0.55, 0.74, pole)) * (1.0 - smoothstep(0.3, 0.7, dry)) * (1.0 - wideNear * 0.55);
    float towns_ = ground * (1.0 - ice) * (min(people, 1.4) * (0.25 + sparks * 1.5) + warm * sparks * 0.26);

    // Clouds follow the latitude, and curl.
    vec3 q = p * vec3(2.4, 4.6, 2.4);
    vec3 curl = vec3(layers(q + 1.7), layers(q + 8.3), layers(q + 4.4)) - 0.5;
    float cloud = layers(q * 1.25 + curl * 3.4);
    float band = 0.10 * exp(-pow((lat - 5.0) / 9.0, 2.0)) + 0.12 * exp(-pow((abs(lat) - 52.0) / 13.0, 2.0));
    band -= 0.09 * exp(-pow((abs(lat) - 24.0) / 9.0, 2.0));
    cloud = smoothstep(0.50, 0.76, cloud + band) * (0.55 + 0.6 * layers(p * 31.0));

    gl_FragColor = vec4(sqrt(mix(sea, soil, ground)), 1.0 - max(ground, seaIce));
    more = vec4(clamp(high, 0.0, 1.0) * ground, clamp(towns_, 0.0, 1.0), clamp(cloud, 0.0, 1.0), 1.0);
  }
`;

/**
 * Paints the planet once, on the graphics card. The first picture holds the colour and where there is water, the second
 * one the mountains, the lights of the towns and the clouds.
 */
export function paintEarth(renderer: WebGLRenderer, wide: number) {
  const map = landMap();
  const towns = [...cities, ...dataCenters].map((place) => new Vector3(...toVector(place)));
  const target = new WebGLRenderTarget(wide, wide / 2, { count: 2, generateMipmaps: true, depthBuffer: false });
  for (const texture of target.textures) {
    texture.wrapS = RepeatWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
  }
  const sheet = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: { map: { value: map }, towns: { value: towns } },
      defines: { TOWNS: towns.length },
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
    }),
  );
  sheet.frustumCulled = false;
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  renderer.render(sheet, new OrthographicCamera());
  renderer.setRenderTarget(before);
  sheet.geometry.dispose();
  sheet.material.dispose();
  map.dispose();
  return target;
}
