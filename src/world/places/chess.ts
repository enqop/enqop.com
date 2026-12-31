import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Man, type Move, mate, type Piece, position, tries } from "@/content/yard";
import { createGlow, type Kit, loose, type Materials } from "../kit";
import type { Host, Thing } from "../thing";
import type { Solid } from "../walker";

/** Width of one square, in meters. */
const SQUARE = 0.98;

const turned = (outline: readonly (readonly [number, number])[]) =>
  new LatheGeometry(
    outline.map(([x, y]) => new Vector2(x, y)),
    24,
  );
const foot = [
  [0.001, 0],
  [0.3, 0],
  [0.3, 0.07],
  [0.24, 0.13],
] as const;

function carve(piece: Piece): BufferGeometry {
  const parts: BufferGeometry[] = [];
  if (piece === "pawn") {
    parts.push(turned([...foot, [0.12, 0.3], [0.1, 0.52], [0.17, 0.56], [0.09, 0.6], [0.001, 0.6]]));
    parts.push(new SphereGeometry(0.15, 20, 14).translate(0, 0.72, 0));
  } else if (piece === "rook") {
    parts.push(turned([...foot, [0.17, 0.32], [0.15, 0.72], [0.23, 0.8], [0.23, 0.95], [0.001, 0.95]]));
    for (let i = 0; i < 6; i++) {
      const turn = (i / 6) * Math.PI * 2;
      parts.push(new BoxGeometry(0.13, 0.13, 0.08).translate(0, 1, 0.19).rotateY(turn));
    }
  } else if (piece === "knight") {
    parts.push(turned([...foot, [0.15, 0.24], [0.13, 0.4], [0.001, 0.42]]));
    // A neck, a long face, and two ears.
    parts.push(new CylinderGeometry(0.12, 0.19, 0.55, 14).rotateX(0.28).translate(0, 0.62, 0.03));
    parts.push(new BoxGeometry(0.17, 0.2, 0.44).rotateX(0.42).translate(0, 0.86, -0.14));
    for (const side of [-1, 1])
      parts.push(new CylinderGeometry(0.001, 0.045, 0.16, 8).translate(side * 0.055, 1.05, 0.04));
  } else {
    const tall = piece === "king" ? 0.1 : 0;
    parts.push(
      turned([...foot, [0.13, 0.36], [0.1, 0.86 + tall], [0.2, 0.92 + tall], [0.12, 0.97 + tall], [0.2, 1.2 + tall]]),
    );
    parts.push(new SphereGeometry(piece === "king" ? 0.14 : 0.18, 18, 12).scale(1, 0.5, 1).translate(0, 1.2 + tall, 0));
    if (piece === "king") {
      parts.push(new BoxGeometry(0.055, 0.26, 0.055).translate(0, 1.5, 0));
      parts.push(new BoxGeometry(0.18, 0.055, 0.055).translate(0, 1.52, 0));
    } else parts.push(new SphereGeometry(0.06, 12, 8).translate(0, 1.33, 0));
  }
  return mergeGeometries(
    parts.map((part) => {
      const flat = loose(part);
      flat.deleteAttribute("uv");
      return flat;
    }),
  );
}

interface Standing extends Man {
  mesh: Mesh;
  solid: Solid;
  home: string;
}

/** A board to walk on. White to move, and mate in two. */
export class Chess {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  readonly things: Thing[];
  private readonly host: Host;
  private readonly men: Standing[];
  private readonly rings = new Map<string, Mesh>();
  private readonly corner: Vector3;
  private state: "first" | "moving" | "second" | "done" = "first";
  private plan: { left: number; act: () => void }[] = [];
  private slides: { man: Standing; from: Vector3; to: Vector3; time: number }[] = [];
  private fallen: { man: Standing; time: number }[] = [];

  constructor(host: Host, x: number, y: number, z: number, kit: Kit, { pale, dark, wood }: Materials) {
    this.host = host;
    this.corner = new Vector3(x - 3.5 * SQUARE, y + 0.12, z + 3.5 * SQUARE);
    kit.box([SQUARE * 8 + 0.5, 0.2, SQUARE * 8 + 0.5], wood, x, y - 0.1, z, 0, 0.05);
    this.solids.push({ x, z, wide: SQUARE * 4 + 0.25, deep: SQUARE * 4 + 0.25, bottom: y - 1, top: y + 0.12 });
    for (let file = 0; file < 8; file++)
      for (let rank = 0; rank < 8; rank++) {
        const at = this.place(`${"abcdefgh"[file]}${rank + 1}`);
        kit.box([SQUARE - 0.015, 0.06, SQUARE - 0.015], (file + rank) % 2 ? pale : dark, at.x, y + 0.06, at.z, 0, 0.01);
      }
    const shapes = new Map<Piece, BufferGeometry>();
    const white: Material = pale;
    const black = pale.clone();
    black.onBeforeCompile = pale.onBeforeCompile;
    black.customProgramCacheKey = pale.customProgramCacheKey;
    black.color.setHex(0x2a2430);
    this.men = position.map((man) => {
      const shape = shapes.get(man.piece) ?? carve(man.piece);
      shapes.set(man.piece, shape);
      const mesh = new Mesh(shape, man.white ? white : black);
      const at = this.place(man.on);
      mesh.position.copy(at);
      mesh.rotation.y = man.white ? 0 : Math.PI;
      mesh.scale.setScalar(man.piece === "pawn" ? 1.08 : 1.24);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      const solid = { x: at.x, z: at.z, wide: 0.24, deep: 0, round: true, bottom: at.y, top: at.y + 1.1, gone: false };
      this.solids.push(solid);
      return { ...man, mesh, solid, home: man.on };
    });
    const lit = createGlow(host.shared, 0xffc56a, 1.3);
    for (const { to } of tries) {
      const ring = new Mesh(new RingGeometry(0.33, 0.39, 40).rotateX(-Math.PI / 2), lit);
      ring.position.copy(this.place(to)).setY(y + 0.135);
      this.group.add(ring);
      this.rings.set(to, ring);
    }
    this.things = [...tries.map(({ to }) => to)].map((square) => ({
      id: `chess-${square}`,
      at: this.place(square).setY(y + 1),
      reach: 0.95,
      label: () => this.move(square)?.name,
      use: () => {
        const move = this.move(square);
        if (move) this.play(move);
      },
    }));
  }

