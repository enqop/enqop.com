import {
  BufferGeometry,
  CustomBlending,
  Float32BufferAttribute,
  Group,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  Vector3,
} from "three";
import { finish, noise, paint } from "../air";
import { Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { createLuck } from "../luck";
import type { Host, Place, Thing } from "../thing";

/** What rundiff found in 57 updates of a sample API. */
export const LINES = 217_388;
export const RUN = 1_305;

const vertex = /* glsl */ `
  attribute vec2 nature; // whether it runs, luck
  uniform float time;
  uniform float share;
  uniform float density;
  uniform float bright;
  uniform vec3 middle;
  uniform vec3 feet;
  varying vec3 tone;
  varying float cover;
  ${noise}
  void main() {
    vec3 at = position;
    float out_ = distance(at.xz, middle.xz);
    // The answer runs outwards from the desk.
    float done = smoothstep(0.0, 1.0, share * 34.0 - out_ + nature.y * 2.0);
    float front = smoothstep(2.6, 0.0, abs(share * 34.0 - out_)) * step(0.001, share) * step(share, 0.999);
    at.y += 0.05 * sin(time * (0.8 + nature.y) + at.x + nature.y * 20.0);
    at.y += done * nature.x * (0.55 + 0.7 * nature.y);
    at.y -= done * (1.0 - nature.x) * 0.3;
    vec2 off = at.xz - feet.xz;
    float near = 1.0 - smoothstep(0.2, 1.7, length(off));
    at.xz += normalize(off + 0.001) * near * 0.5;
    vec4 seen = viewMatrix * vec4(at, 1.0);
    float glow = mix((0.25 + 1.3 * pow(noise(at.xz * 0.22 + time * 0.22), 2.0)) * (0.4 + nature.y), mix(0.0, 2.4, nature.x), done);
    glow += front * 1.4;
    vec3 night = mix(vec3(0.055, 0.17, 0.30), vec3(0.34, 1.0, 0.60), done * nature.x) * glow;
    vec3 noon = mix(vec3(0.02, 0.20, 0.62), vec3(0.0, 0.42, 0.20), done * nature.x);
    cover = bright * min(1.0, glow) * 0.9;
    tone = mix(night, noon * cover, smoothstep(0.0, 0.6, bright));
    float size = mix(0.026 + 0.022 * nature.y, 0.15, done * nature.x);
    gl_PointSize = clamp(size * 950.0 / -seen.z, 0.9, 26.0) * density * (1.0 - 0.35 * bright);
    tone *= clamp(size * 950.0 / -seen.z, 0.12, 1.0) * smoothstep(210.0, 40.0, -seen.z);
    gl_Position = projectionMatrix * seen;
    if (glow < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;
const fragment = /* glsl */ `
  varying vec3 tone;
  varying float cover;
  void main() {
    float far = length(gl_PointCoord - 0.5) * 2.0;
    float soft = pow(max(1.0 - far, 0.0), 1.6);
    // At night it only adds light. By day it is a dot with a colour, or nobody would see it.
    float solid = smoothstep(1.0, 0.7, far) * cover;
    gl_FragColor = vec4(mix(tone * soft, tone * solid, step(0.001, cover)), solid);
    ${finish}
  }
`;

/** A meadow with one light for every changed line, and rundiff to find the ones that matter. */
export class Meadow implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly lights;
  private readonly board: Sign;
  private run = false;
  private share = 0;
  private told = false;

  constructor(host: Host, { iron, brass }: Materials) {
    this.host = host;
    const { land, shared } = host;
    const { x, z, radius } = spots.meadow;
    const luck = createLuck(LINES);
    const places = new Float32Array(LINES * 3);
    const natures = new Float32Array(LINES * 2);
    const every = LINES / RUN;
    let next = every / 2;
    for (let i = 0; i < LINES; i++) {
      const [out, turn] = [Math.sqrt(luck()) * (radius + 3), luck() * Math.PI * 2];
      const [u, v] = [x + Math.sin(turn) * out, z + Math.cos(turn) * out];
      places.set([u, land.height(u, v) + 0.08 + luck() ** 2 * 0.62, v], i * 3);
      const runs = i >= next;
      if (runs) next += every;
      natures.set([runs ? 1 : 0, luck()], i * 2);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(places, 3));
    geometry.setAttribute("nature", new Float32BufferAttribute(natures, 2));
    this.lights = new Points(
      geometry,
      paint(shared, {
        uniforms: { share: { value: 0 }, density: { value: 1 }, middle: { value: new Vector3(x - 11, 0, z - 11) } },
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
      }),
    );
    this.lights.frustumCulled = false;

    const kit = new Kit();
    const desk = { x: x - 11, z: z - 11 };
    const y = land.height(desk.x, desk.z);
    kit.block([1.3, 1.05, 0.5], iron, desk.x, y - 0.05, desk.z, 0.78);
    kit.box([1.4, 0.05, 0.58], brass, desk.x, y + 1, desk.z, 0.78);
    const screen = new Sign(shared, 1, 0.56, ({ context, width, height, write }) => {
      context.fillStyle = "#0a0f16";
      context.fillRect(0, 0, width, height);
      write("$ rundiff npm test", 0.07, 0.08, 0.085, { mono: true, color: "#6bffaa" });
    }).at(desk.x, y + 1.42, desk.z, 0.78 + Math.PI, 0);
    kit.box([1.08, 0.64, 0.05], iron, desk.x + 0.03, y + 1.1, desk.z + 0.03, 0.78);
    this.group.add(screen.mesh);
    this.board = new Sign(
      shared,
      3.4,
      1.35,
      ({ context, width, height, write }) => {
        context.fillStyle = "#07090c";
        context.fillRect(0, 0, width, height);
        context.fillStyle = this.run ? "#6bffaa" : "#5fa8d8";
        context.fillRect(0, 0, 0.05, height);
        const count = (this.run ? RUN : LINES).toLocaleString("en");
        write("rundiff", 0.2, 0.1, 0.19, { bold: true });
        write(count, 0.2, 0.36, 0.42, { bold: true });
        write(
          this.run ? "changed lines that the tests execute" : "changed lines in 57 dependency updates",
          0.2,
          0.93,
          0.13,
          { color: "#b9c4d4" },
        );
      },
      { clear: false },
    );
    const facing = -2.3;
    this.board.at(desk.x + 2.5, y + 1.75, desk.z - 0.7, facing);
    for (const side of [-1, 1])
      kit.box(
        [0.08, 2.4, 0.08],
        iron,
        desk.x + 2.5 + Math.cos(facing) * side * 1.75,
        y - 0.1,
        desk.z - 0.7 - Math.sin(facing) * side * 1.75,
        facing,
      );
    this.group.add(this.lights, this.board.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push({ at: new Vector3(desk.x - 0.8, y + 2.6, desk.z - 0.6), strength: 0.4 });
    this.things = [
      {
        id: "tests",
        at: new Vector3(desk.x, y + 1, desk.z),
        reach: 2.6,
        label: () => (this.run ? "Show every changed line" : "Run the project’s tests"),
        use: () => this.press(),
      },
    ];
  }

  press() {
    this.run = !this.run;
    this.board.write();
    const { host } = this;
    if (!this.run) return host.sound?.tick(false);
    host.sound?.sweep();
    if (!this.told) host.say("rundiff runs the tests, and keeps only the changed lines that executed.");
  }

  set density(density: number) {
    const uniform = this.lights.material.uniforms.density;
    if (uniform) uniform.value = density;
  }

  update(delta: number) {
    this.share = Math.max(0, Math.min(1, this.share + (this.run ? delta / 2.8 : -delta / 0.8)));
    const uniform = this.lights.material.uniforms.share;
    if (uniform) uniform.value = this.share;
    if (this.share < 1 || this.told) return;
    this.told = true;
    const { host } = this;
    host.note("read", "At rundiff, you reduced 217,388 changed lines to 1,305.");
    host.say("1,305 of 217,388 changed lines were executed.");
  }
}
