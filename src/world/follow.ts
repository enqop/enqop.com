import { type PerspectiveCamera, Vector3 } from "three";
import type { Controls } from "./controls";
import { SPRINT, turnTo, type Walker } from "./walker";

const FAR = 4.5;
const SHOULDER = 0.55;
const EYES = 1.12;

/** The camera behind somebody. It never makes them wait: their steps are followed at once, and only its height is lazy. */
export class Follow {
  /** From 0 for on foot to 1 for fast. */
  rush = 0;
  calm = false;
  private readonly camera: PerspectiveCamera;
  private readonly at = new Vector3();
  private far = FAR;
  private kick = 0;
  private lift = 0;
  private held = 0;
  private readonly want = new Vector3();
  private readonly look = new Vector3();

  constructor(camera: PerspectiveCamera) {
    this.camera = camera;
  }

  /** Behind somebody at once, after a jump to another place. */
  arrive(walker: Walker) {
    this.at.set(walker.x, walker.y + EYES, walker.z);
  }

  bump(strength: number) {
    this.kick = Math.max(this.kick, strength);
  }

  /** Where it belongs, without moving it there. */
  aim(walker: Walker, controls: Controls, delta: number, blocked: (from: Vector3, to: Vector3) => number) {
    const { speed, gliding, grounded, carried } = walker;
    // With the keys alone, the camera comes around by itself.
    if (controls.idle > 0.9 && speed > 1.5) {
      const off = turnTo(controls.yaw, walker.heading);
      const share = Math.min(1, (controls.idle - 0.9) * 0.8) * Math.min(1, speed / RUNNING);
      if (Math.abs(off) < 2.5)
        controls.yaw += off * Math.min(1, delta * (carried ? 0.9 : gliding ? 1.8 : 1.35) * share);
      controls.pitch +=
        ((carried ? -0.08 : gliding ? -0.24 : -0.15) - controls.pitch) * Math.min(1, delta * 0.7 * share);
    }
    const fast = Math.max(0, Math.min(1, (speed - 7.4) / (SPRINT - 7.4)));
    this.rush += (fast - this.rush) * Math.min(1, delta * 3.2);
    this.lift += ((gliding ? 1 : 0) - this.lift) * Math.min(1, delta * 2.4);
    this.held += ((carried ? 1 : 0) - this.held) * Math.min(1, delta * 1.6);
    this.kick = Math.max(0, this.kick - delta * 4);

    const ease = 1 - Math.exp(-delta * 24);
    this.at.x += (walker.x - this.at.x) * ease;
    this.at.z += (walker.z - this.at.z) * ease;
    const jump = Math.abs(walker.y + EYES - this.at.y);
    this.at.y += (walker.y + EYES - this.at.y) * (1 - Math.exp(-delta * (grounded ? 13 : 7 + jump * 4)));

    const { yaw, pitch } = controls;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const flat = Math.cos(pitch);
    // A tall window has no room beside them.
    const beside = SHOULDER * Math.min(1, this.camera.aspect ** 2) * (1 - this.lift);
    this.look.set(this.at.x + c * beside, this.at.y + 0.22, this.at.z - s * beside);
    const far = FAR + this.rush * 0.9 + this.lift * 2.4 + this.held * 9;
    this.want.set(this.look.x + s * flat * far, this.look.y - Math.sin(pitch) * far, this.look.z + c * flat * far);
    // Comes closer at once when something is in between, and goes back slowly.
    const free = blocked(this.look, this.want) * far;
    this.far = free < this.far ? free : this.far + (free - this.far) * Math.min(1, delta * 3);
    this.want.sub(this.look).setLength(Math.max(0.7, this.far)).add(this.look);
    this.want.y -= this.kick * 0.16 * (this.calm ? 0 : 1);
    return {
      eye: this.want,
      look: this.look,
      wide: this.calm ? 58 : 58 + this.rush * 11 + this.lift * 8 + this.held * 6,
    };
  }

  update(walker: Walker, controls: Controls, delta: number, blocked: (from: Vector3, to: Vector3) => number) {
    const { eye, look, wide } = this.aim(walker, controls, delta, blocked);
    this.camera.position.copy(eye);
    this.camera.lookAt(look);
    if (Math.abs(this.camera.fov - wide) > 0.01) {
      this.camera.fov = wide;
      this.camera.updateProjectionMatrix();
    }
  }
}

const RUNNING = 6;
