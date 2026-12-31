import {
  BufferGeometry,
  CustomBlending,
  DataTexture,
  Float32BufferAttribute,
  FloatType,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix3,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  Quaternion,
  RGBAFormat,
  Vector3,
} from "three";
import { arm, bell, eyes, strands } from "@/scene/zooid";
import { type Air, finish, paint } from "./air";

/** Moments of a stroke that are worked out before it swims. In between, the graphics card mixes them. */
const MOMENTS = 32;
const WIDE = 1024;
const RINGS = 18;
const SLICES = 72;
const CELLS = 5200;
/** Meters for each unit of its body. */
export const SCALE = 5.2;
/** The arm that somebody can hold, and where on it. */
const HELD = { arm: 0, along: 0.86 };

const live = /* glsl */ `
  uniform float beat;
  uniform vec3 drag;
  uniform sampler2D body;
  uniform float bright;
  uniform float day;
  varying vec3 tone;
  vec3 partAt(float index) {
    float moment = fract(beat) * ${MOMENTS}.0;
    int i = int(index);
    int rows = textureSize(body, 0).y / ${MOMENTS};
    ivec2 cell = ivec2(i % ${WIDE}, i / ${WIDE});
    int now = int(moment) % ${MOMENTS};
    int next = (now + 1) % ${MOMENTS};
    vec3 a = texelFetch(body, cell + ivec2(0, now * rows), 0).xyz;
    vec3 b = texelFetch(body, cell + ivec2(0, next * rows), 0).xyz;
    return mix(a, b, fract(moment));
  }
  // What hangs down comes later than the rest.
  vec3 trail(vec3 p) {
    float hang = max(0.0, -0.25 - p.y);
    return p + drag * hang * hang * 0.5 / (1.0 + hang * 0.5);
  }
  float haze(float far) { return exp(-far * 0.0032) * (1.0 - bright * mix(0.62, 0.0, day)); }
`;

const strandVertex = /* glsl */ `
  attribute vec2 part; // number of the point, and whether a line starts here
  attribute vec4 ink;
  attribute float width;
  uniform vec2 pixels;
  varying float side;
  ${live}
  void main() {
    vec4 a = modelViewMatrix * vec4(trail(partAt(part.x)), 1.0);
    vec4 b = modelViewMatrix * vec4(trail(partAt(part.x + part.y)), 1.0);
    vec4 ca = projectionMatrix * a;
    vec4 cb = projectionMatrix * b;
    vec4 at = position.x < 0.0 ? ca : cb;
    vec2 along = (cb.xy / cb.w - ca.xy / ca.w) * pixels;
    along = length(along) > 1e-4 ? normalize(along) : vec2(1.0, 0.0);
    float size = width * ${SCALE.toFixed(1)} * projectionMatrix[1][1] / at.w * pixels.y * 0.95;
    float thin = min(1.0, size / 1.5);
    size = max(size, 1.5);
    side = position.y * 2.0;
    vec2 off = (vec2(-along.y, along.x) * side + along * position.x * 0.6) * size;
    at.xy += off / pixels * at.w;
    gl_Position = part.y < 0.5 || min(ca.w, cb.w) < 0.2 ? vec4(2.0, 2.0, 2.0, 1.0) : at;
    tone = ink.rgb * ink.rgb * ink.a * 0.9 * thin * haze(at.w);
  }
`;
/**
 * At night it is made of light, and light only ever adds. By day nobody could see that, so there it also covers what is
 * behind it, like glass with ink in it.
 */
const seenIn = /* glsl */ `
  uniform float day;
  vec4 lightOrInk(vec3 color, float dense) {
    float strong = max(color.r, max(color.g, color.b));
    float cover = clamp(strong * dense, 0.0, 1.0) * day;
    vec3 ink = color / max(strong, 1e-4) * vec3(0.55, 0.62, 0.72);
    return vec4(mix(color, ink * cover, day), cover * 0.92);
  }
`;

