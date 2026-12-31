import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Points,
  type ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { funnel, question, stories } from "@/content/dot";
import { dot as lines } from "@/content/lines";
import { finish, noise, paint, skin } from "../air";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { luckOf } from "../luck";
import type { Host, Place, Thing } from "../thing";

const MANY = 936;
const DAYS = [398, 200, 100, 47];
/** Seconds until a night of reading has become a page. */
const NIGHT = 7.5;
const COLORS = ["#ff4a3a", "#58a6ff", "#2fb574", "#ffc93a", "#ff9ec4"].map((color) => new Color(color));
type Spot = readonly [x: number, y: number, color: number, size: number];

const ring = (i: number, n: number, x: number, y: number, r: number, color: number, size = 1): Spot => {
  // Like the seeds of a sunflower: every dot has the same room.
  const out = Math.sqrt((i + 0.5) / n) * r;
  const turn = i * 2.39996;
  return [x + Math.cos(turn) * out, y + Math.sin(turn) * out, color, size];
};

/** What the dots can be. Each picture says where every single one of them goes, in meters. */
const pictures: readonly ((i: number) => Spot)[] = [
  // The cover: five discs that overlap.
  (i) => {
    const [n, which] = [Math.floor(MANY / 5), Math.min(4, Math.floor(i / Math.floor(MANY / 5)))];
    const [x, y, r] = [
      [-1.9, 0.5, 1.2],
      [0.1, 1, 1.35],
      [2, 0.2, 1],
      [0.7, -1, 0.95],
      [-1, -1.1, 0.8],
    ][which] as [number, number, number];
    return ring(i % n, n, x, y, r, which);
  },
  // One dot for each day that a certificate may be valid: 398, 200, 100 and 47.
  (i) => {
    let [row, left] = [0, i];
    while (row < 4 && left >= (DAYS[row] ?? 0)) left -= DAYS[row++] ?? 0;
    if (row === 4) return [-3.2 + (left % 40) * 0.16, -2.3 - Math.floor(left / 40) * 0.14, 1, 0];
    const top = [2.3, 0.5, -0.6, -1.4][row] ?? 0;
    return [-3.2 + (left % 50) * 0.131, top - Math.floor(left / 50) * 0.17, row === 3 ? 0 : 3, 0.62];
  },
  // A lattice, which is what the new keys are hidden in, and one short way through it.
  (i) => {
    const [columns, rows] = [36, 24];
    if (i < columns * rows) {
      const [u, v] = [(i % columns) - columns / 2 + 0.5, Math.floor(i / columns) - rows / 2 + 0.5];
      return [u * 0.185 + v * 0.062, v * 0.18 - u * 0.03, (u + v) % 7 === 0 ? 2 : 1, 0.62];
    }
    const t = (i - columns * rows) / (MANY - columns * rows);
    return [-2.4 + t * 4.4, -1.1 + t * 2.3 + Math.sin(t * 9) * 0.35, 0, 1.15];
  },
  // A moth.
  (i) => {
    const side = i % 2 ? 1 : -1;
    const t = Math.floor(i / 2) / (MANY / 2);
    if (t < 0.1) return [Math.sin(i) * 0.12, 0.9 - t * 19, 4, 0.9];
    if (t < 0.14) return [side * (0.1 + (t - 0.1) * 17), 1 + (t - 0.1) * 18, 4, 0.6];
    const wing = t < 0.62;
    const k = wing ? (t - 0.14) / 0.48 : (t - 0.62) / 0.38;
    const [x, y] = ring(Math.floor(k * 220), 220, 0, 0, 1, 0);
    return wing
      ? [side * (1.35 + x * 1.2), 0.55 + y * 0.72 + x * 0.42, i % 7 ? 3 : 0, 0.95]
      : [side * (0.95 + x * 0.8), -0.75 + y * 0.72 - x * 0.2, i % 5 ? 0 : 3, 0.95];
  },
];

