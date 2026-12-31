/**
 * The body of zooid, from https://github.com/enqop/zooid. Every part is a function of how far along it is and of the
 * moment in a stroke, which goes from 0 to 1 and then begins again.
 */
export type Point = readonly [x: number, y: number, z: number];

export interface Strand {
  path: (along: number, time: number) => Point;
  points: number;
  colour: Point;
  width: number;
  light: number;
  taper?: boolean;
  fine?: boolean;
}

const TAU = Math.PI * 2;
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const range = <T>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, i) => make(i));
const wave = (t: number, lag = 0) => Math.sin(TAU * (t - lag));
/** How contracted it is: a quick squeeze, then a slow release, the way jellyfish swim. */
export function stroke(t: number, lag = 0) {
  const at = (((t - lag) % 1) + 1) % 1;
  return at < 0.3 ? smooth(0, 0.3, at) : 1 - smooth(0.3, 1, at);
}
const add = (a: Point, b: Point, scale = 1): Point => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Point): Point => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

const LOBES = 12;
/** A point on the bell: 0 is the top and 1 the rim. */
function surface(down: number, round: number, t: number): Point {
  const squeeze = stroke(t, down * 0.09);
  const slope = down * 1.98;
  const radius = Math.sin(slope) * (1.02 - 0.26 * squeeze * down ** 1.6);
  const lobe = Math.abs(Math.cos((round * LOBES) / 2)) * smooth(0.8, 1, down);
  return [
    Math.sin(round) * radius,
    Math.cos(slope) * (0.9 + 0.1 * squeeze) - 0.07 * lobe + 0.06 * squeeze,
    Math.cos(round) * radius,
  ];
}
/** The same bell, for a graphics card. */
export const bell = /* glsl */ `
  float squeezeAt(float t) {
    t = fract(t);
    return t < 0.3 ? smoothstep(0.0, 0.3, t) : 1.0 - smoothstep(0.3, 1.0, t);
  }
  vec3 bellAt(float down, float round_, float t) {
    float squeeze = squeezeAt(t - down * 0.09);
    float slope = down * 1.98;
    float radius = sin(slope) * (1.02 - 0.26 * squeeze * pow(down, 1.6));
    float lobe = abs(cos(round_ * ${LOBES / 2}.0)) * smoothstep(0.8, 1.0, down);
    return vec3(sin(round_) * radius, cos(slope) * (0.9 + 0.1 * squeeze) - 0.07 * lobe + 0.06 * squeeze, cos(round_) * radius);
  }
`;

const ARMS = 10;
/** Grown up, as it would be with ten thousand people. */
const SIZE = 1;

export function arm(index: number): Strand {
  const round = ((index + 0.5) / ARMS) * TAU;
  const length = (1.15 + 1.9 * SIZE) * (0.8 + 0.2 * Math.cos(index * 2.4));
  return {
    path: (u, t) => {
      const [x, y, z] = surface(1, round, t - u * 0.35);
      const swing = 0.17 * u ** 0.8 * wave(t, u * 1.1 + index * 0.13) + 0.1 * u * Math.sin(u * 7 + index * 2);
      const flare = 1 + 0.34 * Math.sin(u * 2.2) - 0.25 * u;
      return [
        x * flare + Math.cos(round) * swing,
        y - u * length + 0.05 * u * wave(t, 0.3 + u),
        z * flare - Math.sin(round) * swing,
      ];
    },
    points: 40,
    colour: [0.3, 0.92, 0.85],
    width: 0.013,
    light: 0.75,
    taper: true,
  };
}

const bellStrands = (): Strand[] => [
  ...range(48, (i) => ({
    path: (u: number, t: number) => surface(0.05 + u * 0.95, (i / 48) * TAU, t),
    points: 18,
    colour: [0.16, 0.72, 0.74] as const,
    width: i % 2 ? 0.004 : 0.007,
    light: i % 2 ? 0.16 : 0.34,
    fine: i % 2 === 1,
  })),
  ...[1, 0.93].map((down, i) => ({
    path: (u: number, t: number) => surface(down, u * TAU, t),
    points: 97,
    colour: [0.35, 1, 0.92] as const,
    width: i ? 0.006 : 0.014,
    light: i ? 0.35 : 1,
  })),
];

