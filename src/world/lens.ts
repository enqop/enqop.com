import {
  ACESFilmicToneMapping,
  HalfFloatType,
  type PerspectiveCamera,
  type Scene,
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

  constructor(canvas: HTMLCanvasElement, scene: Scene, camera: PerspectiveCamera, gentle: boolean) {
    this.renderer = new WebGLRenderer({ canvas, powerPreference: "high-performance" });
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

  /** Lets the graphics card get ready for what comes later, so that nothing stops when it comes into view. */
  prepare(scene: Scene, camera: PerspectiveCamera) {
    this.renderer.setRenderTarget(this.composer.renderTarget1);
    void this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(null);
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