const strandFragment = /* glsl */ `
  ${seenIn}
  varying vec3 tone;
  varying float side;
  void main() {
    gl_FragColor = lightOrInk(tone * exp(-side * side * 4.0), 3.2);
    ${finish}
  }
`;
const cellVertex = /* glsl */ `
  attribute vec3 spot; // the points before and after it, and the share between them
  attribute vec4 ink;
  attribute vec2 nature; // size, luck
  uniform float time;
  uniform float density;
  uniform float tall;
  uniform float mine;
  uniform vec3 signal;
  ${live}
  void main() {
    vec3 p = trail(mix(partAt(spot.x), partAt(spot.y), spot.z));
    vec4 seen = modelViewMatrix * vec4(p, 1.0);
    bool own = float(gl_VertexID) < 0.5;
    float size = nature.x * ${SCALE.toFixed(1)} * projectionMatrix[1][1] * tall / max(0.4, -seen.z);
    if (own) size *= 1.0 + 5.0 * mine;
    float thin = min(1.0, size / (2.0 * density));
    float twinkle = 0.8 + 0.2 * sin(time * (0.7 + nature.y * 1.3) + nature.y * 40.0);
    tone = ink.rgb * ink.rgb * ink.a * 1.15 * twinkle * thin * thin * haze(-seen.z);
    if (own) tone = mix(tone, signal * 1.6, mine);
    gl_PointSize = clamp(size, 2.0 * density, 90.0);
    gl_Position = projectionMatrix * seen;
  }
`;
const cellFragment = /* glsl */ `
  ${seenIn}
  varying vec3 tone;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float d = dot(q, q);
    if (d > 1.0) discard;
    gl_FragColor = lightOrInk(tone * (exp(-d * 60.0) * 2.4 + exp(-d * 9.0) * 0.5) * (1.0 - d), 2.2);
    ${finish}
  }
`;
const skinVertex = /* glsl */ `
  varying vec3 inView;
  varying vec3 side;
  varying vec3 at;
  ${live}
  ${bell}
  void main() {
    float down = max(position.x, 0.004);
    vec3 p = bellAt(down, position.y, beat);
    vec3 a = bellAt(down + 0.01, position.y, beat) - bellAt(max(down - 0.01, 0.002), position.y, beat);
    vec3 b = bellAt(down, position.y + 0.02, beat) - bellAt(down, position.y - 0.02, beat);
    at = p;
    side = normalMatrix * normalize(cross(a, b));
    vec4 seen = modelViewMatrix * vec4(p, 1.0);
    inView = seen.xyz;
    tone = vec3(haze(-seen.z));
    gl_Position = projectionMatrix * seen;
  }
`;
const skinFragment = /* glsl */ `
  ${seenIn}
  varying vec3 inView;
  varying vec3 side;
  varying vec3 at;
  varying vec3 tone;
  uniform float beat;
  void main() {
    vec3 n = normalize(side);
    vec3 v = normalize(-inView);
    float rim = pow(1.0 - abs(dot(n, v)), 3.2);
    float top = max(0.0, dot(n * sign(dot(n, v)), normalize(vec3(-0.3, 0.9, 0.45))));
    float shine = pow(top, 26.0) * 0.5 + pow(top, 4.0) * 0.1;
    float inside = exp(-dot(at - vec3(0.0, 0.32, 0.0), at - vec3(0.0, 0.32, 0.0)) * 1.1);
    vec3 ink = vec3(0.01, 0.38, 0.49);
    gl_FragColor = lightOrInk((ink * (0.05 + rim * 1.1 + shine * 0.8 + day * 0.16) + vec3(1.0, 0.36, 0.11) * inside * 0.09) * tone, 2.4);
    ${finish}
  }
`;
const eyeVertex = /* glsl */ `
  attribute vec3 middle;
  uniform float squeeze;
  varying vec2 q;
  varying float front;
  void main() {
    vec4 seen = modelViewMatrix * vec4(middle + vec3(0.0, 0.05 * squeeze, 0.0), 1.0);
    vec3 face = normalize(normalMatrix * normalize(vec3(middle.x * 0.9, 0.12, middle.z)));
    front = dot(face, normalize(-seen.xyz));
    q = position.xy * 2.0 * 1.12;
    vec2 lean = normalize(face.xy + 1e-5);
    vec2 off = q - lean * dot(q, lean) * (1.0 - mix(0.45, 1.0, clamp(front, 0.0, 1.0)));
    seen.xy += off * 0.185 * ${SCALE.toFixed(1)};
    seen.z += 0.5;
    gl_Position = projectionMatrix * seen;
  }
`;
const eyeFragment = /* glsl */ `
  uniform vec3 gaze;
  uniform float lid;
  uniform float bright;
  varying vec2 q;
  varying float front;
  void main() {
    float r = length(q);
    float soft = fwidth(r) * 1.5;
    if (r > 1.12) discard;
    vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r * r)));
    float a = acos(clamp(dot(n, normalize(gaze)), -1.0, 1.0));
    float fibres = 0.75 + 0.25 * sin(atan(q.y - gaze.y * 0.5, q.x - gaze.x * 0.5) * 38.0);
    float iris = smoothstep(0.5, 0.62, a) * (1.0 - smoothstep(0.74, 1.02, a));
    vec3 rim = vec3(0.2, 0.9, 0.85);
    vec3 c = vec3(0.002, 0.006, 0.009) + vec3(0.1, 0.75, 0.7) * iris * fibres * (0.55 + 0.6 * smoothstep(0.4, -0.7, q.y));
    c += vec3(1.5) * smoothstep(0.2, 0.14, length(q - vec2(-0.3, 0.36))) + vec3(0.6) * smoothstep(0.09, 0.05, length(q - vec2(0.33, -0.3)));
    c += rim * 0.1 * pow(min(1.0, r), 6.0);
    c = mix(c, rim * 0.16, smoothstep(lid - soft, lid + soft, abs(q.y)));
    c = mix(c, rim * 0.8, exp(-pow((r - 0.99) / 0.045, 2.0)) * 0.9);
    float alpha = (1.0 - smoothstep(1.04 - soft, 1.04 + soft, r)) * mix(0.0, 1.0, smoothstep(-0.1, 0.25, front));
    gl_FragColor = vec4(c, alpha * (1.0 - bright * 0.3));
    ${finish}
  }
`;

