import { createLuck } from "./luck";

/**
 * The shape of the valley, in meters. Somebody starts on the hill in the south and looks north, which is where z gets
 * smaller. A lake is in the middle, and an island in the middle of that. Everything else is around it.
 */

export const SIZE = 600;
export const CELLS = 300;
const CELL = SIZE / CELLS;
export const WATER = 0;
/** Half of the width of the hole in the island. */
export const SHAFT = 3.05;
const side = CELLS + 1;

export const spots = {
  cabin: { x: 0, z: 138, y: 14.5, radius: 15 },
  wakeful: { x: 104, z: 2, y: 3, radius: 38 },
  antipode: { x: -34, z: -122, y: 24, radius: 15 },
  feint: { x: -110, z: 4, y: 5, radius: 19 },
  misbelief: { x: -88, z: 86, y: 6.5, radius: 24 },
  vulnt: { x: 90, z: -88, y: 11, radius: 27 },
  meadow: { x: 82, z: 98, y: 6.5, radius: 27 },
  chain: { x: 0, z: 78, y: 2.6, radius: 11 },
  island: { x: 0, z: 0, y: 2.2, radius: 13 },
  livery: { x: -86, z: -68, y: 4.2, radius: 19 },
  arcade: { x: -46, z: 114, y: 7.4, radius: 18 },
  dot: { x: 34, z: -106, y: 5.4, radius: 14 },
  yard: { x: 34, z: 132, y: 12.6, radius: 17 },
  room: { x: 122, z: 52, y: 5.8, radius: 7 },
  geoscan: { x: 98, z: -46, y: 6, radius: 12 },
  downside: { x: 38, z: 94, y: 5.4, radius: 9 },
  pitch: { x: -80, z: 128, y: 7.4, radius: 15 },
} as const;
export type Spot = keyof typeof spots;

/** Where people walk. The road around the lake touches everything. */
const RING = 75;
export const paths: readonly (readonly (readonly [x: number, z: number])[])[] = [
  Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * Math.PI * 2;
    const out = RING + Math.sin(angle * 5) * 2.2;
    return [Math.sin(angle) * out, Math.cos(angle) * out] as const;
  }),
  [
    [0, 130],
    [6, 112],
    [-4, 94],
    [0, 78],
    [0, 62],
  ],
  [
    [-16, -73],
    [-37, -84],
    [-46, -98],
    [-30, -106],
    [-34, -118],
  ],
  [
    [-75, 4],
    [-96, 4],
  ],
  [
    [54, 53],
    [62, 72],
    [72, 86],
  ],
  [
    [-53, 53],
    [-66, 62],
    [-76, 74],
  ],
  [
    [53, -53],
    [64, -62],
    [76, -74],
  ],
  [
    [36, 66],
    [31, 60],
  ],
  [
    [-29, 69],
    [-35, 82],
    [-41, 96],
  ],
  [
    [-52, -54],
    [-62, -59],
    [-70, -62],
  ],
  [
    [22, -72],
    [28, -84],
    [32, -94],
  ],
  [
    [70, -27],
    [80, -36],
    [88, -41],
  ],
  [
    [28, 69],
    [33, 78],
    [36.5, 86],
  ],
  [
    [3, 123],
    [11, 119],
    [21, 124],
  ],
];

export const smooth = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const TABLE = 256;
const luck = createLuck(1204);
const table = Float32Array.from({ length: TABLE * TABLE }, luck);
const cell = (x: number, z: number) => table[(z & (TABLE - 1)) * TABLE + (x & (TABLE - 1))] ?? 0;

/** Soft random hills between 0 and 1. */
function noise(x: number, z: number) {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const [s, t] = [smooth(0, 1, x - i), smooth(0, 1, z - j)];
  return mix(mix(cell(i, j), cell(i + 1, j), s), mix(cell(i, j + 1), cell(i + 1, j + 1), s), t);
}
const rough = (x: number, z: number) =>
  noise(x, z) * 0.55 + noise(x * 2.1 + 9.2, z * 2.1) * 0.29 + noise(x * 4.3, z * 4.3 + 5.1) * 0.16;

