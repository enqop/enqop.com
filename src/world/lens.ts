import {
  ACESFilmicToneMapping,
  type BufferGeometry,
  Frustum,
  HalfFloatType,
  type Light,
  type Material,
  Matrix4,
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
import { Detail } from "./detail";
import type { Pace } from "./pace";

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

/** Anything with a surface: shapes, points and lines. */
type Drawn = Mesh<BufferGeometry, Material>;
const isDrawn = (object: Object3D): object is Drawn => (object as Mesh).material !== undefined;

interface Program {
  isReady(): boolean;
}

/** `compile` goes through everything below as well, which has its own turn. */
function compileOne(renderer: WebGLRenderer, object: Drawn, camera: PerspectiveCamera, scene: Scene) {
  const { children } = object;
  object.children = [];
  renderer.compile(object, camera, scene);
  object.children = children;
}

/** Draws the valley as well as the computer can without getting slow. */
export class Lens {
  readonly renderer: WebGLRenderer;
  readonly size = new Vector2(1, 1);
  /** Called with the share of the grass that can be drawn, and the pixels for each point. */
  onDetail: ((grass: number, density: number) => void) | undefined;
  private readonly composer: EffectComposer;
  private readonly view: RenderPass;
  private readonly bloom: UnrealBloomPass;
  private readonly eye: ShaderPass;
  private readonly detail: Detail;
  private drawn = 0;
  private readonly fences: WebGLSync[] = [];
  /** What has its programs, or soon will have them. */
  private readonly begun = new WeakSet<Drawn>();
  private readonly rehearsed = new WeakSet<object>();
  /** What the first picture shows. */
  private first = new Set<Drawn>();
  private readonly stamp = new WebGLRenderTarget(STAMP, STAMP, { type: HalfFloatType });
  /** A small screen is mostly a phone. */
  readonly handheld = Math.min(screen.width, screen.height) < 600;

  constructor(canvas: HTMLCanvasElement, scene: Scene, camera: PerspectiveCamera, gentle: boolean) {
    this.renderer = new WebGLRenderer({ canvas, powerPreference: "high-performance" });
    // Asking for mistakes makes the browser wait for each program, so only somebody who changes one asks.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.composer = new EffectComposer(this.renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new Vector2(1, 1), 0.34, 0.75, 0.7);
    this.eye = new ShaderPass(eye);
    this.view = new RenderPass(scene, camera);
    this.composer.addPass(this.view);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(this.eye);
    this.detail = new Detail(this.handheld, gentle);
  }

  /** At noon there is much more light, so less of it is let in, and only the sun itself shines. */
  set day(day: number) {
    this.renderer.toneMappingExposure = 1.15 - day * 0.36;
    this.bloom.strength = 0.34 - day * 0.24;
    this.bloom.threshold = 0.7 + day * 0.5;
  }

  resize(width: number, height: number) {
    this.size.set(width, height);
    const { smooth, grass, bloom } = this.detail.quality;
    const density = Math.min(this.detail.quality.density, window.devicePixelRatio || 1);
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
   * Lets the graphics card get ready for the first picture, and only for what is in it. It translates the programs in
   * the background, as long as nobody draws with one that isn't finished: then the whole page would have to wait.
   */
  async prepare(scene: Scene, camera: PerspectiveCamera, pace: Pace, report: (share: number) => void) {
    scene.updateMatrixWorld(true);
    // More than the window shows, because the first steps turn it.
    const wide = camera.clone();
    wide.fov = Math.min(120, camera.fov + 25);
    wide.updateProjectionMatrix();
    wide.updateMatrixWorld(true);
    const seen = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse),
    );
    const drawn = new Set<Drawn>();
    scene.traverseVisible((object) => {
      if (isDrawn(object) && (!object.frustumCulled || seen.intersectsObject(object))) drawn.add(object);
    });
    this.first = drawn;
    await this.warm(scene, drawn, camera, pace, report);
    const { composer } = this;
    composer.renderTarget1.samples = composer.renderTarget2.samples = this.detail.quality.smooth;
    composer.setPixelRatio(1);
    composer.setSize(STAMP, STAMP);
    // The scene itself is ready, so this is only about what happens to the picture afterwards.
    this.view.enabled = false;
    composer.render(0);
    this.view.enabled = true;
    await this.finished();
    await pace();
  }

  /** Starts to translate the programs of something new, which goes on in the background while the next thing is made. */
  async begin(scene: Scene, part: Object3D, camera: PerspectiveCamera, pace: Pace) {
    const drawn = new Set<Drawn>();
    part.traverseVisible((object) => {
      if (isDrawn(object)) drawn.add(object);
    });
    await this.translate(scene, drawn, camera, pace);
  }

  /** The rest of what is in the scene, after the first picture. */
  async complete(scene: Scene, camera: PerspectiveCamera, pace: Pace) {
    const rest = new Set<Drawn>();
    scene.traverse((object) => {
      if (isDrawn(object) && !this.first.has(object)) rest.add(object);
    });
    this.first.clear();
    await this.warm(scene, rest, camera, pace);
  }

  /** Something that isn't in the scene yet. Afterwards it can be added, and nobody has to wait for it. */
  async ready(scene: Scene, part: Object3D, camera: PerspectiveCamera, pace: Pace) {
    const drawn = new Set<Drawn>();
    part.updateMatrixWorld(true);
    part.traverse((object) => {
      if (isDrawn(object)) drawn.add(object);
    });
    await this.warm(scene, drawn, camera, pace, undefined, part);
  }

  private async translate(scene: Scene, drawn: ReadonlySet<Drawn>, camera: PerspectiveCamera, pace: Pace) {
    const { renderer, stamp } = this;
    const { smooth } = this.detail.quality;
    if (stamp.samples !== smooth) {
      stamp.dispose();
      stamp.samples = smooth;
    }
    for (const object of drawn) {
      if (this.begun.has(object)) continue;
      this.begun.add(object);
      // The programs depend on what is drawn into, so it has to be the same as later.
      renderer.setRenderTarget(stamp);
      compileOne(renderer, object, camera, scene);
      renderer.setRenderTarget(null);
      await pace();
    }
  }

  private async warm(
    scene: Scene,
    drawn: ReadonlySet<Drawn>,
    camera: PerspectiveCamera,
    pace: Pace,
    report?: (share: number) => void,
    part?: Object3D,
  ) {
    const { renderer } = this;
    await this.translate(scene, drawn, camera, pace);
    const textures = new Set<Texture>();
    for (const { material } of drawn) {
      const { map } = material as { map?: Texture | null };
      if (map?.image) textures.add(map);
    }
    let sent = 0;
    for (const texture of textures) {
      renderer.initTexture(texture);
      report?.((++sent / textures.size) * 0.3);
      await pace();
    }
    const programs = new Set<Program>();
    for (const { material } of drawn) {
      const { currentProgram } = renderer.properties.get(material) as { currentProgram?: Program };
      if (currentProgram) programs.add(currentProgram);
    }
    const began = performance.now();
    for (;;) {
      let done = 0;
      for (const program of programs) if (program.isReady()) done++;
      report?.(0.3 + (done / Math.max(1, programs.size)) * 0.3);
      // A browser that never says so shouldn't keep anybody waiting.
      if (done === programs.size || performance.now() - began > PATIENT) break;
      await new Promise((go) => setTimeout(go, 16));
      await pace();
    }
    await this.rehearse(scene, drawn, camera, pace, (share) => report?.(0.6 + share * 0.4), part);
  }

  /**
   * Draws everything once, on a picture as small as a stamp. The graphics card finishes its programs and fetches the
   * shapes only when they are used, and all of them in one frame would hold up the page.
   */
  private async rehearse(
    scene: Scene,
    drawn: ReadonlySet<Drawn>,
    camera: PerspectiveCamera,
    pace: Pace,
    report: (share: number) => void,
    part?: Object3D,
  ) {
    const { renderer, stamp } = this;
    const { shadowMap } = renderer;
    const groups = new Map<unknown, Drawn[]>();
    for (const object of drawn) {
      // Those with the same program can go together, and so can all whose program was used before.
      const { currentProgram } = renderer.properties.get(object.material) as { currentProgram?: Program };
      const known = currentProgram && this.rehearsed.has(currentProgram);
      const key = known ? "known" : (currentProgram ?? object.material);
      const group = groups.get(key);
      if (group) group.push(object);
      else groups.set(key, [object]);
    }
    for (const key of groups.keys()) if (typeof key === "object" && key) this.rehearsed.add(key);
    const lights: Object3D[] = [];
    scene.traverse((object) => {
      if ((object as Light).isLight) lights.push(object);
    });
    let done = 0;
    for (const group of groups.values()) {
      const usual = camera.layers.mask;
      for (const object of [...lights, ...group]) object.layers.enable(ALONE);
      if (part) scene.add(part);
      camera.layers.set(ALONE);
      shadowMap.autoUpdate = false;
      shadowMap.needsUpdate = group.some((object) => object.castShadow);
      renderer.setRenderTarget(stamp);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      // The next picture has its own shadows again.
      shadowMap.autoUpdate = shadowMap.needsUpdate = true;
      camera.layers.mask = usual;
      if (part) scene.remove(part);
      for (const object of [...lights, ...group]) object.layers.disable(ALONE);
      await this.finished(AHEAD);
      report(++done / groups.size);
      await pace();
    }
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
    return this.detail.settled;
  }

  draw(delta: number) {
    const { shadowMap } = this.renderer;
    shadowMap.autoUpdate = !this.detail.lazy;
    if (!shadowMap.autoUpdate && ++this.drawn % 3 === 0) shadowMap.needsUpdate = true;
    this.composer.render(delta);
  }

  /** Looks at how long the frames take. Gives up detail when they take too long, and adds some while there is time. */
  watch(passed: number) {
    if (this.detail.watch(passed)) this.resize(this.size.x, this.size.y);
  }

  dispose() {
    this.composer.dispose();
    this.stamp.dispose();
    this.bloom.dispose();
    this.eye.dispose();
    this.renderer.dispose();
  }
}
