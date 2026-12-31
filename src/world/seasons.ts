import { Color, Vector4 } from "three";
import type { Outfit } from "./outfits";

/** What a theme does to the valley: the colour of the grass, the pines, the sky and its edge, and what falls from it. */
export interface Season {
  /** A tint, and how much of it. The brightness of what is tinted stays. */
  grass: Vector4;
  pine: Vector4;
  sky: Vector4;
  /** Light at the edge of the sky, and how much snow lies on everything. */
  edge: Vector4;
  /** The lamps on the road. */
  lamp: Color;
  /** What comes down: nothing, petals, leaves or snow. */
  falls: "nothing" | "petals" | "leaves" | "snow";
  outfit: Outfit;
  /** The part of the theme that the coat is made of, and how much wool there is in it. */
  coat: ["paper" | "primary" | "signal", number];
}

const season = (
  grass: [number, number, number, number],
  pine: [number, number, number, number],
  sky: [number, number, number, number],
  edge: [number, number, number, number],
  lamp: [number, number, number],
  falls: Season["falls"],
  outfit: Outfit,
  coat: Season["coat"],
): Season => ({
  grass: new Vector4(...grass),
  pine: new Vector4(...pine),
  sky: new Vector4(...sky),
  edge: new Vector4(...edge),
  lamp: new Color(...lamp),
  falls,
  outfit,
  coat,
});

/** Four themes, and the four of them are a year. A theme that isn't here leaves the valley as it is. */
export const seasons: Record<string, Season> = {
  onyx: season([1, 1, 1, 0], [1, 1, 1, 0], [1, 1, 1, 0], [0, 0, 0, 0], [1, 0.6, 0.27], "nothing", "plain", [
    "paper",
    0.55,
  ]),
  dusk: season(
    [1.25, 0.85, 2.1, 0.86],
    [2.2, 0.95, 1.9, 0.9],
    [1.25, 0.8, 1.9, 0.8],
    [0.1, 0.035, 0.085, 0],
    [1, 0.5, 0.42],
    "petals",
    "headphones",
    ["primary", 0.42],
  ),
  folio: season(
    [2.0, 1.02, 0.3, 0.9],
    [3.3, 1.15, 0.25, 0.92],
    [1.45, 0.95, 0.72, 0.7],
    [0.12, 0.05, 0.014, 0],
    [1, 0.55, 0.2],
    "leaves",
    "cap",
    ["signal", 0.5],
  ),
  enamel: season(
    [1.7, 2.1, 2.2, 0.95],
    [1.0, 1.35, 1.35, 0.8],
    [0.72, 1.12, 1.18, 0.8],
    [0.02, 0.07, 0.07, 1],
    [1, 0.58, 0.22],
    "snow",
    "winter",
    ["signal", 0.12],
  ),
};

const plain = seasons.onyx as Season;
export const seasonOf = (theme: string): Season => seasons[theme] ?? plain;