/** Farther from a path than this, it makes no difference. */
const BESIDE = 8;

/** Meters to the nearest path, for every point of the grid. Only looks where a path is near. */
function measurePaths() {
  const found = new Float32Array(side * side).fill(BESIDE);
  const reach = (value: number, way: 1 | -1) =>
    Math.max(0, Math.min(CELLS, Math.round((value + way * BESIDE + SIZE / 2) / CELL)));
  for (const line of paths)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      if (!a || !b) continue;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      for (let v = reach(Math.min(a[1], b[1]), -1); v <= reach(Math.max(a[1], b[1]), 1); v++)
        for (let u = reach(Math.min(a[0], b[0]), -1); u <= reach(Math.max(a[0], b[0]), 1); u++) {
          const [x, z] = [u * CELL - SIZE / 2 - a[0], v * CELL - SIZE / 2 - a[1]];
          const along = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz)));
          const index = v * side + u;
          found[index] = Math.min(found[index] ?? BESIDE, Math.hypot(x - dx * along, z - dz * along));
        }
    }
  return found;
}

function bump(x: number, z: number, at: { x: number; z: number }, flat: number, wide: number) {
  return 1 - smooth(flat, wide, Math.hypot(x - at.x, z - at.z));
}

/** How much of a flat floor is here, for each place that needs one. */
function floorOf(spot: Spot, x: number, z: number) {
  const { x: cx, z: cz, radius } = spots[spot];
  if (spot === "wakeful") {
    const out = Math.max(Math.abs(x - cx - 6) - 30, Math.abs(z - cz) - 22, 0);
    return 1 - smooth(0, 12, out);
  }
  const [dx, dz] = [x - cx, z - cz];
  // Most of the valley is far away from all of them.
  if (Math.abs(dx) > radius + 13 || Math.abs(dz) > radius + 13) return 0;
  return 1 - smooth(radius, radius + 13, Math.hypot(dx, dz));
}

const later = ["livery", "arcade", "dot", "yard", "room", "geoscan", "downside", "pitch"] as const;
const FLAT = ["cabin", "wakeful", "antipode", "feint", "misbelief", "vulnt", "meadow", "island", ...later] as const;

/** The height of the ground, before it is put on a grid. */
export function heightOf(x: number, z: number) {
  const out = Math.hypot(x, z);
  let height = mix(-6, 2.6, smooth(50, 72, out));
  height += (rough(x * 0.021 + 3, z * 0.021) - 0.4) * 13 * smooth(76, 130, out);
  height += 13.5 * bump(x, z, spots.cabin, 12, 62);
  height += 22 * bump(x, z, spots.antipode, 10, 66);
  // Mountains all around. In the west they come closer, and there they are a cliff.
  const west = Math.max(0, -x / Math.max(1, out)) ** 6;
  const foot = 166 - 34 * west;
  const ridge = 1.12 - Math.sqrt((noise(x * 0.017 + 40, z * 0.017) * 2 - 1) ** 2 + 0.05);
  height += smooth(foot, foot + 84 - 40 * west, out) * (58 + 74 * ridge ** 1.5);
  height += (rough(x * 0.07, z * 0.07 + 8) - 0.5) * 12 * smooth(foot + 8, foot + 60, out);
  // A gap in the ridge, where the morning would come from.
  const off = (Math.atan2(x, -z) - 0.36) / 0.21;
  height *= 1 - 0.84 * Math.exp(-off * off) * smooth(foot - 10, foot + 40, out);
  // Behind the ridge it goes down again, so the end of the world is never seen.
  height *= 1 - 0.75 * smooth(236, 296, out);
  for (const spot of FLAT) {
    const share = floorOf(spot, x, z);
    if (share > 0) height = mix(height, spots[spot].y, share);
  }
  return height;
}

