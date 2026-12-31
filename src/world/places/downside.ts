import {
  type BoxGeometry,
  CylinderGeometry,
  type Group as Folder,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Board, type Drop, drop, downside as lines, positions, type Side, WIDE } from "@/content/downside";
import { skin } from "../air";
import { createGlow, Kit, loose, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";

const CELL = 1.3;
const HALF = (WIDE * CELL) / 2 + 0.34;
/** The top of the tray over the floor. Whoever stands at it looks down on the marks. */
const HIGH = 0.62;
const THICK = 0.36;
/** How far the tray tips, in radians. */
const TIPS = 0.17;
const TIP = 0.32;
const SLIDE = 0.42;

interface Piece {
  body: Folder;
  mark: 1 | 2;
  cell: number;
  from: Vector3;
  to: Vector3;
}

const spotOf = (cell: number) =>
  new Vector3(((cell % WIDE) - (WIDE - 1) / 2) * CELL, 0, (Math.floor(cell / WIDE) - (WIDE - 1) / 2) * CELL);
/** Outside of the board, over the edge where a mark is let go. */
const edgeOf = (side: Side, lane: number) => {
  const along = (lane - (WIDE - 1) / 2) * CELL;
  const out = HALF + 0.42;
  return new Vector3(side === 1 ? out : side === 3 ? -out : along, 0, side === 0 ? -out : side === 2 ? out : along);
};

/** A tray that tips. Marks can be dropped in from whichever side somebody stands at. */
export class Downside implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: readonly Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly tray = new Group();
  private readonly sign: Sign;
  private readonly at: Vector3;
  private readonly shapes: Record<1 | 2, { geometry: BoxGeometry | TorusGeometry; material: Material }>;
  private readonly bright: Material;
  /** The mark that somebody is about to drop. */
  private readonly next: Mesh;
  private pieces: Piece[] = [];
  private position = 0;
  private solved = false;
  private board: Board = positions[0] ?? [];
  private side: Side = 0;
  private lane = 1;
  private state: "still" | "falls" | "after" = "still";
  private result: Drop | undefined;
  private time = 0;
  private landed = false;
  /** Somebody stands at the tray. */
  private close = false;

  constructor(host: Host, { dark, iron, stone }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.downside;
    const kit = new Kit();
    const orange = skin(
      new MeshStandardMaterial({ color: 0xff6a14, roughness: 0.5, emissive: 0xff6a14, emissiveIntensity: 0.2 }),
      shared,
    );
    const brown = skin(new MeshStandardMaterial({ color: 0x43200f, roughness: 0.55 }), shared);
    const white = skin(
      new MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.4, emissive: 0xf4f1ea, emissiveIntensity: 0.06 }),
      shared,
    );
    const black = skin(new MeshStandardMaterial({ color: 0x26262b, roughness: 0.32 }), shared);
    this.bright = createGlow(shared, 0xffc48a, 0.95);

    // A round floor, and the foot that the tray tips on.
    kit.add(new CylinderGeometry(5.6, 5.8, 0.3, 48), stone, x, y - 0.06, z);
    kit.add(new CylinderGeometry(0.5, 0.9, HIGH - 0.2, 24), dark, x, y + 0.24, z);
    kit.add(new CylinderGeometry(1.2, 1.3, 0.14, 32), iron, x, y + 0.14, z);

    const tray = new Kit();
    const wide = HALF * 2;
    tray.add(new RoundedBoxGeometry(wide, THICK, wide, 5, 0.17), brown, 0, -THICK / 2 - 0.02, 0);
    for (let cell = 0; cell < WIDE * WIDE; cell++) {
      const { x: u, z: v } = spotOf(cell);
      tray.add(new RoundedBoxGeometry(CELL - 0.1, 0.1, CELL - 0.1, 3, 0.05), orange, u, -0.02, v);
    }
    // The small pegs between two lanes, as on the board of the game.
    for (const lane of [-0.5, 0.5])
      for (const side of [-1, 1]) {
        const out = side * (HALF - 0.13);
        tray.add(new RoundedBoxGeometry(0.1, 0.12, 0.26, 3, 0.05), orange, lane * CELL, 0.03, out);
        tray.add(new RoundedBoxGeometry(0.26, 0.12, 0.1, 3, 0.05), orange, out, 0.03, lane * CELL);
      }
    tray.build(this.tray);
    this.tray.position.set(x, y + HIGH, z);
    this.group.add(this.tray);
    kit.solids.push({ x, z, wide: HALF, deep: HALF, bottom: y - 1, top: y + HIGH });

    const bar = () => loose(new RoundedBoxGeometry(1.24, 0.24, 0.36, 4, 0.12));
    this.shapes = {
      1: {
        geometry: mergeGeometries([bar().rotateY(Math.PI / 4), bar().rotateY(-Math.PI / 4)]) as BoxGeometry,
        material: black,
      },
      2: { geometry: new TorusGeometry(0.34, 0.17, 18, 44).rotateX(Math.PI / 2).scale(1, 0.72, 1), material: white },
    };
    this.next = new Mesh(this.shapes[1].geometry, black);
    this.next.castShadow = true;
    this.tray.add(this.next);

    // The sign stands behind it, seen from the road.
    const back = z + 6.6;
    kit.block([8.2, 3.7, 0.24], dark, x, y + 0.9, back, 0, 0.1);
    kit.box([8.2, 0.1, 0.3], orange, x, y + 0.9, back, 0, 0.04);
    for (const post of [-3.4, 3.4]) kit.block([0.22, 1.4, 0.3], iron, x + post, y - 0.3, back);
    this.sign = new Sign(shared, 7.8, 3.4, ({ context, write }) => {
      write("Downside", 0.12, 0.08, 0.8, { bold: true, color: "#ff8a3d" });
      write("Tic-tac-toe where you choose which side is down.", 0.14, 1.2, 0.3, { wide: 3.9 });
      write(
        this.solved ? "All positions solved" : `Position ${this.position + 1} of ${positions.length}. X to win.`,
        0.14,
        2.3,
        0.3,
        { bold: true },
      );
      write("Drop from any side of the tray.", 0.14, 2.8, 0.24, { color: "#b8c0cd" });
      this.map(context);
    }).at(x, y + 2.8, back - 0.13, Math.PI);
    this.group.add(this.sign.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      { at: new Vector3(x, y + 3.4, z - 0.6), strength: 0.75 },
      { at: new Vector3(x, y + 3, back - 1.8), strength: 0.45 },
    );

    this.at = new Vector3(x, y + HIGH, z - HALF);
    this.things = [
      {
        id: "tray",
        at: this.at,
        reach: 1.9,
        label: () => {
          if (this.state !== "still" || host.walker.y > y + HIGH - 0.3) return;
          if (this.solved) return "Play again";
          return drop(this.board, this.side, this.lane) ? "Drop an X here" : undefined;
        },
        use: () => (this.solved ? this.again() : this.play()),
        other: { label: () => (this.state === "still" ? "About Downside" : ""), use: () => host.open("downside") },
      },
    ];
    this.lay();
  }

  /** The board from above, as seen by whoever comes from the road. They look south, so south is at the top. */
  private map(context: CanvasRenderingContext2D) {
    const [size, step] = [2.5, 0.8];
    context.save();
    context.translate(6.02, 1.7);
    context.fillStyle = "#5a2c14";
    context.beginPath();
    context.roundRect(-size / 2 - 0.08, -size / 2 - 0.08, size + 0.16, size + 0.16, 0.22);
    context.fill();
    this.board.forEach((mark, cell) => {
      const { x, z } = spotOf(cell).multiplyScalar(-step / CELL);
      context.fillStyle = "#ff7d26";
      context.beginPath();
      context.roundRect(x - 0.37, z - 0.37, 0.74, 0.74, 0.09);
      context.fill();
      if (mark) this.draw(context, mark, x, z, this.result?.line?.includes(cell) === true);
    });
    if (this.state === "still" && this.close && !this.solved && drop(this.board, this.side, this.lane)) {
      const along = (1 - this.lane) * step;
      const out = size / 2 + 0.24;
      const [x, z] = [
        [along, out],
        [-out, along],
        [along, -out],
        [out, along],
      ][this.side] as [number, number];
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.arc(x, z, 0.1, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  private draw(context: CanvasRenderingContext2D, mark: 1 | 2, x: number, z: number, won: boolean) {
    context.lineWidth = 0.17;
    context.lineCap = "round";
    context.strokeStyle = won ? "#fff1dc" : mark === 1 ? "#232327" : "#ffffff";
    context.beginPath();
    if (mark === 2) context.arc(x, z, 0.19, 0, Math.PI * 2);
    else
      for (const way of [-1, 1]) {
        context.moveTo(x - 0.18, z - 0.18 * way);
        context.lineTo(x + 0.18, z + 0.18 * way);
      }
    context.stroke();
  }

  /** Puts the marks where they are at the beginning. */
  private lay() {
    for (const { body } of this.pieces) this.tray.remove(body);
    this.pieces = [];
    this.board = positions[this.position] ?? [];
    this.board.forEach((mark, cell) => {
      if (mark) this.put(mark, cell, spotOf(cell));
    });
    this.state = "still";
    this.result = undefined;
    this.sign.write();
  }

  private put(mark: 1 | 2, cell: number, from: Vector3) {
    const { geometry, material } = this.shapes[mark];
    const body = new Group();
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.y = 0.16;
    body.add(mesh);
    body.position.copy(from);
    this.tray.add(body);
    this.pieces.push({ body, mark, cell, from: from.clone(), to: spotOf(cell) });
  }

  private again() {
    this.solved = false;
    this.position = 0;
    this.lay();
  }

  private play() {
    const result = drop(this.board, this.side, this.lane);
    if (!result) return;
    this.result = result;
    for (const piece of this.pieces) {
      const slide = result.slides.find(([from]) => from === piece.cell);
      piece.from.copy(piece.body.position);
      piece.cell = slide?.[1] ?? piece.cell;
      piece.to.copy(spotOf(piece.cell));
    }
    this.put(1, result.rest, edgeOf(this.side, this.lane));
    this.state = "falls";
    this.time = 0;
    this.landed = false;
    this.host.act("press");
    this.host.sound?.tick(true);
  }

  private land(result: Drop) {
    const { host } = this;
    host.sound?.clack(1.2);
    this.board = result.board;
    this.sign.write();
    if (!result.line) return host.say(lines.missed);
    host.sound?.mend();
    for (const { body, cell } of this.pieces)
      if (result.line.includes(cell))
        for (const mesh of body.children) if (mesh instanceof Mesh) mesh.material = this.bright;
    if (this.position < positions.length - 1) return host.say(lines.next);
    host.act("cheer");
    host.say(lines.done);
    host.note("downside", "At Downside, you solved all three positions.");
  }

  /** Which side somebody stands at, and which lane is nearest to them. */
  private aim() {
    const { walker } = this.host;
    const { x, z } = spots.downside;
    const [u, v] = [walker.x - x, walker.z - z];
    this.side = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : v > 0 ? 2 : 0;
    const along = this.side % 2 ? v : u;
    this.lane = Math.max(0, Math.min(WIDE - 1, Math.round(along / CELL + (WIDE - 1) / 2)));
    const edge = edgeOf(this.side, this.lane);
    this.at.set(x + edge.x * 0.86, this.at.y, z + edge.z * 0.86);
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    const { tray, next, host } = this;
    this.time += delta;
    const { walker } = host;
    const { x, z } = spots.downside;
    if (this.state === "still") {
      const before = [this.side, this.lane, this.close].join();
      this.close = Math.hypot(walker.x - x, walker.z - z) < HALF + 2.4;
      this.aim();
      if (before !== [this.side, this.lane, this.close].join()) this.sign.write();
    }
    next.visible = this.state === "still" && !this.solved && this.close && !!drop(this.board, this.side, this.lane);
    if (next.visible) {
      const edge = edgeOf(this.side, this.lane);
      next.position.x += (edge.x - next.position.x) * Math.min(1, delta * 14);
      next.position.z += (edge.z - next.position.z) * Math.min(1, delta * 14);
      next.position.y = 0.34 + (host.calm ? 0 : Math.sin(this.time * 2.6) * 0.05);
    }

    // It tips away from whoever drops, and stays until everything has come to rest.
    const falls = this.state === "falls";
    const lean = falls ? TIPS : 0;
    const [pitch, roll] = [
      this.side === 0 ? lean : this.side === 2 ? -lean : 0,
      this.side === 1 ? lean : this.side === 3 ? -lean : 0,
    ];
    const ease = Math.min(1, delta * (falls ? 11 : 6));
    tray.rotation.x += (pitch - tray.rotation.x) * ease;
    tray.rotation.z += (roll - tray.rotation.z) * ease;

    if (falls && this.result) {
      const along = Math.max(0, Math.min(1, (this.time - TIP * 0.55) / SLIDE));
      for (const { body, from, to } of this.pieces) body.position.lerpVectors(from, to, along * along);
      if (along === 1 && !this.landed) {
        this.landed = true;
        this.land(this.result);
      }
      if (this.time > TIP + SLIDE + 0.2) {
        this.state = "after";
        this.time = 0;
      }
    } else if (this.state === "after" && this.time > (this.result?.line ? 2.4 : 1.7)) {
      if (this.result?.line) {
        if (this.position < positions.length - 1) this.position += 1;
        else this.solved = true;
      }
      if (this.solved) {
        this.state = "still";
        this.sign.write();
      } else this.lay();
    }
  }
}
