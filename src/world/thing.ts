import type { Group, Object3D, Texture, Vector3 } from "three";
import type { CardId, CheckId } from "@/content/checks";
import type { FindId } from "@/content/finds";
import type { Palette } from "@/scene/colors";
import type { Air } from "./air";
import type { Gesture } from "./figure";
import type { Glow } from "./lamps";
import type { Land } from "./land";
import type { Sound } from "./sound";
import type { Solid, Walker } from "./walker";

/** Something that can be used by whoever stands near it. */
export interface Thing {
  readonly id: string;
  readonly at: Vector3;
  /** How near they have to be, in meters. */
  readonly reach: number;
  /** What it does now. Without a label there is nothing to do. */
  label(): string | undefined;
  use(): void;
  /** What it is about, word for word, for whoever has to decide. */
  detail?(): string | undefined;
  /** Another answer, for the few things that have two. */
  readonly other?: { label(): string; use(): void };
}

/** What the places in the valley can ask of it. */
export interface Host {
  readonly shared: Air;
  readonly land: Land;
  readonly palette: Palette;
  readonly walker: Walker;
  readonly calm: boolean;
  readonly sound: Sound | undefined;
  /** What somebody does with their hands. */
  act(gesture: Gesture): void;
  /** Sits down where they are. */
  sit(): void;
  /** Vesper says it. */
  say(...lines: string[]): void;
  /** Shows the page about something. */
  open(card: CardId): void;
  /** One of the checks before the morning has passed. */
  pass(check: CheckId): void;
  passed(check: CheckId): boolean;
  /** Something that was hidden has been found. */
  find(find: FindId): void;
  /** Puts the page and the person into a theme of Livery. */
  wear(theme: string, at?: { x: number; z: number }): void;
  /** The light mode of the page is on. It is day then. */
  readonly light: boolean;
  shine(light: boolean): void;
  /** Turns the view, for something that has a front. */
  turn(yaw: number, pitch: number): void;
  /** A picture of the valley from somewhere, as it is now. */
  photograph(eye: Vector3, look: Vector3): Texture;
  /** Holds something flat in front of whoever looks: to the right, up, and away, in meters. */
  facing(object: Object3D, right: number, up: number, away: number): void;
  /** For the end: what somebody did, as a sentence to them. */
  note(key: string, sentence: string): void;
}

export interface Place {
  readonly group: Group;
  readonly solids: readonly Solid[];
  readonly things: readonly Thing[];
  /** Where its lamps are. */
  readonly glows?: readonly Glow[];
  /** `near` is false when nobody could see small movements from where they are. */
  update(delta: number, near: boolean): void;
}
