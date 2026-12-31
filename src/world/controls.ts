import type { Intent } from "./walker";

const keys: Readonly<Record<string, "north" | "south" | "west" | "east" | "jump" | "sprint">> = {
  KeyW: "north",
  ArrowUp: "north",
  KeyS: "south",
  ArrowDown: "south",
  KeyA: "west",
  ArrowLeft: "west",
  KeyD: "east",
  ArrowRight: "east",
  Space: "jump",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
};

const TURN = 0.0023;
const DRAG = 0.0042;
const TOUCH = 0.0062;
/** A thumb this far from where it began asks for full speed, in pixels. */
const THUMB = 46;
/** A press that is shorter than this, in milliseconds, and hardly moves, is a tap. */
const TAP = 260;

export interface Thumb {
  x: number;
  y: number;
  toX: number;
  toY: number;
}

/**
 * Keys, a mouse and fingers, as what somebody wants to do. On a touch screen the left half moves and the right half
 * looks around. A mouse looks around while it is caught, or while it drags where it can't be caught.
 */
export class Controls {
  yaw = 0;
  pitch = -0.16;
  /** Seconds since somebody last turned the camera. */
  idle = 9;
  /** Nobody moves while this is false. */
  enabled = false;
  /** Buttons on the screen. */
  readonly pressed = { jump: false, sprint: false };
  onUse: (() => void) | undefined;
  onKey: ((code: string) => void) | undefined;
  /** Where a thumb holds the screen, to draw something under it. */
  onThumb: ((thumb: Thumb | undefined) => void) | undefined;
  private thumb: Thumb | undefined;
  private readonly held = new Set<string>();
  private readonly pointers = new Map<number, { x: number; y: number; moves: boolean; since: number; far: number }>();
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, signal: AbortSignal) {
    this.canvas = canvas;
    const options = { signal };
    window.addEventListener("keydown", (event) => this.key(event), options);
    window.addEventListener("keyup", ({ code }) => this.held.delete(keys[code] ?? ""), options);
    // A key that is let go in another window is never heard of.
    window.addEventListener("blur", () => this.held.clear(), options);
    canvas.addEventListener("pointerdown", (event) => this.down(event), options);
    canvas.addEventListener("pointermove", (event) => this.move(event), options);
    for (const type of ["pointerup", "pointercancel"] as const)
      canvas.addEventListener(type, (event) => this.up(event), options);
    signal.addEventListener("abort", () => this.free());
  }

  get caught() {
    return document.pointerLockElement === this.canvas;
  }

  /** Gives the mouse back. */
  free() {
    if (this.caught) document.exitPointerLock();
  }

  /** Asks for the mouse. Some places don't allow it, and dragging works in all of them. */
  private catch() {
    if (!window.matchMedia("(pointer: fine)").matches) return;
    Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {});
  }

  stop() {
    this.held.clear();
    this.setThumb(undefined);
    this.pressed.jump = this.pressed.sprint = false;
  }

  private key(event: KeyboardEvent) {
    if (!this.enabled || event.metaKey || event.ctrlKey || event.altKey) return;
    // A key belongs to the control that has the focus, and only then to the world.
    const on = event.target instanceof Element ? event.target : undefined;
    const presses = event.code === "Space" || event.code === "Enter";
    if (presses && on?.closest("button, a, input, [role=switch]")) return;
    // A page is read with the same keys as anywhere else.
    if ((presses || event.code.startsWith("Arrow")) && on?.closest("[data-page]")) return;
    const key = keys[event.code];
    if (key) {
      this.held.add(key);
      event.preventDefault();
    } else if (!event.repeat) {
      if (event.code === "KeyE" || event.code === "Enter") this.onUse?.();
      else this.onKey?.(event.code);
    }
  }

  private down(event: PointerEvent) {
    if (!this.enabled) return;
    const { pointerId, pointerType, clientX: x, clientY: y } = event;
    const moves = pointerType !== "mouse" && x < this.canvas.clientWidth * 0.46;
    this.pointers.set(pointerId, { x, y, moves, since: event.timeStamp, far: 0 });
    if (moves) this.setThumb({ x, y, toX: x, toY: y });
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (pointerType === "mouse") this.catch();
    else this.canvas.setPointerCapture(pointerId);
  }

  private move(event: PointerEvent) {
    if (this.caught) return this.turn(event.movementX, event.movementY, TURN);
    const pointer = this.pointers.get(event.pointerId);
    if (!pointer) return;
    // The mouse was let go over something else.
    if (event.pointerType === "mouse" && event.buttons === 0) {
      this.pointers.delete(event.pointerId);
      return;
    }
    const { clientX: x, clientY: y } = event;
    pointer.far += Math.abs(x - pointer.x) + Math.abs(y - pointer.y);
    if (pointer.moves) {
      if (this.thumb) this.setThumb({ ...this.thumb, toX: x, toY: y });
      return;
    }
    this.turn(x - pointer.x, y - pointer.y, event.pointerType === "mouse" ? DRAG : TOUCH);
    pointer.x = x;
    pointer.y = y;
  }

  private up({ pointerId, pointerType, timeStamp }: PointerEvent) {
    const pointer = this.pointers.get(pointerId);
    if (!pointer) return;
    if (pointer.moves) this.setThumb(undefined);
    else if (pointerType !== "mouse" && timeStamp - pointer.since < TAP && pointer.far < 12) this.onUse?.();
    this.pointers.delete(pointerId);
  }

  private setThumb(thumb: Thumb | undefined) {
    this.thumb = thumb;
    this.onThumb?.(thumb);
  }

  private turn(x: number, y: number, rate: number) {
    this.yaw -= x * rate;
    this.pitch = Math.max(-1.15, Math.min(0.75, this.pitch - y * rate));
    this.idle = 0;
  }

  /** What they want now, seen from the camera. */
  read(delta: number): Intent {
    this.idle += delta;
    const { held, thumb, pressed, yaw } = this;
    const axis = (more: string, less: string) => Number(held.has(more)) - Number(held.has(less));
    let [ahead, aside] = [axis("north", "south"), axis("east", "west")];
    let sprint = held.has("sprint") || pressed.sprint;
    if (thumb) {
      [aside, ahead] = [(thumb.toX - thumb.x) / THUMB, (thumb.y - thumb.toY) / THUMB];
      sprint ||= Math.hypot(aside, ahead) > 1.7;
    }
    const long = Math.max(1, Math.hypot(ahead, aside));
    ahead /= long;
    aside /= long;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    return {
      x: aside * c - ahead * s,
      z: -aside * s - ahead * c,
      jump: held.has("jump") || pressed.jump,
      sprint,
    };
  }
}
