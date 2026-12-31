import { Color, SRGBColorSpace } from "three";

const tokens = {
  background: "--background",
  foreground: "--foreground",
  card: "--card",
  muted: "--muted",
  quiet: "--muted-foreground",
  edge: "--edge",
  primary: "--primary",
  onPrimary: "--primary-foreground",
  secondary: "--secondary",
  signal: "--signal",
  onSignal: "--signal-foreground",
  success: "--success",
  warning: "--warning",
  input: "--input",
} as const;
type Token = keyof typeof tokens;

/** What a theme of Livery looks like: its colours for a canvas and for a lamp, its corners, and its letters. */
export interface Look {
  theme: string;
  css: Record<Token, string>;
  color: Record<Token, Color>;
  /** The corners of a control and of a surface, as a share of the height of a control. */
  round: number;
  corner: number;
  display: string;
  body: string;
}

/** Reads the real tokens of a theme from the stylesheet. Nothing about them is written down here. */
export function readLook(theme: string, light: boolean): Look {
  const wearer = document.createElement("div");
  wearer.dataset.theme = theme;
  wearer.style.colorScheme = light ? "light" : "dark";
  wearer.style.cssText += ";position:absolute;visibility:hidden";
  document.body.append(wearer);
  const probe = document.createElement("span");
  wearer.append(probe);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const css = {} as Look["css"];
  const color = {} as Look["color"];
  for (const [name, token] of Object.entries(tokens) as [Token, string][]) {
    probe.style.color = `var(${token})`;
    css[name] = getComputedStyle(probe).color;
    // An edge is a little see-through, so it lies on the ground of its theme.
    if (!context) continue;
    context.fillStyle = css.background ?? css[name];
    context.fillRect(0, 0, 1, 1);
    context.fillStyle = css[name];
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
    color[name] = new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  }
  const length = (token: string) => {
    probe.style.cssText = `display:block;width:var(${token})`;
    return Number.parseFloat(getComputedStyle(probe).width) || 0;
  };
  const style = getComputedStyle(wearer);
  const high = length("--control-height") || 36;
  const look: Look = {
    theme,
    css,
    color,
    round: Math.min(0.5, length("--control-radius") / high),
    corner: Math.min(0.9, length("--surface-radius") / high),
    display: style.getPropertyValue("--font-display").trim() || "sans-serif",
    body: style.getPropertyValue("--font-body").trim() || "sans-serif",
  };
  wearer.remove();
  return look;
}
