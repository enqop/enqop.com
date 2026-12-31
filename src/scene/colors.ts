import { Color, SRGBColorSpace } from "three";

export type Palette = Record<
  "ground" | "haze" | "ink" | "signal" | "muted" | "idle" | "flow" | "near" | "far" | "well" | "strained" | "failing",
  Color
>;

const tokens: Record<Exclude<keyof Palette, "haze">, string> = {
  ground: "--background",
  ink: "--foreground",
  signal: "--signal",
  muted: "--muted-foreground",
  idle: "--input",
  flow: "--chart-5",
  near: "--chart-1",
  far: "--chart-4",
  well: "--success",
  strained: "--warning",
  failing: "--destructive",
};

/** The colours of the theme around an element. A canvas turns any CSS colour into numbers. */
export function readPalette(element: HTMLElement): Palette {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const probe = document.createElement("span");
  // Lights are bright at any hour, so they are always read from the dark half of a theme.
  probe.style.colorScheme = "dark";
  element.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    if (context) context.fillStyle = getComputedStyle(probe).color;
    context?.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = context?.getImageData(0, 0, 1, 1).data ?? [];
    return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
  };
  const colors = Object.fromEntries(Object.entries(tokens).map(([name, token]) => [name, read(token)])) as Palette;
  probe.remove();
  // The air of the night: a little lighter than the ground, and a little bluer.
  return { ...colors, haze: colors.ground.clone().lerp(colors.near, 0.035).lerp(colors.ink, 0.012) };
}