const WARM = [
  [1, 0.72, 0.36],
  [1, 0.9, 0.74],
  [0.6, 1, 0.92],
  [1, 0.52, 0.42],
] as const;

/** The creature from the repository of the same name, as large as a house. It is lines and lights, and nothing else. */
export class Zooid {
  readonly group = new Group();
  readonly velocity = new Vector3();
  /** Which way it looks. */
  heading = 0;
  private readonly values = {
    beat: { value: 0 },
    drag: { value: new Vector3() },
    pixels: { value: { x: 960, y: 540 } },
    density: { value: 1 },
    tall: { value: 540 },
    mine: { value: 0 },
    signal: { value: new Vector3(1, 0.24, 0.05) },
    squeeze: { value: 0 },
    gaze: { value: new Vector3(0, 0, 1) },
    lid: { value: 1.2 },
  };
  private readonly held = arm(HELD.arm);
  private readonly lean = new Quaternion();
  private readonly turn = new Quaternion();
  private readonly spot = new Vector3();
  private readonly pose = new Matrix3();
  private blinks = 3;

  constructor(shared: Air) {
    const all = strands();
    const total = all.reduce((sum, { points }) => sum + points, 0);
    const rows = Math.ceil(total / WIDE);
    const data = new Float32Array(WIDE * rows * MOMENTS * 4);
    const first: number[] = [];
    const parts = new Float32Array(total * 2);
    const inks = new Float32Array(total * 4);
    const widths = new Float32Array(total);
    let next = 0;
    for (const { path, points, taper, colour, light, width } of all) {
      first.push(next);
      for (let k = 0; k < points; k++, next++) {
        const thin = taper ? 1 - 0.65 * (k / points) : 1;
        parts.set([next, k < points - 1 ? 1 : 0], next * 2);
        inks.set([...colour, light * 1.1 * thin], next * 4);
        widths[next] = width * thin;
        for (let m = 0; m < MOMENTS; m++) data.set(path(k / (points - 1), m / MOMENTS), (m * rows * WIDE + next) * 4);
      }
    }
    const body = new DataTexture(data, WIDE, rows * MOMENTS, RGBAFormat, FloatType);
    body.minFilter = body.magFilter = NearestFilter;
    body.needsUpdate = true;
    const uniforms = { ...this.values, body: { value: body } };
    const glow = {
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    } as const;

    const lines = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(1, 1);
    lines.setAttribute("position", plane.getAttribute("position"));
    lines.setIndex(plane.index);
    lines.setAttribute("part", new InstancedBufferAttribute(parts, 2));
    lines.setAttribute("ink", new InstancedBufferAttribute(inks, 4));
    lines.setAttribute("width", new InstancedBufferAttribute(widths, 1));
    lines.instanceCount = total;

    // One light for the visitor, then everybody else, spread over all of its strands.
    const spots: number[] = [];
    const lights: number[] = [];
    const natures: number[] = [];
    const cell = (strand: number, along: number, colour: readonly number[], light: number, size: number) => {
      const step = along * ((all[strand]?.points ?? 2) - 1);
      const from = (first[strand] ?? 0) + Math.min(Math.floor(step), (all[strand]?.points ?? 2) - 2);
      spots.push(from, from + 1, step - Math.floor(step));
      lights.push(...colour, light);
      natures.push(size, (spots.length * 0.754877) % 1);
    };
    cell(HELD.arm, HELD.along, [1, 1, 1], 0.4, 0.05);
    const share = all.map(({ points, fine, width }) => points * (fine ? 0.4 : 1) * Math.min(1, width * 90));
    const sum = share.reduce((a, b) => a + b, 0);
    all.forEach((strand, index) => {
      const count = Math.round(((share[index] ?? 0) / sum) * CELLS);
      for (let k = 0; k < count; k++) {
        const luck = (k * 0.618 + index * 0.37) % 1;
        const person = luck < 0.28;
        cell(
          index,
          (k + 0.5) / count,
          person ? (WARM[k % 4] ?? WARM[0]) : strand.colour,
          person ? 0.8 : strand.light * 0.6 * luck,
          person ? 0.045 + 0.02 * luck : 0.024 + 0.02 * luck,
        );
      }
    });
    const cells = new BufferGeometry();
    cells.setAttribute("position", new Float32BufferAttribute(new Float32Array(spots.length), 3));
    cells.setAttribute("spot", new Float32BufferAttribute(spots, 3));
    cells.setAttribute("ink", new Float32BufferAttribute(lights, 4));
    cells.setAttribute("nature", new Float32BufferAttribute(natures, 2));

    const skin = new PlaneGeometry(1, Math.PI * 2, RINGS, SLICES).translate(0.5, Math.PI, 0);
    const pair = new BufferGeometry();
    pair.setAttribute(
      "position",
      new Float32BufferAttribute(
        eyes.flatMap(() => [...plane.getAttribute("position").array]),
        3,
      ),
    );
    pair.setAttribute(
      "middle",
      new Float32BufferAttribute(
        eyes.flatMap(({ at }) => [...at, ...at, ...at, ...at]),
        3,
      ),
    );
    pair.setIndex(eyes.flatMap((_, i) => [...(plane.index?.array ?? [])].map((corner) => corner + i * 4)));

    this.group.add(
      new Mesh(skin, paint(shared, { ...glow, vertexShader: skinVertex, fragmentShader: skinFragment, side: 2 })),
      new Mesh(lines, paint(shared, { ...glow, vertexShader: strandVertex, fragmentShader: strandFragment })),
      new Points(cells, paint(shared, { ...glow, vertexShader: cellVertex, fragmentShader: cellFragment })),
      new Mesh(
        pair,
        paint(shared, {
          uniforms,
          vertexShader: eyeVertex,
          fragmentShader: eyeFragment,
          transparent: true,
          depthWrite: false,
        }),
      ),
    );
    for (const child of this.group.children) child.frustumCulled = false;
    this.group.scale.setScalar(SCALE);
  }

