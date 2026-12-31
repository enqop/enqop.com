/** How somebody moves. Nothing in here knows about drawing, so it can be tested. */

export interface Intent {
  /** Where they want to go, seen from above. Not longer than 1. */
  x: number;
  z: number;
  jump: boolean;
  sprint: boolean;
}

/** Something that stands in the way, and can be stood on. */
export interface Solid {
  x: number;
  z: number;
  /** Half of its width and of its depth. With `round` the width is the radius. */
  wide: number;
  deep: number;
  round?: boolean;
  yaw?: number;
  bottom: number;
  top: number;
  /** Not there at the moment. */
  gone?: boolean;
}

export interface Ground {
  height(x: number, z: number): number;
  normal(x: number, z: number): readonly [x: number, y: number, z: number];
  readonly solids: readonly Solid[];
  /** Height of the surface, where there is water. */
  water(x: number, z: number): number;
}

export type Happening = "step" | "jump" | "leap" | "land" | "glide" | "splash" | "stroke";

export const RUN = 7;
export const SPRINT = 12.5;
const SWIM = 4.6;
const RADIUS = 0.34;
const TALL = 1.4;
/** As high as a foot gets without a jump. */
const STEP = 0.5;
const JUMP = 8.8;
/** Seconds in which a jump still counts, after the edge and before the ground. */
const LATE = 0.12;
const EARLY = 0.14;
/** Where the body floats, below the surface. */
const FLOAT = 1.05;
const STEEP = 0.66;
const TICK = 1 / 120;

