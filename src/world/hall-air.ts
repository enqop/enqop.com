import type { Color, CubeTexture, IUniform, Vector3 } from "three";

/** What everything in the hall shares. */
export interface HallAir {
  [name: string]: IUniform;
  time: IUniform<number>;
  /** The valley, as it was seen from the island. */
  dream: IUniform<CubeTexture | null>;
  /** How much brighter the panes are than the night was. */
  light: IUniform<number>;
  /** From 0 for a power cut to 1. */
  power: IUniform<number>;
  /** Share of the panes that get what they ask for. */
  served: IUniform<number>;
  /** Whether the agents work, from 0 to 1. */
  busy: IUniform<number>;
  /** How far they have turned to the visitor, from 0 to 1. */
  turned: IUniform<number>;
  /** Where the visitor's eyes are, from the middle of the platform. */
  target: IUniform<Vector3>;
  /** Light that only the visitor has, so they can find themselves. */
  own: IUniform<Color>;
  /** The dark at the bottom. */
  deep: IUniform<Color>;
}
