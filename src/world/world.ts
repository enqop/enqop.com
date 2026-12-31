import {
  Color,
  HalfFloatType,
  Matrix3,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three";
import { type CardId, type CheckId, checks } from "@/content/checks";
import { type FindId, finds } from "@/content/finds";
import { gate, vesper } from "@/content/lines";
import { type Stand, stands } from "@/content/views";
import { type Palette, readPalette } from "@/scene/colors";
import { createAir, SUN } from "./air";
import { Controls, type Thumb } from "./controls";
import { Crew } from "./crew";
import { Falls } from "./falls";
import { Figure, type Gesture } from "./figure";
import { Follow } from "./follow";
import { type Change, Glitches } from "./glitches";
import { HALL } from "./hall";
import { Keepers } from "./keepers";
import { createMaterials } from "./kit";
import { Lamps } from "./lamps";
import { Land, SHAFT, smooth, spots, WATER } from "./land";
import { Lens } from "./lens";
import { createPace, createSparePace } from "./pace";
import { People } from "./people";
import { Antipode } from "./places/antipode";
import { Arcade } from "./places/arcade";
import { BENCH, Bench } from "./places/bench";
import { Cabin, type Coat } from "./places/cabin";
import { Dot } from "./places/dot";
import { Downside } from "./places/downside";
import { Factory, type Stage } from "./places/factory";
import { Feint } from "./places/feint";
import { GeoScan } from "./places/geoscan";
import { Lap } from "./places/lap";
import { Livery } from "./places/livery";
import { Meadow } from "./places/meadow";
import { Misbelief } from "./places/misbelief";
import { Room } from "./places/room";
import { Stones } from "./places/stones";
import { Vulnt } from "./places/vulnt";
import { Wakeful } from "./places/wakeful";
import { Yard } from "./places/yard";
import { Pier } from "./places/zooid";
import { type Season, seasonOf } from "./seasons";
import { type Mix, Sound, type Surface } from "./sound";
import { Story } from "./story";
import type { Host, Place, Thing } from "./thing";
import { Titles } from "./titles";
import { Valley } from "./valley";
import { Vesper } from "./vesper";
import { type Ground, type Solid, turnTo, Walker } from "./walker";

export { readCoats } from "./coats";

export interface Prompt {
  id: string;
  label: string;
  /** What it is about, word for word. */
  detail?: string | undefined;
  /** The other answer. */
  other?: string | undefined;
}

/** What lies over the world needs to know this much of it. */
export interface View {
  /** Whether somebody walks around in it, or only looks at it. */
  walking: boolean;
  prompt: Prompt | undefined;
  line: string | undefined;
  /** The place somebody is at. */
  place: CardId | undefined;
  passed: readonly CheckId[];
  found: readonly FindId[];
  /** What has just been found. */
  find: FindId | undefined;
  change: Change | undefined;
  stage: Stage;
  morning: boolean;
  moved: boolean;
}

export interface WorldSetup {
  canvas: HTMLCanvasElement;
  calm: boolean;
  /** One for each theme, with the element that wears it now. */
  coats: readonly Coat[];
  /** The graphics card gave up once. It gets the simplest picture now. */
  gentle?: boolean;
  /** Begins at noon, and not at night. */
  light?: boolean;
  /** What they wore the last time. */
  theme?: string;
}

/** Milliseconds between two pictures while nobody walks. A little less than two frames of a usual screen. */
const REST = 28;
/** Where a place is, and how wide. */
interface Spot {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
}
interface Coming extends Spot {
  make(): Place;
}

const CROWD = 380;
/** Pieces that the valley is built in, and how much of the waiting they are. */
const PIECES = 13;
const BUILT = 0.45;
/** Where the camera is before anybody has come in. */
const WATCH = { eye: new Vector3(1.5, 15.72, 136.9), look: new Vector3(3.4, 15.9, 120) };
/** The same for a tall window, which is narrow: farther away, with the face to the left of the lake. */
const WATCH_TALL = { eye: new Vector3(3.1, 15.9, 138.9), look: new Vector3(2.1, 16.4, 120) };
/** Where they wait until then, with their face to whoever looks. */
const WAIT = { x: 2.3, z: 133.6, heading: Math.PI + 0.12 };

const places: readonly { id: CardId; x: number; z: number; near: number }[] = [
  { id: "cabin", ...spots.cabin, near: 17 },
  { id: "zooid", x: 26, z: 50, near: 17 },
  { id: "misbelief", ...spots.misbelief, near: 22 },
  { id: "feint", ...spots.feint, near: 17 },
  { id: "vulnt", ...spots.vulnt, near: 27 },
  { id: "wakeful", ...spots.wakeful, near: 35 },
  { id: "antipode", ...spots.antipode, near: 15 },
  { id: "chain", x: -8, z: 85, near: 15 },
  { id: "meadow", ...spots.meadow, near: 25 },
  { id: "livery", ...spots.livery, near: 21 },
  { id: "arcade", ...spots.arcade, near: 20 },
  { id: "dot", ...spots.dot, near: 14 },
  { id: "yard", ...spots.yard, near: 19 },
  { id: "room", ...spots.room, near: 11 },
  { id: "geoscan", ...spots.geoscan, near: 14 },
  { id: "downside", ...spots.downside, near: 10 },
  { id: "factory", ...spots.island, near: 24 },
];

/** The valley, and everything that goes on in it. */
export class World {
  walker!: Walker;
  controls!: Controls;
  readonly story = new Story();
  onView: ((view: View) => void) | undefined;
  /** A page opens, or the one that is open is too far away now. */
  onCard: ((card: CardId | undefined) => void) | undefined;
  onWear: ((theme: string) => void) | undefined;
  /** Somebody turned the light on or off from inside of the valley. */
  onLight: ((light: boolean) => void) | undefined;
  /** The buttons for places and settings have a key, too. */
  onKey: ((code: string) => void) | undefined;
  factory!: Factory;
  wakeful: Wakeful | undefined;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(58, 1, 0.12, 1300);
  private readonly shared = createAir();
  private land!: Land;
  private readonly lens: Lens;
  private valley!: Valley;
  private lamps!: Lamps;
  private figure!: Figure;
  private follow!: Follow;
  private keepers!: Keepers;
  private crew!: Crew;
  private livery: Livery | undefined;
  private dot: Dot | undefined;
  private guide!: Vesper;
  private glitches!: Glitches;
  private pier!: Pier;
  private titles!: Titles;
  private readonly inView = new Matrix3();
  private crowd!: People;
  private antipode!: Antipode;
  private meadow: Meadow | undefined;
  private readonly places: { place: Place; x: number; z: number; radius: number }[] = [];
  /** What isn't seen from the start. It is made while somebody already looks around, the nearest first. */
  private readonly coming: Coming[] = [];
  private filling = false;
  private readonly things: Thing[] = [];
  private readonly solids: Solid[] = [];
  private readonly palette: Palette;
  private readonly coats: readonly Coat[];
  private readonly calm: boolean;
  private readonly canvas: HTMLCanvasElement;
  private readonly stop = new AbortController();
  private sound: Sound | undefined;
  private silent = false;
  walking = false;
  private flight: { eye: Vector3; look: Vector3; time: number; long: number; high: number } | undefined;
  private view!: View;
  private readonly theme: string | undefined;
  private readonly gentle: boolean;
  private frame = 0;
  private before = 0;
  private near: Thing | undefined;
  private place: CardId | undefined;
  private readonly met = new Set<CardId>();
  private moved = 0;
  private glided = false;
  private change: Change | undefined;
  private changed = 0;
  private found: { find: FindId; left: number } | undefined;
  private dawn = 0;
  /** The page is in its light mode, and how far the day has come. */
  private noon = false;
  private day = 0;
  /** After the end there are nights again: 1 while the morning lasts. */
  private morning = 1;
  private season: Season = seasonOf("onyx");
  private readonly warm = new Color();
  private falls!: Falls;
  private photo: WebGLRenderTarget | undefined;
  private rising = false;
  private quiet = 0;
  private plans: { left: number; act: () => void }[] = [];
  private readonly at = new Vector3();
  private readonly ahead = new Vector3();
  private readonly target = new Vector3();
  private opened: { x: number; z: number } | undefined;
  /** How far the middle of the picture is from the middle of the window, as shares of its size. */
  private readonly shift = { now: new Vector2(), goal: new Vector2() };
  private drawn = 0;
  private density = 1;
  /** The theme they wear now. */
  private worn: string | undefined;
  /** Seconds that are left of the first movement. */
  private turning = 0;
  /** Over zooid, for its name. */
  private readonly above = new Vector3();
  /** From 0 to 1: how much of the names can be seen. */
  private named = 0;
  /** Called once the valley can be seen. */
  onReady: (() => void) | undefined;

  /** Only what is quick. The rest is made in `build`, piece by piece. */
  constructor({ canvas, calm, coats, gentle = false, light = false, theme }: WorldSetup) {
    this.calm = calm;
    this.noon = light;
    this.day = light ? 1 : 0;
    this.coats = coats;
    this.theme = theme;
    this.gentle = gentle;
    this.canvas = canvas;
    this.lens = new Lens(canvas, this.scene, this.camera, gentle);
    Valley.prepare(this.lens.renderer);
    this.palette = readPalette(document.body);
  }

  /**
   * Makes the valley, and gets the graphics card ready for it. That is a lot of work, so the browser has a turn between
   * the pieces, and the page can be used all the time. `report` hears how much is done, from 0 to 1.
   */
  async build(report: (share: number) => void) {
    const { shared, scene, camera, story, calm, coats, canvas, gentle } = this;
    const pace = createPace(this.stop.signal);
    let made = 0;
    const next = async () => {
      made += 1;
      report(Math.min(1, made / PIECES) * BUILT);
      await pace();
    };
    this.land = new Land();
    const { land } = this;
    await next();
    this.valley = new Valley(shared, land);
    await next();
    this.lamps = new Lamps(shared, land);
    const materials = createMaterials(shared);
    // The programs depend on the lights, so they are there before anything else.
    const add = async (...parts: Object3D[]) => {
      scene.add(...parts);
      for (const part of parts) await this.lens.begin(scene, part, camera, pace);
      await next();
    };
    await add(this.valley.lights, this.lamps.group, this.valley.group);

    const ground: Ground = {
      height: (x, z) =>
        this.factory.below || this.walker.y < -12 || Math.hypot(x, z) < SHAFT ? -200 : land.height(x, z),
      normal: (x, z) => (this.walker.y < -12 || Math.hypot(x, z) < SHAFT ? [0, 1, 0] : land.normal(x, z)),
      solids: this.solids,
      water: (x, z) => (this.walker.y < -12 || Math.hypot(x, z) < 30 ? -999 : WATER),
    };
    this.walker = new Walker(ground);
    const world = this;
    const host: Host = {
      shared,
      land,
      palette: this.palette,
      walker: this.walker,
      calm,
      get sound() {
        return world.sound;
      },
      act: (gesture) => this.act(gesture),
      sit: () => this.figure.sit(),
      find: (find) => this.find(find),
      wear: (theme, at) => this.wearTheme(theme, at),
      get light() {
        return world.noon;
      },
      shine: (light) => this.onLight?.(light),
      say: (...lines) => story.say(...lines),
      open: (card) => this.open(card),
      pass: (check) => this.pass(check),
      passed: (check) => story.passed.has(check),
      turn: (yaw, pitch) => {
        this.controls.yaw = yaw;
        this.controls.pitch = pitch;
      },
      photograph: (eye, look) => this.photograph(eye, look),
      facing: (object, right, up, away) => {
        object.position.set(right, up, -away).applyQuaternion(camera.quaternion).add(camera.position);
        object.quaternion.copy(camera.quaternion);
      },
      note: (key, sentence) => story.note(key, sentence),
    };
    // Only what is seen from the start. Each of them is a small world, so the others come later.
    const put = async <Kind extends Place>(place: Kind, at: Spot) => {
      await add(this.settle(place, at).group);
      return place;
    };
    this.factory = await put(new Factory(host, story, materials), spots.island);
    this.factory.onStage = (stage) => this.follows(stage);
    this.antipode = await put(new Antipode(host, materials), spots.antipode);
    this.antipode.prepare(this.lens.renderer, gentle || this.lens.handheld ? 1024 : 2048);
    await next();
    this.pier = await put(new Pier(host, materials), { x: 26, z: 50, radius: 30 });
    await put(new Bench(host, story.found.has("bench"), materials), { ...BENCH, radius: 5 });
    const later = (at: Spot, make: () => Place) => this.coming.push({ ...at, make });
    later(spots.cabin, () => new Cabin(host, materials, coats, (coat) => this.wear(coat)));
    later(spots.wakeful, () => (this.wakeful = new Wakeful(host, materials, this.lamps)));
    later(spots.misbelief, () => new Misbelief(host, materials));
    later(spots.feint, () => new Feint(host, materials));
    later(spots.vulnt, () => new Vulnt(host, materials));
    later({ x: -8, z: 85, radius: 20 }, () => new Stones(host, materials));
    later(spots.meadow, () => (this.meadow = new Meadow(host, materials)));
    later(spots.livery, () => {
      this.livery = new Livery(host, materials);
      if (this.worn) this.livery.repaint(this.worn);
      return this.livery;
    });
    later(spots.dot, () => (this.dot = new Dot(host, story.found.has("dot"), materials)));
    later(spots.arcade, () => new Arcade(host, materials));
    later(spots.yard, () => new Yard(host, story.found.has("balloons"), materials));
    later(spots.geoscan, () => new GeoScan(host, materials));
    later(spots.downside, () => new Downside(host, materials));
    later(spots.room, () => new Room(host, story.found.has("room"), materials));
    later({ x: 0, z: 0, radius: 200 }, () => new Lap(host, materials));
    this.solids.push(...this.valley.solids, ...this.lamps.solids);
    this.lamps.finish();

    await next();

    this.keepers = new Keepers(shared, land);
    this.keepers.onSpeak = (line) => story.say(line);
    this.crew = new Crew(host, this.lamps);
    this.crew.onChange = (change) => this.tell(change);
    this.things.push(this.keepers.thing, this.crew.thing);
    this.guide = new Vesper(shared);
    this.glitches = new Glitches(this.valley.forest);
    this.glitches.onSlip = () => this.sound?.slip(0.7);
    this.glitches.onChange = (change) => {
      this.tell(change);
      if (!change.live && !this.met.has("factory") && story.quiet) story.say(vesper.morningTried);
    };
    this.falls = new Falls(shared);
    await add(this.falls.points);
    this.crowd = this.gather();
    await next();
    this.figure = new Figure(shared);
    this.follow = new Follow(camera);
    this.follow.calm = calm;
    scene.add(this.crowd.mesh);
    await add(this.figure.group, this.figure.cloth, this.keepers.people.mesh, this.crew.group);
    await add(this.guide.points, this.glitches.group);
    const over = (spot: keyof typeof spots, up: number) =>
      new Vector3(spots[spot].x, spots[spot].y + up, spots[spot].z);
    this.titles = new Titles({
      zooid: this.above,
      misbelief: over("misbelief", 14.5),
      feint: over("feint", 19.5),
      vulnt: over("vulnt", 27),
      factory: over("island", 50),
    });
    scene.add(this.titles.group);

    this.controls = new Controls(canvas, this.stop.signal);
    this.controls.onUse = () => this.use();
    this.controls.onKey = (code) => (code === "KeyQ" ? this.refuse() : this.onKey?.(code));
    this.walker.onHappen = (what, strength) => {
      if (what === "land") {
        this.figure.land(strength);
        this.follow.bump(strength);
      }
      if (what === "jump") this.figure.jump();
      if (what === "leap") this.figure.leap();
      if (what === "glide") this.glided = true;
      this.sound?.happen(what, strength, this.surface);
    };
    story.onLine = () => this.sound?.chirp();
    this.lens.onDetail = (grass, density) => {
      this.density = density;
      this.valley.grass.share = grass;
      this.factory.simple = grass < 0.7;
      for (const part of [this.valley, this.lamps, this.meadow, this.guide, this.dot, this.falls])
        if (part) part.density = density;
      this.pier.zooid.density = density;
      this.pier.zooid.resize(this.lens.size.x * density, this.lens.size.y * density);
    };

    this.walker.place(WAIT.x, WAIT.z, WAIT.heading);
    this.figure.arrive(this.walker);
    this.follow.arrive(this.walker);
    if (story.approved) this.dawn = 1;
    camera.position.copy(WATCH.eye);
    camera.lookAt(WATCH.look);
    this.dress(this.theme);
    this.view = this.see();
    await next();
    await this.lens.prepare(scene, camera, pace, (share) => report(BUILT + share * (1 - BUILT)));
  }

  /** From now on it is a part of the valley. It is seen as soon as it is in the scene. */
  private settle<Kind extends Place>(place: Kind, { x, z, radius }: Spot) {
    this.places.push({ place, x, z, radius });
    this.solids.push(...place.solids);
    this.things.push(...place.things);
    this.lamps.glows.push(...(place.glows ?? []));
    return place;
  }

  /** Makes the rest of the valley, a little in each frame. */
  private async fill() {
    const pace = createSparePace(this.stop.signal);
    this.filling = true;
    let complete = false;
    try {
      while (this.coming.length) {
        const { x, z } = this.walker;
        const far = (spot: Spot) => Math.hypot(spot.x - x, spot.z - z) - spot.radius;
        this.coming.sort((a, b) => far(b) - far(a));
        const next = this.coming.at(-1);
        // Where they stand comes first, then what is behind them, and then everything else.
        if (!complete && next && far(next) > 0) {
          complete = true;
          await this.lens.complete(this.scene, this.camera, pace);
          continue;
        }
        const spot = this.coming.pop();
        if (!spot) break;
        await pace();
        const place = spot.make();
        await pace();
        for (const part of [this.meadow, this.dot]) if (part) part.density = this.density;
        await this.lens.ready(this.scene, place.group, this.camera, pace);
        this.scene.add(this.settle(place, spot).group);
        this.lamps.finish();
      }
    } finally {
      this.filling = false;
    }
  }

  /** What they wore the last time is there from the first picture on. */
  private dress(theme: string | undefined) {
    const coat = this.coats.find((coat) => coat.theme === theme);
    if (!coat || !theme) return;
    const season = seasonOf(theme);
    const { was, will } = this.shared;
    for (const [index, part] of (["grass", "pine", "sky", "edge"] as const).entries()) {
      was.value[index]?.copy(season[part]);
      will.value[index]?.copy(season[part]);
    }
    this.season = season;
    this.lamps.warm.copy(season.lamp);
    this.falls.turn(this.calm ? "nothing" : season.falls);
    this.figure.wear(season.outfit);
    this.figure.coatColor.copy(coat.coat);
    this.figure.liningColor.copy(coat.lining);
    this.worn = theme;
    this.livery?.repaint(theme);
  }

  /** Everybody who comes up to see the morning. */
  private gather() {
    const crowd = new People(this.shared, CROWD, false);
    crowd.mesh.visible = false;
    const yaw = Math.atan2(-SUN.x, -SUN.z);
    for (let i = 0; i < CROWD; i++) {
      const share = i / CROWD;
      const turn = share * Math.PI * 2 * 5.03;
      const out = 65 + ((i * 7.7) % 9);
      let [x, z] = [Math.sin(turn) * out, Math.cos(turn) * out];
      // Some of them went to the hill, for the view.
      if (i % 6 === 0) [x, z] = [-24 + ((i * 3.1) % 46), 104 + ((i * 1.7) % 14)];
      if (Math.abs(x) < 3.4 && z > 0 && z < 72) x += 7;
      crowd.set(i, {
        x,
        y: this.land.height(x, z),
        z,
        yaw: yaw + Math.sin(i * 9.1) * 0.12,
        awake: 1,
        here: 1,
        carries: false,
      });
    }
    return crowd;
  }

  /** Shows the page of a place, for as long as they stay there. */
  private open(card: CardId) {
    this.controls.free();
    this.opened = { x: this.walker.x, z: this.walker.z };
    this.onCard?.(card);
  }

  /** Somebody comes in. The browser lets the page make sounds from now on. Whoever came for one page is told less. */
  enter(hurry = false, at?: { x: number; z: number }) {
    if (this.walking) return;
    if (at) {
      this.walker.place(at.x, at.z);
      this.figure.arrive(this.walker);
      this.follow.arrive(this.walker);
    }
    this.walking = this.controls.enabled = true;
    this.controls.yaw = 0;
    this.controls.pitch = -0.1;
    this.turning = at ? 0 : 2;
    if (!at) this.figure.act("wave");
    this.fly(2.4, 0.5);
    this.unmute();
    const { story } = this;
    if (story.approved) story.say(...vesper.morning(story.approved));
    else if (story.again) story.say(...vesper.again);
    else story.say(...(hurry ? vesper.hurry : vesper.hello));
    this.met.add("cabin");
  }

  /** A browser only lets a page make sounds once somebody has touched it. A link can lead in here without that. */
  private unmute() {
    if (navigator.userActivation?.hasBeenActive === false) {
      const { signal } = this.stop;
      const once = { once: true, signal };
      window.addEventListener("pointerup", () => this.unmute(), once);
      window.addEventListener("keyup", () => this.unmute(), once);
      return;
    }
    if (!this.sound && "AudioContext" in window) {
      this.sound = new Sound(new AudioContext());
      this.sound.muted = this.silent;
      this.sound.mood = this.season.falls;
      this.sound.place("shop", { ...spots.wakeful, y: 6 });
      this.sound.place("planet", { ...spots.antipode, y: 38 });
      this.sound.place("gate", { ...spots.feint, y: 9 });
      this.sound.place("meadow", { ...spots.meadow, y: 8 });
    }
    if (!document.hidden) this.sound?.resume();
  }

  /** Brings somebody to a place through the air, without leaving the world. */
  visit(card: CardId) {
    // From down there it can only be read.
    if (this.factory.below) return this.open(card);
    const stand: Stand = stands[card];
    this.pier.cancel();
    this.turning = 0;
    const far = Math.hypot(stand.x - this.walker.x, stand.z - this.walker.z);
    this.walker.place(stand.x, stand.z);
    const [x, y, z] = stand.look;
    const [dx, dy, dz] = [x - stand.x, y - this.walker.y - 2.2, z - stand.z];
    this.walker.heading = Math.atan2(-dx, -dz);
    // A little past it, so they don't stand in front of what they came for.
    this.controls.yaw = this.walker.heading + 0.17;
    this.controls.pitch = Math.max(-0.4, Math.min(0.55, Math.atan2(dy, Math.hypot(dx, dz))));
    this.controls.idle = -4;
    this.keepers.clear(stand.x, stand.z);
    this.controls.stop();
    this.figure.arrive(this.walker);
    this.follow.arrive(this.walker);
    this.fly(Math.min(3, 1.1 + far * 0.011), Math.min(46, far * 0.2));
    this.open(card);
    if (far > 20) this.sound?.fly();
  }

  private fly(long: number, high: number) {
    const look = new Vector3(0, 0, -12).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    this.flight = { eye: this.camera.position.clone(), look, time: 0, long: this.calm ? 0.01 : long, high };
  }

  /** Puts on the coat of a theme. */
  wearTheme(theme: string, at?: { x: number; z: number }) {
    const coat = this.coats.find((coat) => coat.theme === theme);
    if (coat) this.wear(coat, at);
  }

  /** The new season starts where somebody asked for it, and rolls over the whole valley. */
  private turn(season: Season, color: Color, { x, z }: { x: number; z: number }) {
    if (season === this.season) return;
    const { shared } = this;
    const before = this.season;
    this.season = season;
    this.warm.copy(this.lamps.warm);
    for (const [index, part] of (["grass", "pine", "sky", "edge"] as const).entries()) {
      shared.was.value[index]?.copy(before[part]);
      shared.will.value[index]?.copy(season[part]);
    }
    shared.waveColor.value.copy(color);
    shared.wave.value.set(x, z, this.calm ? 9999 : 0, this.calm ? 0 : 1);
    this.falls.turn(this.calm ? "nothing" : season.falls);
    this.figure.wear(season.outfit);
    if (this.sound) this.sound.mood = season.falls;
    this.sound?.bloom();
  }

  private roll(delta: number) {
    const { wave } = this.shared;
    const { z: out, w: burns } = wave.value;
    this.lamps.warm.lerpColors(this.warm, this.season.lamp, Math.min(1, out / 200));
    if (out > 9000) return;
    wave.value.z = out + delta * (16 + out * 0.62);
    wave.value.w = burns * (out > 150 ? Math.exp(-delta * 1.6) : 1);
    if (out > 700) wave.value.set(0, 0, 9999, 0);
  }

  /** The light mode of the page is the day, and the dark one is the night. */
  set light(light: boolean) {
    if (light === this.noon) return;
    this.noon = light;
    // Whoever asks for the dark after the end gets a night again.
    if (!light && this.dawn >= 1) this.morning = 0;
    if (!this.walking) return;
    this.sound?.sun(light);
  }

  wear({ theme, coat, lining }: Coat, at: { x: number; z: number } = this.walker) {
    this.turn(seasonOf(theme), lining, at);
    this.figure.coatColor.copy(coat);
    this.figure.liningColor.copy(lining);
    this.figure.act("cheer");
    this.sound?.tick(true);
    this.worn = theme;
    this.livery?.repaint(theme);
    this.onWear?.(theme);
  }

  /** Something went live, or didn’t. It is told for a moment. */
  private tell(change: Change) {
    this.change = change;
    this.changed = 7;
  }

  /** A second camera, for the pictures that somebody takes. */
  private photograph(eye: Vector3, look: Vector3) {
    const { renderer } = this.lens;
    const camera = new PerspectiveCamera(52, 16 / 9, 0.1, 900);
    camera.position.copy(eye);
    camera.lookAt(look);
    this.photo ??= new WebGLRenderTarget(960, 540, { type: HalfFloatType, samples: 4 });
    const { group } = this.titles;
    const { visible } = group;
    group.visible = false;
    renderer.setRenderTarget(this.photo);
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);
    group.visible = visible;
    return this.photo.texture;
  }

  private find(find: FindId) {
    const { story } = this;
    if (!story.find(find)) return;
    this.found = { find, left: 7 };
    if (story.found.size === finds.length) this.later(8, () => story.say(...vesper.everything));
  }

  private pass(check: CheckId) {
    const { story } = this;
    if (!story.pass(check)) return;
    this.sound?.pass();
    const left = checks.length - story.passed.size;
    const said = story.line;
    // What the place had to say comes first.
    this.later(said ? 7.2 : 5.2, () => story.say(left ? vesper.left(left) : vesper.ready));
  }

  private later(seconds: number, act: () => void) {
    this.plans.push({ left: seconds, act });
  }

  /** Something covers a part of the window. The picture moves over, to stay in the middle of the rest. */
  lean(across: number, down = 0) {
    this.shift.goal.set(across, down);
    if (!this.drawn) this.shift.now.copy(this.shift.goal);
  }

  /** A page lies over the valley, so nothing in it can be used. */
  busy = false;

  /** The page of a place was closed. */
  close() {
    this.opened = undefined;
  }

  use() {
    if (!this.busy) this.near?.use();
  }

  /** The other answer, where there are two. */
  refuse() {
    if (!this.busy) this.near?.other?.use();
  }

  private act(gesture: Gesture) {
    this.figure.act(gesture);
  }

  private follows(stage: Stage) {
    const { renderer } = this.lens;
    if (stage === "down") {
      // The end is about a morning, so it begins in the dark.
      this.onLight?.(false);
      this.valley.group.visible = true;
      this.factory.look(renderer, this.scene);
    }
    if (stage === "turned" || stage === "asking") return;
    if (stage === "up") {
      this.act("wave");
      this.controls.yaw = Math.atan2(-SUN.x, -SUN.z);
      this.controls.idle = -9;
      this.story.approve(new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date()));
    }
    if (stage === "risen") {
      this.act("cheer");
      this.story.say(...gate.risen, gate.end);
      this.crowd.mesh.visible = true;
      this.later(19, () => {
        this.open("factory");
      });
    }
  }

  private get surface(): Surface {
    const { walker, land } = this;
    if (walker.swimming) return "water";
    const built = walker.y > land.height(walker.x, walker.z) + 0.06 || walker.y < -10;
    // The house on the hill and the pier are made of wood.
    const wood =
      Math.hypot(walker.x - spots.cabin.x, walker.z - spots.cabin.z) < 8 ||
      Math.hypot(walker.x - 26, walker.z - 50) < 16;
    if (built) return wood ? "plank" : "stone";
    if (this.season.falls === "snow") return "snow";
    return land.read(walker.x, walker.z, "path") > 0.6 ? "stone" : "grass";
  }

  resize(width: number, height: number) {
    // A hidden page has no size, and nothing can be drawn into that.
    if (width < 1 || height < 1) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.lens.resize(width, height);
  }

  /** The colours of the page have changed. */
  repaint() {
    Object.entries(readPalette(document.body)).forEach(([name, color]) => {
      this.palette[name as keyof Palette].copy(color);
    });
  }

  set muted(muted: boolean) {
    this.silent = muted;
    if (this.sound) this.sound.muted = muted;
  }

  onThumb(follow: ((thumb: Thumb | undefined) => void) | undefined) {
    this.controls.onThumb = follow;
  }

  /** Moves while somebody can see it. */
  run(on: boolean) {
    cancelAnimationFrame(this.frame);
    if (!on) {
      this.sound?.pause();
      this.controls?.stop();
      return;
    }
    if (this.walking) this.sound?.resume();
    this.before = performance.now();
    const tick = (now: number) => {
      this.frame = requestAnimationFrame(tick);
      // Nobody walks, so half of the pictures are enough. The other half is a cooler computer.
      const resting = this.resting;
      if (resting && now - this.before < REST) return;
      // The first frame can carry a time from before this began.
      const passed = Math.max(0, now - this.before) / 1000;
      this.before = now;
      // While the rest is made, slow frames say nothing about the picture.
      if (!this.filling && (!resting || passed > 0.05)) this.lens.watch(passed);
      this.step(Math.min(passed, 0.1));
      this.draw(passed);
    };
    this.frame = requestAnimationFrame(tick);
  }

  /** Before somebody walks, and while they read, as soon as the picture is as good as it gets. */
  private get resting() {
    return this.lens.settled && !this.flight && (!this.walking || (this.busy && this.walker.speed < 0.1));
  }

  /** One moment of the valley. */
  step(delta: number) {
    const { shared, walker, controls, story, factory } = this;
    shared.time.value += delta;
    const intent = controls.read(delta);
    const still = !this.walking || (this.flight && this.flight.time < this.flight.long * 0.7);
    walker.update(delta, still ? { x: 0, z: 0, jump: false, sprint: false } : intent);
    // Behind the ridge there is nothing.
    const out = Math.hypot(walker.x, walker.z);
    if (out > 226) {
      walker.x *= 226 / out;
      walker.z *= 226 / out;
      if (story.quiet) story.say(vesper.far);
    }
    if (factory.below && walker.y > HALL.floor + 1) {
      const shaft = Math.hypot(walker.x, walker.z);
      if (shaft > 2.1) {
        walker.x *= 2.1 / shaft;
        walker.z *= 2.1 / shaft;
      }
    }
    if (walker.speed > 3) this.moved += delta;
    if (this.opened && Math.hypot(walker.x - this.opened.x, walker.z - this.opened.z) > 9) {
      this.opened = undefined;
      this.onCard?.(undefined);
    }
    if (this.pier.rides && intent.jump) this.pier.leave();
    // They were looking at whoever came, and turn around to the valley.
    if (this.turning > 0) {
      this.turning -= delta;
      if (this.turning < 1.3) walker.heading += turnTo(walker.heading, 0) * Math.min(1, delta * 5);
    }
    this.regard();
    this.figure.update(walker, delta);
    shared.feet.value.set(walker.x, walker.y, walker.z);

    this.at.set(walker.x, walker.y, walker.z);
    const below = walker.y < -12;
    this.glitches.update(
      delta,
      walker,
      controls.yaw,
      this.walking && !factory.below && !this.dawn && !this.calm && !this.flight,
    );
    for (const { place, x, z, radius } of this.places)
      place.update(delta, !below && Math.hypot(this.camera.position.x - x, this.camera.position.z - z) < radius + 85);
    if (!below) {
      this.keepers.update(delta, walker);
      this.crew.update(delta, controls.yaw, this.walking && !this.dawn && !this.flight && !this.pier.rides);
    }
    const due = this.plans.filter((plan) => {
      plan.left -= delta;
      return plan.left <= 0;
    });
    this.plans = this.plans.filter(({ left }) => left > 0);
    for (const { act } of due) act();
    story.update(delta);
    this.explore(delta);
    this.shine(delta);
    this.aim(delta);
    this.hear(delta, below);
    this.emit();
  }

  /** What is worth a look: something that can be used, a creature in the sky, or whoever is looking. */
  private regard() {
    const { figure, near, pier, camera, walking, walker, story } = this;
    const { position } = pier.zooid.group;
    this.above.copy(position).setY(position.y + 12);
    pier.view = this.inView.setFromMatrix4(camera.matrixWorldInverse);
    figure.carried = walker.carried;
    figure.awake = this.factory.below || this.dawn > 0;
    figure.monitor.talking = story.line === undefined ? 0 : 0.55 + 0.45 * Math.sin(this.shared.time.value * 5);
    figure.gaze = walking
      ? (near?.at ?? (Math.hypot(position.x - walker.x, position.z - walker.z) < 40 ? position : undefined))
      : camera.position;
    // In a place, the names of the others stand back.
    const there = this.place && this.place !== "cabin" && !pier.rides;
    const named = !walking || this.flight ? 0 : there ? 0.3 : 1;
    this.named += (named - this.named) * 0.05;
  }

  /** The hour, and what comes with it. */
  private shine(delta: number) {
    const { factory, shared } = this;
    if (factory.stage === "up" && factory.depth > -16) this.rising = true;
    if (factory.stage === "risen") this.rising = true;
    if (this.rising) this.dawn = Math.min(1, this.dawn + delta / 15);
    const step = this.calm ? 1 : delta / 2.6;
    this.day = Math.max(0, Math.min(1, this.day + (this.noon ? step : -step)));
    shared.day.value = smooth(0, 1, this.day);
    shared.dawn.value = (this.dawn ? smooth(0, 1, this.dawn) : this.glitches.morning) * this.morning;
    shared.bright.value = Math.max(shared.dawn.value, shared.day.value);
    this.lens.day = shared.day.value;
    this.roll(delta);
    this.falls.update(delta, this.camera.position.y < -4);
  }

  /** What is near, and what there is to say about it. */
  private explore(delta: number) {
    const { walker, story, at, factory } = this;
    this.changed -= delta;
    if (this.changed <= 0) this.change = undefined;
    if (this.found) {
      this.found.left -= delta;
      if (this.found.left <= 0) this.found = undefined;
    }
    let best = Number.POSITIVE_INFINITY;
    this.near = undefined;
    const flying = this.flight && this.flight.time < this.flight.long;
    if (this.walking && !flying)
      for (const thing of this.things) {
        const far = Math.hypot(thing.at.x - at.x, thing.at.z - at.z);
        if (far > thing.reach || far > best || Math.abs(thing.at.y - at.y - 1) > 3 || !thing.label()) continue;
        best = far;
        this.near = thing;
      }
    const found = places.find(({ x, z, near }) => Math.hypot(x - at.x, z - at.z) < near);
    this.place = factory.below ? undefined : found?.id;
    const { place } = this;
    // On the way through the air there is somebody who tells them.
    const free = this.walking && !flying && !this.pier.rides;
    if (place && free && !this.met.has(place) && (story.quiet || this.moved > 6)) {
      this.met.add(place);
      if (!this.dawn && !story.passed.has(place as CheckId))
        story.say(vesper.place[place as keyof typeof vesper.place]);
    }
    this.quiet = story.quiet ? this.quiet + delta : 0;
    if (this.quiet > 9 && !this.glided && this.moved > 14 && !this.dawn) {
      this.glided = true;
      story.say(vesper.glide);
    }
    const goal = this.goal();
    const floor = walker.y < -12 ? HALL.floor : Math.max(WATER, this.land.height(this.guide.at.x, this.guide.at.z));
    this.figure.way = goal;
    const over = this.near && this.near.id !== "approve" && this.near.id !== "let-go" ? this.near.at : undefined;
    this.guide.update(delta, walker, floor, goal, over, story.line !== undefined);
  }

  /** Where Vesper wants to go next. */
  private goal() {
    const { story, walker, factory } = this;
    if (this.dawn || factory.below) return;
    if (story.ready) return this.target.set(0, 4, 0);
    const open = places.filter(({ id }) => checks.some((check) => check.id === id) && !story.passed.has(id as CheckId));
    // The first one shows them where the others are.
    const [first] = open;
    if (first?.id === "zooid" && !story.passed.size) return this.target.set(22, 5, 42);
    const next = open.reduce<(typeof places)[number] | undefined>((best, place) => {
      const far = (at: typeof place) => Math.hypot(at.x - walker.x, at.z - walker.z);
      return !best || far(place) < far(best) ? place : best;
    }, undefined);
    return next && this.target.set(next.x, 5, next.z);
  }

  private aim(delta: number) {
    const { camera, follow, walker, controls } = this;
    if (!this.walking) {
      // Somebody only looks, and the camera drifts.
      const t = this.calm ? 0 : this.shared.time.value;
      const tall = camera.aspect < 1;
      const { eye, look } = tall ? WATCH_TALL : WATCH;
      const drift = tall ? 0.12 : 1;
      camera.position.copy(eye);
      camera.position.x += Math.sin(t * 0.11) * 1.7 * drift;
      camera.position.y += Math.sin(t * 0.17) * 0.35 * drift;
      camera.lookAt(this.ahead.copy(look).setX(look.x + Math.sin(t * 0.07) * 3 * drift));
      return;
    }
    follow.update(walker, controls, delta, (from, to) => this.free(from, to));
    const { flight } = this;
    if (!flight) return;
    flight.time += delta;
    const share = smooth(0, 1, flight.time / flight.long);
    if (flight.time >= flight.long) {
      this.flight = undefined;
      return;
    }
    this.ahead.set(0, 0, -12).applyQuaternion(camera.quaternion).add(camera.position);
    camera.position.lerpVectors(flight.eye, camera.position, share);
    camera.position.y += Math.sin(share * Math.PI) * flight.high;
    const floor = this.land.height(camera.position.x, camera.position.z) + 2;
    camera.position.y = Math.max(camera.position.y, floor * Math.sin(share * Math.PI));
    camera.lookAt(this.target.lerpVectors(flight.look, this.ahead, smooth(0, 1, Math.min(1, share * 1.25))));
  }

  /** How far one can see from here to there, from 0 to 1. */
  private free(from: Vector3, to: Vector3) {
    const { land, solids } = this;
    const below = from.y < -12;
    const inShaft = this.factory.below && from.y > HALL.ceiling;
    const reach = from.distanceTo(to) + 3;
    const close = solids.filter(
      ({ x, z, wide, deep, round, top }) =>
        // Also what they stand on, so that nobody looks at it from below.
        top > Math.min(from.y, to.y) - 1 &&
        Math.hypot(x - from.x, z - from.z) < reach + (round ? wide : Math.max(wide, deep)) &&
        (round ? wide > 0.5 : true),
    );
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      const [x, y, z] = [from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t];
      if (inShaft && Math.hypot(x, z) > SHAFT - 0.25 && y > HALL.ceiling - 0.4) return (i - 1) / 14;
      if (!below && !inShaft && y < Math.max(land.height(x, z), WATER) + 0.32) return (i - 1) / 14;
      for (const solid of close) {
        if (solid.gone || y > solid.top + 0.15 || y < solid.bottom - 0.15) continue;
        const [dx, dz] = [x - solid.x, z - solid.z];
        const [c, s] = [Math.cos(solid.yaw ?? 0), Math.sin(solid.yaw ?? 0)];
        const inside = solid.round
          ? Math.hypot(dx, dz) < solid.wide + 0.2
          : Math.abs(dx * c - dz * s) < solid.wide + 0.2 && Math.abs(dx * s + dz * c) < solid.deep + 0.2;
        if (inside) return (i - 1) / 14;
      }
    }
    return 1;
  }

  private hear(delta: number, below: boolean) {
    const { sound, walker, camera, wakeful } = this;
    if (!sound) return;
    camera.getWorldDirection(this.ahead);
    sound.listen(camera.position, this.ahead);
    const lake = Math.hypot(walker.x, walker.z);
    const shore = 1 - Math.min(1, Math.max(0, Math.abs(lake - 60) - 8) / 34);
    const up = Math.min(1, Math.max(0, walker.y) / 40);
    const mix: Mix = {
      wind: below ? 0 : 0.34 + up * 0.6,
      crickets: below ? 0 : 0.7 * (1 - up),
      chords: below ? 0 : 0.8,
      water: below ? 0 : shore,
      hall: below ? (this.factory.stage === "work" || this.factory.stage === "down" ? 1 : 0.25) : 0,
      rush: Math.max(0, walker.speed - 8) / 7 + (walker.gliding ? 0.5 : 0),
      dawn: this.shared.bright.value,
    };
    sound.update(delta, mix);
    const { alarm } = this.lamps;
    sound.adjust("shop", below ? 0 : 0.5, wakeful?.system.slow ? -260 * alarm : 0);
    for (const source of ["planet", "gate", "meadow"] as const) sound.adjust(source, below ? 0 : 0.5);
  }

  private see(): View {
    const { near } = this;
    const label = near?.label();
    return {
      walking: this.walking,
      prompt:
        near && label
          ? { id: near.id, label, detail: near.detail?.(), other: near.other?.label() || undefined }
          : undefined,
      line: this.story.line,
      place: this.place,
      passed: [...this.story.passed],
      found: [...this.story.found],
      find: this.found?.find,
      change: this.change,
      stage: this.factory.stage,
      morning: this.dawn > 0.25,
      moved: this.moved > 1.2,
    };
  }

  /** Tells the page, but only when something is different. */
  private emit() {
    const [next, last] = [this.see(), this.view];
    const same = (Object.keys(next) as (keyof View)[]).every((key) =>
      key === "prompt"
        ? (["id", "label", "detail", "other"] as const).every((part) => next.prompt?.[part] === last.prompt?.[part])
        : key === "passed" || key === "found"
          ? next[key].length === last[key].length
          : next[key] === last[key],
    );
    if (same) return;
    this.view = next;
    this.onView?.(next);
  }

  draw(passed: number) {
    const { walker, camera, lamps, valley, antipode, wakeful } = this;
    const below = camera.position.y < HALL.ceiling + 6;
    valley.group.visible = !below;
    valley.update(this.at, lamps.bright, walker.swimming ? 1 : 0, camera.position.y < -4);
    valley.glint(0, this.ahead.copy(antipode.planet.group.position), this.palette.ink, 0.5);
    valley.glint(
      1,
      this.ahead.set(spots.wakeful.x, 9, spots.wakeful.z),
      wakeful?.system.slow ? this.palette.failing : this.palette.well,
      0.7,
    );
    valley.glint(2, this.guide.at, this.palette.ink, 0.9);
    lamps.update(camera.position);
    this.titles.light = this.shared.day.value > 0.5;
    this.titles.update(camera, this.story.passed, below || this.dawn > 0.5 ? 0 : this.named);
    this.lens.show("time", this.shared.time.value % 60);
    this.lens.show("broken", this.glitches.torn && !this.calm ? 0.35 : 0);
    const { now, goal } = this.shift;
    now.lerp(goal, this.calm ? 1 : 1 - Math.exp(-passed * 5));
    const { x: width, y: height } = this.lens.size;
    camera.setViewOffset(width, height, -now.x * width, -now.y * height, width, height);
    this.lens.draw(passed);
    if (++this.drawn !== 2) return;
    this.onReady?.();
    this.fill().catch((error: unknown) => {
      if (!this.stop.signal.aborted) console.warn("A part of the valley is missing.", error);
    });
  }

  /** Everything as on the first night. */
  restart() {
    this.story.forget();
    location.reload();
  }

  dispose() {
    this.run(false);
    this.stop.abort();
    this.sound?.dispose();
    this.scene.traverse((object) => {
      const { geometry, material } = object as {
        geometry?: { dispose(): void };
        material?: { dispose(): void; map?: Texture };
      };
      geometry?.dispose();
      material?.map?.dispose();
      material?.dispose();
    });
    // It may be gone before it was finished.
    this.titles?.dispose();
    this.antipode?.planet.dispose();
    this.photo?.dispose();
    this.lens.dispose();
  }
}
