import * as React from "react";
import { type ThemeName, themes } from "@/cards";

export type Mode = "dark" | "light";

const MODE = "enqop:mode";
const THEME = "enqop:theme";

/** A page inside of another page may not be allowed to keep anything. It works without. */
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const keep = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {}
};

/** Day or night, and the theme. Both belong to the page and to the valley, and are there again next time. */
export function useSettings() {
  // The page was written ahead of time, at night. So it begins like that, and changes before anybody sees it.
  const [mode, setMode] = React.useState<Mode>("dark");
  const [theme, setTheme] = React.useState<ThemeName>("onyx");

  React.useLayoutEffect(() => {
    if (read(MODE) === "light") setMode("light");
    const kept = themes.find((name) => name === read(THEME));
    if (kept) setTheme(kept);
  }, []);

  // React runs these in order, so what was kept is never written over by the start.
  const first = React.useRef(true);
  React.useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    document.documentElement.dataset.mode = mode;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", mode);
    document.body.dataset.theme = theme;
    keep(MODE, mode);
    keep(THEME, theme);
  }, [mode, theme]);

  return { mode, setMode, theme, setTheme };
}