  private move(square: string): Move | undefined {
    if (this.state === "first") return tries.find(({ to }) => to === square);
    if (this.state === "second" && mate.to === square) return mate;
    return undefined;
  }

  private place(square: string) {
    const [file, rank] = ["abcdefgh".indexOf(square[0] ?? "a"), Number(square[1]) - 1];
    return new Vector3(this.corner.x + file * SQUARE, this.corner.y, this.corner.z - rank * SQUARE);
  }

  private slide(from: string, to: string) {
    const man = this.men.find(({ on, solid }) => on === from && !solid.gone);
    const taken = this.men.find(({ on, solid }) => on === to && !solid.gone);
    if (!man) return;
    this.slides.push({ man, from: man.mesh.position.clone(), to: this.place(to), time: 0 });
    man.on = to;
    if (!taken) return;
    taken.solid.gone = true;
    this.later(0.45, () => this.fall(taken));
  }

  private fall(man: Standing) {
    this.fallen.push({ man, time: 0 });
    this.host.sound?.crack();
  }

  private later(left: number, act: () => void) {
    this.plan.push({ left, act });
  }

  private play(move: Move) {
    const { host } = this;
    const won = this.state === "second";
    this.state = "moving";
    host.act("point");
    // Whoever stands on the square makes room for the piece.
    const { walker } = host;
    walker.launch(7.4);
    this.slide(move.from, move.to);
    host.sound?.clack(0.9);
    if (won) {
      this.later(0.9, () => {
        this.state = "done";
        const king = this.men.find(({ piece, white }) => piece === "king" && !white);
        if (king) this.fall(king);
        host.sound?.pass();
        host.act("cheer");
        host.say(move.said);
        host.note("chess", "You gave a queen away, because you had seen one move further.");
        host.find("chess");
      });
      this.later(24, () => this.reset());
      return;
    }
    this.later(1.1, () => {
      if (move.answer) this.slide(move.answer.from, move.answer.to);
      host.sound?.clack(1.2);
      host.say(move.said);
      if (move === tries[0]) this.state = "second";
      else this.later(3.4, () => this.reset());
    });
  }

  private reset() {
    this.slides = [];
    this.fallen = [];
    for (const man of this.men) {
      man.on = man.home;
      man.solid.gone = false;
      man.mesh.visible = true;
      man.mesh.rotation.z = 0;
      man.mesh.position.copy(this.place(man.home));
      this.follow(man);
    }
    this.state = "first";
  }

  private follow({ mesh, solid }: Standing) {
    Object.assign(solid, { x: mesh.position.x, z: mesh.position.z });
  }

  update(delta: number, time: number) {
    const due = this.plan.filter((plan) => {
      plan.left -= delta;
      return plan.left <= 0;
    });
    this.plan = this.plan.filter(({ left }) => left > 0);
    for (const { act } of due) act();
    for (const slide of this.slides) {
      slide.time += delta;
      const share = Math.min(1, slide.time / 0.55);
      const soft = share * share * (3 - 2 * share);
      slide.man.mesh.position.lerpVectors(slide.from, slide.to, soft);
      // A knight jumps, and everybody else stays on the floor.
      if (slide.man.piece === "knight") slide.man.mesh.position.y += Math.sin(share * Math.PI) * 1.5;
      this.follow(slide.man);
    }
    this.slides = this.slides.filter(({ time }) => time < 0.55);
    for (const fall of this.fallen) {
      fall.time += delta;
      fall.man.mesh.rotation.z = Math.min(1.52, fall.time * fall.time * 7);
      if (fall.man.piece !== "king" && fall.time > 1.3) fall.man.mesh.visible = false;
    }
    for (const [square, ring] of this.rings) {
      ring.visible = this.move(square) !== undefined;
      ring.scale.setScalar(1 + Math.sin(time * 3) * 0.07);
    }
  }
}