/** The morning page as a place: dots that become a picture, and a red one that can’t wait. */
export class Dot implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly dots: Points<BufferGeometry, ShaderMaterial>;
  private readonly page: Sign;
  private readonly ball: Mesh;
  private readonly disc = new Vector3();
  /** Which picture is shown. The first one is the cover. */
  private now = 0;
  private share = 1;
  private readonly read = new Set<number>();
  private answered: boolean;
  private jump = 0;
  /** From 0 to 1, how much of the night is over. */
  private night = 0;

  constructor(host: Host, answered: boolean, { pale, iron }: Materials) {
    this.host = host;
    this.answered = answered;
    const { shared } = host;
    const { x, y, z } = spots.dot;
    const kit = new Kit();
    kit.add(new CylinderGeometry(8.6, 8.9, 0.6, 80), pale, x, y - 0.1, z);
    kit.solids.push({ x, z, wide: 8.7, deep: 0, round: true, bottom: y - 1, top: y + 0.2 });
    const floor = y + 0.2;

    const geometry = new BufferGeometry();
    const natures = new Float32Array(MANY * 2);
    for (let i = 0; i < MANY; i++) natures.set([luckOf(i, 3), luckOf(i, 8)], i * 2);
    geometry.setAttribute("nature", new Float32BufferAttribute(natures, 2));
    for (const name of ["position", "to"]) geometry.setAttribute(name, this.places(0));
    for (const name of ["tone", "toTone"]) geometry.setAttribute(name, this.tones(0));
    this.dots = new Points(
      geometry,
      paint(shared, {
        uniforms: { share: { value: 1 }, density: { value: 1 }, night: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec3 to;
          attribute vec4 tone;
          attribute vec4 toTone;
          attribute vec2 nature;
          uniform float share;
          uniform float night; // how much of the reading is over, and 0 for no reading
          uniform float time;
          uniform float density;
          varying vec3 color;
          ${noise}
          void main() {
            float own = clamp(share * 1.7 - nature.x * 0.7, 0.0, 1.0);
            own = own * own * (3.0 - 2.0 * own);
            vec3 at = mix(position, to, own);
            // On the way they take a turn of their own.
            float off = sin(own * 3.14159);
            at += vec3(sin(nature.y * 40.0), cos(nature.y * 31.0), sin(nature.x * 50.0)) * off * (0.4 + nature.y);
            at.y += sin(time * 1.3 + at.x * 1.6) * 0.03;
            vec4 mixed = mix(tone, toTone, own);
            color = mixed.rgb;
            // Everything that was written last night comes down from the sky. Most of it falls through, and a little stays.
            if (night > 0.0) {
              float from = nature.x * 0.55;
              float fall = clamp((night - from) / 0.3, 0.0, 1.0);
              float turn_ = nature.y * 60.0 + fall * 7.0;
              float wide = mix(9.0, 1.0, smoothstep(0.0, 0.8, fall));
              vec3 stream = vec3(cos(turn_) * wide, mix(34.0, 0.4, fall), sin(turn_) * wide * 0.5);
              bool stays = nature.y < 0.065;
              vec3 kept = vec3(cos(nature.x * 90.0) * 1.5, 0.5 + sin(nature.x * 90.0) * 1.1, 0.0);
              float after = clamp((night - from - 0.3) / 0.2, 0.0, 1.0);
              vec3 gone = vec3(cos(turn_) * (1.0 + after * 5.0), 0.4 - after * after * 5.2, sin(turn_) * (1.0 + after * 3.0));
              vec3 now = fall < 1.0 ? stream : stays ? mix(stream, kept, after) : gone;
              at = mix(now, at, smoothstep(0.88, 1.0, night));
              vec3 grey = vec3(0.30, 0.33, 0.38);
              color = mix(mix(grey, mixed.rgb, stays ? smoothstep(0.0, 1.0, after) : 0.12), mixed.rgb, smoothstep(0.86, 1.0, night));
              mixed.a *= mix(stays ? 1.3 : 0.75 * (1.0 - after), 1.0, smoothstep(0.88, 1.0, night));
            }
            vec4 seen = modelViewMatrix * vec4(at, 1.0);
            gl_PointSize = clamp(0.235 * mixed.a * 960.0 / -seen.z, 0.0, 80.0) * density;
            gl_Position = projectionMatrix * seen;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 color;
          void main() {
            float far = length(gl_PointCoord - 0.5) * 2.0;
            if (far > 0.96) discard;
            gl_FragColor = vec4(color * (1.18 - 0.35 * gl_PointCoord.y), 1.0);
            ${finish}
          }
        `,
      }),
    );
    this.dots.frustumCulled = false;
    // It looks towards the road, which comes from the lake.
    const yaw = Math.atan2(-x, -z);
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const local = (u: number, up: number, v: number) => new Vector3(x + u * c + v * s, floor + up, z - u * s + v * c);
    this.dots.position.copy(local(-1.6, 5.3, -4.4));
    this.dots.scale.setScalar(1.4);
    this.dots.rotation.y = yaw;

    const name = new Sign(
      shared,
      9,
      2,
      ({ context, width, write }) => {
        write("Dot", 0, 0, 1.1, { bold: true });
        context.fillStyle = "#ff3b2c";
        context.beginPath();
        context.arc(2.28, 1.05, 0.13, 0, 7);
        context.fill();
        write("My personal daily briefing", 0.04, 1.44, 0.42, { color: "#c9d2df", wide: width });
      },
      { sky: true },
    );
    const over = local(-1.4, 10.6, -4.6);
    name.at(over.x, over.y, over.z, yaw);

    const page = local(6.1, 3.35, -1.6);
    const turned = yaw - 0.5;
    this.page = new Sign(shared, 5.6, 5.4, (pen) => this.draw(pen), { density: 190 });
    this.page.at(page.x, page.y, page.z, turned);
    const [bx, bz] = [page.x - Math.sin(turned) * 0.08, page.z - Math.cos(turned) * 0.08];
    kit.box([5.75, 5.55, 0.1], iron, bx, page.y - 2.775, bz, turned);
    for (const side of [-1.9, 1.9])
      kit.block(
        [0.16, 1.2, 0.16],
        iron,
        bx + Math.cos(turned) * side,
        floor - 0.2,
        bz - Math.sin(turned) * side,
        turned,
      );

    this.ball = new Mesh(
      new SphereGeometry(0.42, 32, 22),
      skin(
        new MeshStandardMaterial({ color: 0xff3b2c, roughness: 0.3, emissive: 0xff2a1a, emissiveIntensity: 0.4 }),
        shared,
      ),
    );
    this.ball.castShadow = true;
    this.disc.copy(local(-5.6, 0, 1.8));
    kit.add(
      new CylinderGeometry(0.8, 0.8, 0.06, 40),
      createGlow(shared, 0xf2efe6, 0.7),
      this.disc.x,
      floor + 0.03,
      this.disc.z,
    );
    this.ball.position.copy(this.disc);
    kit.build(this.group);
    this.solids = kit.solids;
    this.group.add(this.dots, this.page.mesh, name.mesh, this.ball);
    this.glows.push(
      { at: local(-1, 4.6, 2.6), strength: 1.1, bare: true },
      { at: local(4.6, 4.4, 1.6), strength: 0.7, bare: true },
    );
    const stand = local(1.4, 1, 3.4);
    const asked = () => this.read.size >= stories.length && !this.answered && this.now === stories.length;
    this.things = [
      {
        id: "dot",
        at: stand,
        reach: 4.8,
        label: () =>
          this.night > 0 && this.night < 1
            ? undefined
            : asked()
              ? question.answers[0]
              : this.now === 0
                ? "Make today’s page"
                : "Next story",
        detail: () => (asked() && !(this.night > 0 && this.night < 1) ? question.ask : undefined),
        use: () => (asked() ? this.answer(0) : this.now === 0 ? this.begin() : this.next()),
        other: {
          label: () => (asked() ? question.answers[1] : this.now > 0 && this.speaks ? "Read it to me" : ""),
          use: () => (asked() ? this.answer(1) : this.aloud()),
        },
      },
    ];
  }

  /** Some browsers have a voice. */
  private get speaks() {
    return "speechSynthesis" in window;
  }

  /** The night begins: everything comes in, and is read. */
  private begin() {
    const { host } = this;
    this.night = 0.001;
    host.act("press");
    host.sound?.sweep();
    host.say(...lines.night);
    this.page.write();
  }

  private aloud() {
    const story = stories[this.now - 1];
    if (!story) return;
    speechSynthesis.cancel();
    const words = new SpeechSynthesisUtterance(`${story.title}. ${story.text} ${story.because}`);
    words.lang = "en";
    words.volume = 0.8;
    speechSynthesis.speak(words);
  }

  /** How far each part of the night is, for the board. */
  private get counted() {
    const { night } = this;
    const [all, kept, last] = funnel;
    const share = Math.min(1, night / 0.72);
    return [
      Math.round(all.count * share),
      Math.round(kept.count * Math.max(0, share * 1.3 - 0.3)),
      night > 0.88 ? last.count : 0,
    ];
  }

  private draw({ context, width, height, write }: Pen) {
    const story = this.night > 0 && this.night < 1 ? undefined : stories[this.now - 1];
    const [ink, soft, quiet] = ["#14130f", "#3a382f", "#66634f"];
    const serif = 'Georgia, "Times New Roman", serif';
    context.fillStyle = "#f4f2ec";
    context.beginPath();
    context.roundRect(0, 0, width, height, 0.12);
    context.fill();
    context.fillStyle = "#ff3b2c";
    context.beginPath();
    context.arc(0.47, 0.5, 0.085, 0, 7);
    context.fill();
    write(story ? `Story ${this.now} of ${stories.length}` : "Dot", 0.68, 0.33, 0.24, { color: quiet });
    context.textAlign = "right";
    write("Sample page", width - 0.4, 0.33, 0.2, { color: quiet });
    context.textAlign = "left";
    if (!story) {
      const running = this.night > 0;
      const end = write(running ? "Reading the night" : "It reads the news, so I don’t have to.", 0.4, 0.95, 0.52, {
        family: serif,
        bold: true,
        color: ink,
        wide: 4.8,
      });
      if (!running) {
        write(
          "Every night it goes through what was written about AI, engineering and security. In the morning there is one page, with a source for every claim.",
          0.4,
          end + 0.1,
          0.27,
          { color: soft, wide: 4.8 },
        );
        return;
      }
      this.counted.forEach((count, index) => {
        const y = 2 + index * 1.08;
        write(String(count), 0.4, y, 0.68, { bold: true, color: index === 2 ? "#d3281b" : ink });
        write(funnel[index]?.text ?? "", 2.3, y + 0.24, 0.28, { color: soft });
      });
      return;
    }
    let y = write(story.title, 0.4, 0.82, 0.42, { family: serif, bold: true, color: ink, wide: 4.8 });
    y = write(story.text, 0.4, y, 0.235, { color: soft, wide: 4.8 });
    write(story.why, 0.4, y + 0.04, 0.235, { bold: true, color: ink, wide: 4.8 });
    // How sure it is, as a line and in words.
    context.fillStyle = "#d9d5c8";
    context.fillRect(0.4, 4.24, 4.8, 0.06);
    context.fillStyle = story.sure > 0.9 ? "#23835a" : "#b06a12";
    context.fillRect(0.4, 4.24, 4.8 * story.sure, 0.06);
    write(`${Math.round(story.sure * 100)}% sure. ${story.because}`, 0.4, 4.38, 0.19, { color: ink, wide: 4.8 });
    write(story.source, 0.4, 4.98, 0.18, { color: quiet });
  }

  private places(picture: number) {
    const draw = pictures[picture] ?? pictures[0];
    const at = new Float32Array(MANY * 3);
    for (let i = 0; i < MANY; i++) {
      const [x = 0, y = 0] = draw?.(i) ?? [];
      at.set([x, y, (luckOf(i, 5) - 0.5) * 0.3], i * 3);
    }
    return new Float32BufferAttribute(at, 3);
  }

  private tones(picture: number) {
    const draw = pictures[picture] ?? pictures[0];
    const tones = new Float32Array(MANY * 4);
    for (let i = 0; i < MANY; i++) {
      const [, , color = 0, size = 1] = draw?.(i) ?? [];
      const { r, g, b } = COLORS[color] ?? new Color(1, 1, 1);
      tones.set([r, g, b, size], i * 4);
    }
    return new Float32BufferAttribute(tones, 4);
  }

  private next() {
    const { host, dots } = this;
    const { geometry } = dots;
    const to = (this.now % stories.length) + 1;
    geometry.setAttribute("position", geometry.getAttribute("to"));
    geometry.setAttribute("tone", geometry.getAttribute("toTone"));
    geometry.setAttribute("to", this.places(to));
    geometry.setAttribute("toTone", this.tones(to));
    this.now = to;
    this.share = 0;
    this.jump = 1;
    this.read.add(to);
    this.page.write();
    host.act("press");
    host.sound?.mend();
  }

  private answer(index: number) {
    const { host } = this;
    if (index !== question.right) {
      host.sound?.tick(false);
      host.say(question.no);
      this.read.clear();
      return;
    }
    this.answered = true;
    this.jump = 1;
    host.sound?.pass();
    host.act("cheer");
    host.say(question.yes);
    host.note("dot", "You read a whole morning page, and remembered what was on it.");
    host.find("dot");
  }

  set density(density: number) {
    const uniform = this.dots.material.uniforms.density;
    if (uniform) uniform.value = density;
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    if (this.night > 0 && this.night < 1) {
      const before = Math.floor(this.night * 40);
      this.night = Math.min(1, this.night + delta / NIGHT);
      if (Math.floor(this.night * 40) !== before) {
        this.page.write();
        if (this.night < 0.8) this.host.sound?.note(880 * 2 ** ((before % 5) / 6), 0.014);
      }
      if (this.now === 0 && this.night > 0.84) this.next();
      if (this.night === 1) this.page.write();
    }
    const { ball, disc, host, dots } = this;
    this.share = Math.min(1, this.share + delta / 1.7);
    const uniform = dots.material.uniforms.share;
    if (uniform) uniform.value = this.share;
    const { night } = dots.material.uniforms;
    if (night) night.value = this.night < 1 ? this.night : 0;
    this.jump = Math.max(0, this.jump - delta * 0.7);
    const beat = (host.shared.time.value * 1.05) % 1;
    const high = 4 * beat * (1 - beat);
    ball.position.y = disc.y + 0.06 + 0.42 + high * (0.9 + this.jump * 1.8);
    // Flat when it lands, and long on the way.
    const flat = 1 - Math.max(0, 0.16 - high) * 1.9;
    ball.scale.set(1 / Math.sqrt(flat), flat, 1 / Math.sqrt(flat));
  }
}