const approach = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class Walker {
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** Which way the body looks. 0 is north. */
  heading = 0;
  grounded = true;
  gliding = false;
  sliding = false;
  swimming = false;
  /** Something else carries them, and decides where they are. */
  carried = false;
  /** Meters on foot, for the feet. */
  walked = 0;
  /** How hard the last landing was, in meters a second. */
  impact = 0;
  /** Seconds since the ground. */
  air = 0;
  onHappen: ((what: Happening, strength: number) => void) | undefined;
  private readonly ground: Ground;
  private late = 0;
  private early = 0;
  private held = false;
  private left = 0;
  private foot = 0;
  private leapt = false;

  constructor(ground: Ground) {
    this.ground = ground;
  }

  place(x: number, z: number, heading = this.heading) {
    this.x = x;
    this.z = z;
    this.y = this.floorAt(x, z, 1e4);
    this.vx = this.vy = this.vz = 0;
    this.heading = heading;
    this.grounded = true;
    this.gliding = this.sliding = this.carried = this.leapt = false;
  }

  get speed() {
    return Math.hypot(this.vx, this.vz);
  }

  private above() {
    return this.y - Math.max(this.floorAt(this.x, this.z, this.y), this.ground.water(this.x, this.z));
  }

  /** Moves with whatever carries them. */
  carry(x: number, y: number, z: number, delta: number) {
    if (delta > 0) [this.vx, this.vy, this.vz] = [(x - this.x) / delta, (y - this.y) / delta, (z - this.z) / delta];
    [this.x, this.y, this.z] = [x, y, z];
    this.carried = true;
    this.grounded = this.gliding = this.sliding = this.swimming = false;
  }

  /** From here on they fall, or fly. */
  drop() {
    this.carried = false;
    this.leapt = false;
    this.air = 0.2;
    this.vy = Math.min(this.vy, 2);
  }

  /** The highest thing under somebody whose feet are at `y`. */
  floorAt(x: number, z: number, y: number) {
    let floor = this.ground.height(x, z);
    for (const solid of this.ground.solids) {
      if (solid.gone || solid.top > y + STEP || solid.top <= floor) continue;
      if (this.out(solid, x, z) < RADIUS * 0.6) floor = solid.top;
    }
    return floor;
  }

  /** Meters from the side of something. Less than 0 is inside. */
  private out(solid: Solid, x: number, z: number) {
    const [dx, dz] = [x - solid.x, z - solid.z];
    if (solid.round) return Math.hypot(dx, dz) - solid.wide;
    const [c, s] = [Math.cos(solid.yaw ?? 0), Math.sin(solid.yaw ?? 0)];
    const [u, v] = [Math.abs(dx * c - dz * s) - solid.wide, Math.abs(dx * s + dz * c) - solid.deep];
    return Math.max(u, v) < 0 ? Math.max(u, v) : Math.hypot(Math.max(u, 0), Math.max(v, 0));
  }

  update(delta: number, intent: Intent) {
    if (this.carried) return;
    if (intent.jump && !this.held) this.early = EARLY;
    this.held = intent.jump;
    this.left += Math.min(delta, 0.1);
    while (this.left >= TICK) {
      this.left -= TICK;
      this.tick(TICK, intent);
    }
  }

  private tick(delta: number, intent: Intent) {
    const wish = Math.min(1, Math.hypot(intent.x, intent.z));
    this.early -= delta;
    this.late = this.grounded || this.swimming ? LATE : this.late - delta;

    if (this.grounded || this.swimming) this.walk(delta, intent, wish);
    else this.fly(delta, intent, wish);

    if (this.early > 0 && this.late > 0) {
      this.vy = this.swimming ? JUMP * 0.86 : JUMP;
      this.grounded = this.sliding = this.swimming = false;
      this.early = this.late = 0;
      this.onHappen?.("jump", 1);
    } else if (this.early > 0 && !this.leapt && !this.gliding && this.air > 0.1 && this.above() > 1) {
      // Once more, from nothing.
      this.vy = JUMP * 0.94;
      this.leapt = true;
      this.early = this.air = 0;
      this.onHappen?.("leap", 1);
    }

    this.x += this.vx * delta;
    this.z += this.vz * delta;
    this.y += this.vy * delta;
    this.push();
    this.land(delta);
  }

  /** Something below throws them up. */
  launch(speed: number) {
    this.vy = speed;
    this.grounded = this.sliding = this.gliding = this.leapt = false;
    this.air = this.late = 0;
    this.onHappen?.("jump", 1);
  }

  private walk(delta: number, intent: Intent, wish: number) {
    const [nx, ny, nz] = this.ground.normal(this.x, this.z);
    const onLand = this.y < this.ground.height(this.x, this.z) + 0.1;
    this.sliding = !this.swimming && onLand && ny < STEEP;
    if (this.sliding) {
      this.vx += (nx * 26 + intent.x * 7) * delta;
      this.vz += (nz * 26 + intent.z * 7) * delta;
      const share = Math.min(1, 19 / Math.max(1, this.speed));
      this.vx *= share;
      this.vz *= share;
      this.heading += turnTo(this.heading, Math.atan2(-this.vx, -this.vz)) * Math.min(1, delta * 7);
      return;
    }
    const top = this.swimming ? (intent.sprint ? SWIM * 1.5 : SWIM) : intent.sprint ? SPRINT : RUN;
    let speed = this.speed;
    if (wish < 0.05) {
      speed = approach(speed, 0, (this.swimming ? 9 : 46) * delta);
      const share = this.speed > 0.001 ? speed / this.speed : 0;
      this.vx *= share;
      this.vz *= share;
      return;
    }
    // A direction and a speed are two things. So a turn never feels like ice, however fast it is.
    const goal = Math.atan2(-intent.x, -intent.z);
    const from = speed > 0.4 ? Math.atan2(-this.vx, -this.vz) : this.heading;
    const off = turnTo(from, goal);
    const turn = speed < 2.5 ? 60 : 17 - 7 * Math.min(1, (speed - 2.5) / 10);
    const way = from + approach(0, off, turn * delta);
    const uphill = onLand ? -(Math.sin(way) * nx + Math.cos(way) * nz) * -1 : 0;
    const slope = Math.max(0.6, Math.min(1.2, 1 + uphill * 0.75));
    const wanted = top * wish * slope * Math.max(0.3, Math.cos(off * 0.7));
    const pull = speed > wanted ? 24 : speed < RUN * 0.9 ? 44 : 17;
    speed = approach(speed, wanted, pull * (this.swimming ? 0.35 : 1) * delta);
    this.vx = -Math.sin(way) * speed;
    this.vz = -Math.cos(way) * speed;
    this.heading += turnTo(this.heading, way) * Math.min(1, delta * 18);

    this.walked += speed * delta;
    this.foot += speed * delta;
    const stride = this.swimming ? 2.6 : 0.95 + speed * 0.105;
    if (this.foot > stride) {
      this.foot = 0;
      this.onHappen?.(this.swimming ? "stroke" : "step", speed / SPRINT);
    }
  }

  private fly(delta: number, intent: Intent, wish: number) {
    this.air += delta;
    const open = intent.jump && this.vy < 0.5 && this.air > 0.28;
    if (open && !this.gliding) this.onHappen?.("glide", 1);
    this.gliding = open;

    if (this.gliding) {
      this.vy += (-2.3 - this.vy) * Math.min(1, delta * 5);
      // The coat carries them where they look, and faster than anybody runs.
      const goal = wish > 0.05 ? Math.atan2(-intent.x, -intent.z) : this.heading;
      this.heading += approach(0, turnTo(this.heading, goal), 2.6 * delta);
      const speed = approach(this.speed, wish > 0.05 ? 14.5 : 9, 9 * delta);
      const share = Math.min(1, delta * 4);
      this.vx += (-Math.sin(this.heading) * speed - this.vx) * share;
      this.vz += (-Math.cos(this.heading) * speed - this.vz) * share;
      return;
    }
    const rising = this.vy > 0;
    const weight = rising ? (intent.jump ? 17.5 : 40) : Math.abs(this.vy) < 1.6 ? 17 : 27;
    this.vy = Math.max(-42, this.vy - weight * delta);
    if (wish < 0.05) return;
    const most = Math.max(RUN, this.speed);
    this.vx += intent.x * 26 * delta;
    this.vz += intent.z * 26 * delta;
    const share = Math.min(1, most / Math.max(0.001, this.speed));
    this.vx *= share;
    this.vz *= share;
    this.heading += turnTo(this.heading, Math.atan2(-intent.x, -intent.z)) * Math.min(1, delta * 9);
  }

  /** Out of everything that is in the way. */
  private push() {
    for (const solid of this.ground.solids) {
      if (solid.gone || solid.top <= this.y + STEP || solid.bottom >= this.y + TALL) continue;
      const [dx, dz] = [this.x - solid.x, this.z - solid.z];
      const reach = Math.hypot(solid.wide, solid.deep) + RADIUS;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const deep = RADIUS - this.out(solid, this.x, this.z);
      if (deep <= 0) continue;
      let [nx, nz] = [dx, dz];
      if (!solid.round) {
        const [c, s] = [Math.cos(solid.yaw ?? 0), Math.sin(solid.yaw ?? 0)];
        const [u, v] = [dx * c - dz * s, dx * s + dz * c];
        const [ou, ov] = [Math.abs(u) - solid.wide, Math.abs(v) - solid.deep];
        let [a, b] = [0, 0];
        if (ou > 0 && ov > 0) [a, b] = [Math.sign(u) * ou, Math.sign(v) * ov];
        else if (ou > ov) a = Math.sign(u) || 1;
        else b = Math.sign(v) || 1;
        [nx, nz] = [a * c + b * s, -a * s + b * c];
      }
      const long = Math.hypot(nx, nz) || 1;
      nx /= long;
      nz /= long;
      this.x += nx * deep;
      this.z += nz * deep;
      const into = this.vx * nx + this.vz * nz;
      if (into < 0) {
        this.vx -= nx * into;
        this.vz -= nz * into;
      }
    }
  }

  private land(delta: number) {
    const floor = this.floorAt(this.x, this.z, this.y);
    const surface = this.ground.water(this.x, this.z) - FLOAT;
    if (floor < surface - 0.05 && this.y <= surface + (this.swimming ? 0.3 : 0)) {
      if (!this.swimming && !this.grounded) this.onHappen?.("splash", Math.min(1, -this.vy / 16));
      this.swimming = true;
      this.leapt = false;
      this.grounded = this.gliding = false;
      this.air = 0;
      this.vy = 0;
      this.y += (surface - this.y) * Math.min(1, delta * 6);
      return;
    }
    if (this.swimming) this.swimming = false;
    const near = this.grounded && this.vy <= 0 && this.y - floor < STEP;
    if (this.y > floor && !near) {
      if (this.grounded) this.air = 0;
      this.grounded = false;
      return;
    }
    if (!this.grounded) {
      this.impact = -this.vy;
      if (this.air > 0.1) this.onHappen?.("land", Math.min(1, this.impact / 20));
      this.gliding = false;
    }
    // Up a step and down a slope, softly.
    this.y =
      this.y < floor || !near
        ? Math.max(floor - 0.3, this.y + (floor - this.y) * (this.grounded ? 0.3 : 1))
        : this.y + (floor - this.y) * 0.4;
    this.vy = 0;
    this.air = 0;
    this.grounded = true;
    this.leapt = false;
  }
}