  resize(width: number, height: number) {
    this.values.pixels.value = { x: width / 2, y: height / 2 };
    this.values.tall.value = height / 2;
  }

  set density(density: number) {
    this.values.density.value = density;
  }

  /** From 0 to 1: how much one of its lights belongs to the visitor. */
  set mine(share: number) {
    this.values.mine.value = share;
  }

  /** Swims with `velocity`, looks where `heading` says, and its eyes follow somebody. */
  update(delta: number, seen: Vector3, view: Matrix3) {
    const { group, velocity, values, lean, turn, spot } = this;
    const speed = velocity.length();
    values.beat.value = (values.beat.value + delta * (0.3 + speed * 0.021)) % 1;
    group.position.addScaledVector(velocity, delta);
    // It leans into its way, and what hangs down stays behind.
    const tilt = Math.min(0.72, speed * 0.05);
    turn.setFromAxisAngle(spot.set(0, 1, 0), this.heading + Math.PI);
    if (speed > 0.05) {
      spot.set(velocity.z, 0, -velocity.x).normalize();
      lean.setFromAxisAngle(spot, tilt).multiply(turn);
    } else lean.copy(turn);
    group.quaternion.slerp(lean, Math.min(1, delta * 1.6));
    group.updateMatrixWorld(true);
    spot.copy(velocity).multiplyScalar(-0.016).applyQuaternion(turn.copy(group.quaternion).invert());
    values.drag.value.lerp(spot, Math.min(1, delta * 1.2));
    values.squeeze.value = Math.sin(values.beat.value * Math.PI);
    this.blinks -= delta;
    if (this.blinks < -0.2) this.blinks = 2 + Math.random() * 4;
    values.lid.value = this.blinks < 0 ? 1.2 * Math.abs(1 + this.blinks / 0.1) : 1.2;
    // Where the visitor is, as the eye of the camera sees it.
    spot.copy(seen).sub(group.position).normalize().applyMatrix3(this.pose.copy(view));
    spot.z = Math.max(0.55, spot.z);
    values.gaze.value.lerp(spot.normalize(), Math.min(1, delta * 4));
  }

  /** The place on its arm where somebody can hold on. */
  hand(to: Vector3) {
    const [x, y, z] = this.held.path(HELD.along, this.values.beat.value);
    const hang = Math.max(0, -0.25 - y);
    const pull = (hang * hang * 0.5) / (1 + hang * 0.5);
    const { drag } = this.values;
    return this.group.localToWorld(to.set(x, y, z).addScaledVector(drag.value, pull));
  }
}
