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
    // There is wool in every one of them, so that whoever wears it is never lost in the dark.
    return { theme, coat: cloth.clone().lerp(WOOL, wool), lining: part === "signal" ? color.foreground : color.signal };
  });
