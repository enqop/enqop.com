import { Color } from "three";
import { readLook } from "./look";
import type { Coat } from "./places/cabin";
import { seasonOf } from "./seasons";

const WOOL = new Color(0xcbbfa6);

/** One coat for each theme, in the colours that the theme has now. */
export const readCoats = (themes: readonly string[]): Coat[] =>
  themes.map((theme) => {
    const { color } = readLook(theme, false);
    const [part, wool] = seasonOf(theme).coat;
    const cloth = part === "paper" ? color.foreground : color[part];
    // White cloth would shine like a lamp, so it's a little grey.
    // There is wool in every one of them, so that whoever wears it is never lost in the dark.
    return {
      theme,
      coat: cloth.clone().lerp(WOOL, wool),
      lining: part === "signal" ? color.foreground.clone().multiplyScalar(0.6) : color.signal,
    };
  });