/** The valley as a grid. What is drawn and what is walked on are the same numbers. */
export class Land {
  readonly heights = new Float32Array(side * side);
  /** For each point: height, path, how thick the forest is, and grass. */
  readonly data = new Float32Array(side * side * 4);

  constructor() {
    const beside = measurePaths();
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const [x, z] = [i * CELL - SIZE / 2, j * CELL - SIZE / 2];
        const height = heightOf(x, z);
        const away = beside[j * side + i] ?? BESIDE;
        const path = 1 - smooth(1.1, 2.9, away);
        const flat = Math.max(...FLAT.map((spot) => floorOf(spot, x, z)));
        const wood = smooth(0.42, 0.62, rough(x * 0.018 + 71, z * 0.018 + 13)) * (1 - flat) * smooth(3, 6, away);
        // From the hill the lake can be seen, so nothing grows in between.
        const open = z > 58 && z < 142 ? smooth(0, 9, Math.abs(x) - 13 - (142 - z) * 0.4) : 1;
        const forest = open * wood * smooth(1.6, 4, height) * (1 - smooth(60, 86, height));
        const paved = Math.max(
          floorOf("wakeful", x, z),
          floorOf("feint", x, z) * 0.9,
          floorOf("misbelief", x, z) * 0.6,
          floorOf("vulnt", x, z) * 0.8,
          floorOf("livery", x, z),
          floorOf("arcade", x, z) * 0.9,
          floorOf("dot", x, z),
          floorOf("yard", x, z) * 0.55,
          floorOf("geoscan", x, z) * 0.9,
          floorOf("downside", x, z) * 0.7,
        );
        const pitch = floorOf("pitch", x, z);
        const grass =
          smooth(4, 6, Math.hypot(x, z)) *
          // Nothing grows on a carpet.
          smooth(5.2, 6.4, Math.hypot(x - spots.room.x, z - spots.room.z)) *
          smooth(0.5, 1.7, height) *
          (1 - path) *
          (1 - paved) *
          (1 - pitch) *
          (1 - smooth(34, 62, height));
        this.heights[j * side + i] = height;
        this.data.set([height, Math.max(path, paved * 0.7), forest, grass], (j * side + i) * 4);
      }
  }

  private at(i: number, j: number) {
    return this.heights[Math.min(CELLS, Math.max(0, j)) * side + Math.min(CELLS, Math.max(0, i))] ?? 0;
  }

  /** Height of the ground, on the same two triangles for each cell that are drawn. */
  height(x: number, z: number) {
    const [u, v] = [(x + SIZE / 2) / CELL, (z + SIZE / 2) / CELL];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const [a, b, c, d] = [this.at(i, j), this.at(i, j + 1), this.at(i + 1, j + 1), this.at(i + 1, j)];
    return s + t < 1 ? a + (d - a) * s + (b - a) * t : c + (b - c) * (1 - s) + (d - c) * (1 - t);
  }

  /** Which way is up here. */
  normal(x: number, z: number): readonly [x: number, y: number, z: number] {
    const step = 0.7;
    const dx = (this.height(x + step, z) - this.height(x - step, z)) / (2 * step);
    const dz = (this.height(x, z + step) - this.height(x, z - step)) / (2 * step);
    const long = Math.hypot(dx, 1, dz);
    return [-dx / long, 1 / long, -dz / long];
  }

  /** One of the numbers of `data`, at the nearest point. */
  read(x: number, z: number, what: "path" | "forest" | "grass") {
    const [i, j] = [Math.round((x + SIZE / 2) / CELL), Math.round((z + SIZE / 2) / CELL)];
    if (i < 0 || j < 0 || i > CELLS || j > CELLS) return 0;
    return this.data[(j * side + i) * 4 + { path: 1, forest: 2, grass: 3 }[what]] ?? 0;
  }
}
