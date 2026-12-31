import * as React from "react";
import { cn } from "@/components/lib/cn";
import { IconButton } from "@/components/ui/icon-button";
import { type CardId, pages } from "@/content/checks";
import { icons } from "@/content/icons";
import { heightOf, paths, spots } from "@/world/land";
import type { World } from "@/world/world";

/** Where a page is in the valley, in meters. */
const pins: readonly { id: CardId; x: number; z: number; named?: "below" | "above" }[] = [
  { id: "factory", ...spots.island, named: "below" },
  { id: "feint", ...spots.feint, named: "below" },
  { id: "misbelief", ...spots.misbelief, named: "below" },
  { id: "vulnt", ...spots.vulnt, named: "above" },
  { id: "zooid", x: 28, z: 52, named: "below" },
  { id: "geoscan", ...spots.geoscan, named: "below" },
  { id: "livery", ...spots.livery, named: "above" },
  { id: "arcade", ...spots.arcade, named: "below" },
  { id: "dot", ...spots.dot, named: "above" },
  { id: "wakeful", ...spots.wakeful, named: "below" },
  { id: "antipode", ...spots.antipode, named: "above" },
  { id: "downside", ...spots.downside, named: "below" },
  { id: "meadow", ...spots.meadow, named: "below" },
  { id: "chain", x: -8, z: 84, named: "above" },
  { id: "cabin", ...spots.cabin, named: "below" },
  { id: "yard", x: 38, z: 132, named: "above" },
  { id: "room", ...spots.room, named: "below" },
];

const LEFT = -152;
const TOP = -150;
const WIDE = 304;
const HIGH = 312;
const STEP = 4;
const LEVELS = [0, 7, 13, 21, 31, 45, 62, 82];

/** The lines of a map: everywhere at the same height. It is read from the ground that is walked on. */
function contours() {
  const [columns, rows] = [WIDE / STEP, HIGH / STEP];
  const heights = Array.from({ length: (columns + 1) * (rows + 1) }, (_, i) =>
    heightOf(LEFT + (i % (columns + 1)) * STEP, TOP + Math.floor(i / (columns + 1)) * STEP),
  );
  const at = (i: number, j: number) => heights[j * (columns + 1) + i] ?? 0;
  return LEVELS.map((level) => {
    let line = "";
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        const cross: string[] = [];
        const edge = (from: number, to: number, x: number, z: number, dx: number, dz: number) => {
          if (from > level === to > level) return;
          const t = (level - from) / (to - from);
          cross.push(`${(LEFT + (i + x + dx * t) * STEP).toFixed(1)} ${(TOP + (j + z + dz * t) * STEP).toFixed(1)}`);
        };
        edge(a, b, 0, 0, 1, 0);
        edge(b, c, 1, 0, 0, 1);
        edge(d, c, 0, 1, 1, 0);
        edge(a, d, 0, 0, 0, 1);
        for (let k = 0; k + 1 < cross.length; k += 2) line += `M${cross[k]}L${cross[k + 1]}`;
      }
    return line;
  });
}

const roads = paths.map((path) => path.map(([x, z], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${z.toFixed(1)}`).join(""));

export interface MapProps {
  world: React.RefObject<World | undefined>;
  /** The page that is lit up, because somebody points at it in the list. */
  lit: CardId | undefined;
  walking: boolean;
  onVisit: (card: CardId) => void;
}

/** The valley from above, with whoever walks in it. */
export function ValleyMap({ world, lit, walking, onVisit }: MapProps) {
  const lines = React.useMemo(contours, []);
  const self = React.useRef<SVGGElement>(null);
  React.useEffect(() => {
    if (!walking) return;
    // They can walk on while the map is open.
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const { walker } = world.current ?? {};
      if (!walker) return;
      const turn = (-walker.heading * 180) / Math.PI;
      self.current?.setAttribute("transform", `translate(${walker.x} ${walker.z}) rotate(${turn})`);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [world, walking]);
  return (
    <div className="valley-map">
      <svg viewBox={`${LEFT} ${TOP} ${WIDE} ${HIGH}`} aria-hidden>
        <path d={lines[0]} className="valley-map-shore" />
        {lines.slice(1).map((line) => (
          <path key={line.length} d={line} className="valley-map-line" />
        ))}
        {roads.map((road) => (
          <path key={road} d={road} className="valley-map-road" />
        ))}
        <g ref={self} className={walking ? "valley-map-self" : "hidden"} transform="translate(0 138)">
          <circle r={9} opacity={0.25} />
          <path d="M0 -9 L5.5 6 L0 3 L-5.5 6 Z" />
        </g>
      </svg>
      <ul aria-label="Map of the valley">
        {pins.map(({ id, x, z, named }) => {
          const page = pages.find((page) => page.id === id);
          const Icon = icons[id];
          return (
            <li
              key={id}
              data-lit={lit === id || undefined}
              className={cn(named === "above" && "valley-pin-above")}
              style={{ left: `${((x - LEFT) / WIDE) * 100}%`, top: `${((z - TOP) / HIGH) * 100}%` }}
            >
              <IconButton
                size="sm"
                variant="secondary"
                label={`${page?.name}, on the map`}
                tooltip={named ? false : "top"}
                icon={<Icon />}
                onClick={() => onVisit(id)}
              />
              {named && <span aria-hidden>{page?.name}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