/** Feathers like an axolotl's: three on each side, a stem with barbs along it. */
const gills = (): Strand[] =>
  [1, -1].flatMap((side) =>
    [0, 1, 2].flatMap((row) => {
      const length = ([0.92, 1.05, 0.8][row] ?? 1) * (0.72 + 0.4 * SIZE);
      const lift = [1.05, 0.42, -0.12][row] ?? 0;
      const stem = (u: number, t: number): Point => {
        const root = surface([0.42, 0.58, 0.74][row] ?? 0.5, side * 1.72, t);
        const turn = lift + 0.75 * u * u + 0.16 * u * wave(t, 0.15 + row * 0.08 + u * 0.3);
        return add(root, [side * Math.cos(turn) * u * length, Math.sin(turn) * u * length, -0.22 * u * length]);
      };
      const barb = (at: number, edge: number) => (u: number, t: number) => {
        const root = stem(at, t);
        const along = unit(add(stem(at + 0.02, t), root, -1));
        const out = unit(cross(along, [0, 0, edge]));
        const reach = length * 0.27 * Math.sin(Math.PI * (0.1 + at * 0.9) ** 0.8) + 0.02;
        const curl = u * u * 0.55 + 0.35;
        const flat = 1 - curl * 0.4;
        const lean = add([out[0] * flat, out[1] * flat, out[2] * flat], along, curl);
        return add(add(root, lean, reach * u), [0, 0, 1], 0.05 * u * wave(t, at * 0.7) + edge * 0.05 * u);
      };
      return [
        { path: stem, points: 20, colour: [1, 0.42, 0.34], width: 0.017, light: 0.9, taper: true } satisfies Strand,
        ...range(44, (i): Strand => {
          const at = 0.1 + (0.88 * (i >> 1)) / 22;
          return {
            path: barb(at, i % 2 ? 1 : -1),
            points: 6,
            colour: [1, 0.36 + 0.2 * smooth(0, 1, at), 0.32],
            width: 0.006,
            light: 0.6,
          };
        }),
      ];
    }),
  );

const heart = (): Strand[] =>
  range(4, (i) => ({
    path: (u, t) => {
      const swell = 0.85 + 0.2 * stroke(t, 0.05);
      const angle = (i / 4) * TAU + 0.5 * swell * Math.sin(u * TAU);
      const out = 0.21 - 0.05 * swell * Math.cos(u * TAU);
      return [Math.sin(angle) * out, 0.44 + 0.12 * swell * Math.cos(u * TAU), Math.cos(angle) * out];
    },
    points: 49,
    colour: [1, 0.62, 0.3],
    width: 0.02,
    light: 0.22,
  }));

const frills = (): Strand[] =>
  range(4, (i) => {
    const round = ((i + 0.25) / 4) * TAU;
    const length = 0.6 + 1.5 * SIZE;
    const ribbon = (u: number, across: number, t: number): Point => {
      const ruffle = Math.sin(u * 34 + i + across) * 0.055 * smooth(0, 0.2, u);
      const out =
        0.12 + 0.13 * Math.sin(u * 3) + across * (0.1 * (1 - u * 0.75)) + 0.12 * u * wave(t, u * 0.8 + i * 0.2);
      const side = ruffle * across + 0.1 * u * Math.sin(u * 5 + i * 1.7);
      return [
        Math.sin(round) * out + Math.cos(round) * side,
        -0.05 - u * length + 0.04 * wave(t, 0.2 + u * 0.5),
        Math.cos(round) * out - Math.sin(round) * side,
      ];
    };
    const colour = [1, 0.55, 0.66] as const;
    return [
      ...[-1, 1].map(
        (edge): Strand => ({
          path: (u, t) => ribbon(u, edge, t),
          points: 64,
          colour,
          width: 0.011,
          light: 0.7,
          taper: true,
        }),
      ),
      ...range(
        30,
        (k): Strand => ({
          path: (u, t) => ribbon(k / 30, u * 2 - 1, t),
          points: 4,
          colour,
          width: 0.005,
          light: 0.25,
          taper: true,
          fine: true,
        }),
      ),
    ];
  }).flat();

const lanterns = (): Strand[] =>
  range(12, (i) => {
    const round = ((i + 0.5) / 12) * TAU;
    return {
      path: (u, t) => {
        const [x, y, z] = surface(0.96, round, t);
        const out = 1 + 0.16 * Math.sin(u * 1.5);
        return [x * out + 0.04 * u * wave(t, 0.2 + i / 12), y - 0.02 - 0.26 * u * u, z * out];
      },
      points: 10,
      colour: [1, 0.86, 0.5],
      width: 0.009,
      light: 0.8,
    };
  });

const veil = (): Strand[] =>
  range(36, (i) => {
    const round = ((i + 0.2) / 36) * TAU;
    const length = 1.2 + 2.6 * SIZE * (0.75 + 0.25 * Math.sin(i * 1.9));
    return {
      path: (u, t) => {
        const [x, y, z] = surface(1, round, t - u * 0.5);
        const drift = 0.13 * u * wave(t, u * 1.6 + i * 0.21);
        const narrow = 1 - 0.45 * u;
        return [x * narrow + Math.cos(round) * drift, y - u * length, z * narrow - Math.sin(round) * drift];
      },
      points: 30,
      colour: [0.5, 0.66, 1],
      width: 0.005,
      light: 0.3,
      taper: true,
    };
  });

/** All of it, with the arms first. */
export const strands = (): Strand[] => [
  ...range(ARMS, arm),
  ...bellStrands(),
  ...gills(),
  ...heart(),
  ...frills(),
  ...lanterns(),
  ...veil(),
];

export const eyes = [
  { at: [0.4, 0.02, 0.86], radius: 0.185 },
  { at: [-0.4, 0.02, 0.86], radius: 0.185 },
] as const;
