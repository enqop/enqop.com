import {
  ACESFilmicToneMapping,
  HalfFloatType,
  type Light,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { noise } from "./air";
import type { Pace } from "./pace";

/** From the best picture to the quickest: pixels for each point, lights that bleed, smooth edges, share of the grass. */
const LEVELS = [
  { density: 2, bloom: true, smooth: 4, grass: 1 },
  { density: 1.5, bloom: true, smooth: 4, grass: 0.8 },
  { density: 1.15, bloom: true, smooth: 2, grass: 0.55 },
  { density: 0.9, bloom: false, smooth: 0, grass: 0.4 },
  { density: 0.65, bloom: false, smooth: 0, grass: 0.25 },
] as const;
/** Slower than this for a while, in seconds a frame, and the picture becomes simpler. */
const SLOW = 1 / 40;
/** Seconds of slow frames before that happens. One frame counts for this much at most: anything can stop once. */
const PATIENCE = 1.1;
const HICCUP = 0.12;
/** From this level on, the shadows are drawn only every third time. */
const LAZY = 3;
/** This many good frames in a row, and it can have more detail. */
const EASY = 80;
const QUICK = 1 / 50;
/** Where everybody begins, so that no graphics card gets everything at once. */
const FIRST = 2;
/** The longest that the first picture waits for the graphics card, in milliseconds. */
const PATIENT = 20_000;
/** The same for one piece of work. */
const STUCK = 3000;
/** A layer that holds only what is rehearsed, and the size of the picture for that. */
const ALONE = 31;
const STAMP = 64;
/** Pieces of work that the graphics card may have before it. */
const AHEAD = 3;

/** The last thing between the valley and an eye: grain, dark corners, and the mistakes in the picture. */
const eye = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    /** How dark everything is, from 0 to 1. */
    dark: { value: 0 },
    /** How broken the picture is, from 0 to 1. */
    broken: { value: 0 },
    aspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 spot;
    void main() {
      spot = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float dark;
    uniform float broken;
    uniform float aspect;
    varying vec2 spot;
    ${noise}
    void main() {
      vec2 at = spot;
      float beat = floor(time * 14.0);
      // Bands of the picture slip to the side, and parts of it arrive as large squares.
      float band = floor(at.y * (6.0 + 22.0 * luck(vec2(beat, 1.0))));
      float slip = step(1.0 - broken * 0.55, luck(vec2(band, beat)));
      at.x += slip * (luck(vec2(beat, band)) - 0.5) * 0.09 * broken;
      vec2 cell = vec2(26.0 * aspect, 26.0);
      vec2 square = floor(at * cell);
      float coarse = step(1.0 - broken * 0.22, luck(square * 0.37 + floor(beat * 0.5)));
      at = mix(at, (square + 0.5) / cell, coarse);
      vec2 out_ = spot - 0.5;
      vec2 spread = out_ * dot(out_, out_) * (0.006 + broken * 0.03) + vec2(broken * slip * 0.012, 0.0);
      vec3 color = vec3(
        texture2D(tDiffuse, at + spread).r,
        texture2D(tDiffuse, at).g,
        texture2D(tDiffuse, at - spread).b);
      color *= 1.0 - 0.42 * smoothstep(0.4, 1.0, length(out_ * vec2(min(aspect, 1.5) * 0.85, 1.0)));
      color += (luck(gl_FragCoord.xy + fract(time) * 91.0) - 0.5) * 0.02;
      gl_FragColor = vec4(max(color, 0.0) * (1.0 - dark), 1.0);
    }
  `,
};

/** Draws the valley as well as the computer can without getting slow. */
export class Lens {
  readonly renderer: WebGLRenderer;
  readonly size = new Vector2(1, 1);
  /** Called with the share of the grass that can be drawn, and the pixels for each point. */
  onDetail: ((grass: number, density: number) => void) | undefined;
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly eye: ShaderPass;
  private level: number = FIRST;
  /** The best level that is still worth trying. */
  private best = 0;
  private slow = 0;
  private quick = 0;
  private drawn = 0;
  private readonly fences: WebGLSync[] = [];

  constructor(canvas: HTMLCanvasElement, scene: Scene, camera: PerspectiveCamera, gentle: boolean) {
    this.renderer = new WebGLRenderer({ canvas, powerPreference: "high-performance" });
    // Asking for mistakes makes the browser wait for each program, so only somebody who changes one asks.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.34, 0.75, 0.7);
    this.eye = new ShaderPass(eye);
    this.composer.addPass(new RenderPass(scene, camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.eye);
    // A small screen is mostly a phone, which gets warm.
    if (Math.min(screen.width, screen.height) < 600) this.best = FIRST;
    if (gentle) this.level = this.best = LEVELS.length - 1;
  }

  private get quality() {
    return LEVELS[this.level] ?? LEVELS[0];
  }

  /** At noon there is much more light, so less of it is let in, and only the sun itself shines. */
  set day(day: number) {
    this.renderer.toneMappingExposure = 1.15 - day * 0.36;
    this.bloom.strength = 0.34 - day * 0.24;
    this.bloom.threshold = 0.7 + day * 0.5;
  }

  resize(width: number, height: number) {
    this.size.set(width, height);
    const { smooth, grass, bloom } = this.quality;
    const density = Math.min(this.quality.density, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(density);
    this.renderer.setSize(width, height, false);
    this.composer.renderTarget1.samples = this.composer.renderTarget2.samples = smooth;
    this.composer.setPixelRatio(density);
    this.composer.setSize(width, height);
    this.bloom.enabled = bloom;
    this.show("aspect", width / height);
    this.onDetail?.(grass, density);
  }

  /**
   * Lets the graphics card get ready before the first picture. It translates about a hundred programs, and does so in
   * the background, as long as nobody draws with one that isn't finished: then the whole page would have to wait.
   */
  async prepare(scene: Scene, camera: PerspectiveCamera, pace: Pace, report: (share: number) => void) {
    const { renderer } = this;
    scene.updateMatrixWorld(true);
    const parts = [...scene.children];
    for (const [index, part] of parts.entries()) {
      // The programs depend on what is drawn into, so it has to be the same as later.
      renderer.setRenderTarget(this.composer.renderTarget1);
      renderer.compile(part, camera, scene);
      renderer.setRenderTarget(null);
      report((index / parts.length) * 0.2);
      await pace();
    }
    const textures = new Set<Texture>();
    scene.traverse((object) => {
      const { map } = ((object as Mesh).material ?? {}) as { map?: Texture | null };
      if (map?.image) textures.add(map);
    });
    let sent = 0;
    for (const texture of textures) {
      renderer.initTexture(texture);
      report(0.2 + (++sent / textures.size) * 0.2);
      await pace();
    }
    const programs = (renderer.info.programs ?? []) as unknown as readonly { isReady(): boolean }[];
    const began = performance.now();
    for (;;) {
      const done = programs.filter((program) => program.isReady()).length;
      report(0.4 + (done / Math.max(1, programs.length)) * 0.2);
      // A browser that never says so shouldn't keep anybody waiting.
      if (done === programs.length || performance.now() - began > PATIENT) break;
      await new Promise((go) => setTimeout(go, 30));
      await pace();
    }
    await this.rehearse(scene, camera, pace, (share) => report(0.6 + share * 0.4));
  }

  /**
   * Draws everything once, on a picture as small as a stamp. The graphics card finishes its programs and fetches the
   * shapes only when they are used, and all of them in one frame would hold up the page.
   */
  private async rehearse(scene: Scene, camera: PerspectiveCamera, pace: Pace, report: (share: number) => void) {
    const { renderer, composer } = this;
    const { shadowMap } = renderer;
    const groups = new Map<unknown, Object3D[]>();
    const lights: Object3D[] = [];
    scene.traverse((object) => {
      if ((object as Light).isLight) lights.push(object);
      const { material } = object as Mesh;
      if (!material) return;
      // Those with the same program can go together.
      const { currentProgram } = renderer.properties.get(material) as { currentProgram?: unknown };
      const key = currentProgram ?? material;
      const group = groups.get(key);
      if (group) group.push(object);
      else groups.set(key, [object]);
    });
    composer.renderTarget1.samples = composer.renderTarget2.samples = this.quality.smooth;
    composer.setPixelRatio(1);
    composer.setSize(STAMP, STAMP);
    const usual = camera.layers.mask;
    for (const light of lights) light.layers.enable(ALONE);
    shadowMap.autoUpdate = false;
    let done = 0;
    for (const group of groups.values()) {
      for (const object of group) object.layers.enable(ALONE);
      camera.layers.set(ALONE);
      shadowMap.needsUpdate = group.some((object) => object.castShadow);
      renderer.setRenderTarget(composer.renderTarget1);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      camera.layers.mask = usual;
      for (const object of group) object.layers.disable(ALONE);
      await this.finished(AHEAD);
      report(++done / groups.size);
      await pace();
    }
    for (const light of lights) light.layers.disable(ALONE);
    shadowMap.autoUpdate = shadowMap.needsUpdate = true;
    composer.render(0);
    await this.finished();
    await pace();
  }

  /** Waits, without holding up the page, until the graphics card has no more than `rest` pieces of work before it. */
  private async finished(rest = 0) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) this.fences.push(fence);
    gl.flush();
    const began = performance.now();
    while (this.fences.length > rest) {
      const [first] = this.fences;
      if (!first) return;
      const late = performance.now() - began > STUCK;
      if (late || gl.getSyncParameter(first, gl.SYNC_STATUS) === gl.SIGNALED) {
        gl.deleteSync(first);
        this.fences.shift();
      } else await new Promise((go) => setTimeout(go));
    }
  }

  show(what: keyof typeof eye.uniforms, value: number) {
    const uniform = this.eye.uniforms[what];
    if (uniform) uniform.value = value;
  }

  /** It has found the best picture for this computer. */
  get settled() {
    return this.level <= this.best;
  }

  draw(delta: number) {
    const { shadowMap } = this.renderer;
    shadowMap.autoUpdate = this.level < LAZY;
    if (!shadowMap.autoUpdate && ++this.drawn % 3 === 0) shadowMap.needsUpdate = true;
    this.composer.render(delta);
  }

  /** Looks at how long the frames take. Gives up detail when they take too long, and adds some while there is time. */
  watch(passed: number) {
    this.slow = Math.max(0, this.slow + (passed > SLOW ? Math.min(passed, HICCUP) : -2 * passed));
    this.quick = passed < QUICK ? this.quick + 1 : 0;
    const worse = this.slow >= PATIENCE && this.level < LEVELS.length - 1;
    const better = this.quick >= EASY && this.level > this.best;
    if (!worse && !better) return;
    this.slow = this.quick = 0;
    // Far too slow goes down two steps, so that nobody waits for the relief.
    this.level = worse ? Math.min(LEVELS.length - 1, this.level + (passed > 0.09 ? 2 : 1)) : this.level - 1;
    // What was too much once isn't tried again.
    if (worse) this.best = this.level;
    this.resize(this.size.x, this.size.y);
  }

  dispose() {
    this.composer.dispose();
    this.bloom.dispose();
    this.eye.dispose();
    this.renderer.dispose();
  }
}
