import { Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { domino as lines } from "@/content/arcade";
import { skin } from "../air";
import { Sparks } from "../sparks";
import type { Host, Thing } from "../thing";
import type { Solid } from "../walker";

const COUNT = 12;
const FIRST = 0.08;
/** A domino can push over one that is half as big again. It really can. */
const GROWS = 1.5;
const COLORS = [0xe8e2d4, 0xff7a45, 0xffd24a, 0x5ee0c0, 0x6fd3ff, 0xd79bff];

interface Stone {
  hinge: Group;
  solid: Solid;
  tall: number;
  thick: number;
  /** Room to the next one. */
  gap: number;
  turn: number;
  speed: number;
}

/** A row of dominoes that starts with one as tall as a thumb. They fall south. */
export class Dominoes {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  readonly thing: Thing;
  private readonly host: Host;
  private readonly stones: Stone[];
  private readonly dust: Sparks;
  private state: "stand" | "fall" | "down" | "rise" = "stand";
  private time = 0;

  constructor(host: Host, x: number, y: number, z: number) {
    this.host = host;
    let at = z;
    this.stones = Array.from({ length: COUNT }, (_, index) => {
      const tall = FIRST * GROWS ** index;
      const [wide, thick] = [tall * 0.52, tall * 0.15];
      const color = COLORS[index % COLORS.length] ?? 0xffffff;
      const mesh = new Mesh(
        new RoundedBoxGeometry(wide, tall, thick, 2, thick * 0.18),
        skin(
          new MeshStandardMaterial({ color, roughness: 0.42, emissive: color, emissiveIntensity: 0.07 }),
          host.shared,
        ),
      );
      mesh.position.set(0, tall / 2, -thick / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      const hinge = new Group();
      // It turns around the edge at the bottom that is in front.
      hinge.position.set(x, y, at + thick);
      hinge.add(mesh);
      this.group.add(hinge);
      const solid = {
        x,
        z: at + thick / 2,
        wide: wide / 2,
        deep: thick / 2,
        bottom: y - 1,
        top: y + tall,
        gone: false,
      };
      if (tall > 0.5) this.solids.push(solid);
      const gap = tall * 0.5;
      at += thick + gap;
      return { hinge, solid, tall, thick, gap, turn: 0, speed: 0 };
    });
    this.dust = new Sparks(host.shared);
    this.group.add(this.dust.points);
    this.thing = {
      id: "domino",
      at: new Vector3(x, y + 0.8, z - 0.5),
      reach: 1.7,
      label: () =>
        this.state === "stand" ? "Push the smallest one" : this.state === "down" ? "Stand them up again" : undefined,
      use: () => this.press(),
    };
  }

  private press() {
    const { host, state } = this;
    host.act("press");
    this.time = 0;
    if (state === "down") {
      this.state = "rise";
      host.sound?.sweep();
      return;
    }
    this.state = "fall";
    const [first] = this.stones;
    if (first) first.speed = 3;
    host.sound?.clack(0.05);
    host.say(lines.start);
  }

  update(delta: number) {
    this.dust.update(delta);
    if (this.state === "stand" || this.state === "down") return;
    this.time += delta;
    const { stones, host } = this;
    if (this.state === "rise") {
      const share = Math.min(1, this.time / 1.8);
      for (const [index, stone] of stones.entries()) {
        const own = Math.max(0, Math.min(1, share * 2 - (1 - index / COUNT)));
        stone.turn *= 1 - own ** 2;
        stone.hinge.rotation.x = stone.turn;
      }
      if (share < 1) return;
      for (const stone of stones) {
        stone.turn = stone.speed = stone.hinge.rotation.x = 0;
        stone.solid.gone = false;
      }
      this.state = "stand";
      return;
    }
    for (const [index, stone] of stones.entries()) {
      if (stone.speed <= 0) continue;
      const next = stones[index + 1];
      // A tall one takes its time. This is the sum for a plank that tips over its edge.
      stone.speed += ((1.5 * 9.8) / stone.tall) * Math.sin(stone.turn + 0.02) * delta;
      stone.turn += stone.speed * delta;
      const touch = Math.asin(Math.min(1, stone.gap / stone.tall));
      if (next && stone.turn >= touch && next.speed <= 0 && next.turn === 0) {
        next.speed = 0.75 / Math.sqrt(next.tall);
        next.solid.gone = true;
        host.sound?.clack(next.tall);
      }
      stone.solid.gone = true;
      // It comes to lie on the foot of the next one.
      const rest = next ? Math.max(touch, Math.min(1.34, touch + next.turn * 0.8)) : Math.PI / 2;
      if (stone.turn >= rest) {
        stone.turn = rest;
        if (!next) this.end(stone);
        else stone.speed = Math.min(stone.speed, 2.2);
      }
      stone.hinge.rotation.x = stone.turn;
    }
  }

  private end({ hinge, tall }: Stone) {
    const { host, stones } = this;
    for (const stone of stones) stone.speed = 0;
    this.state = "down";
    host.sound?.topple();
    this.dust.at(hinge.position.x, hinge.position.y + 0.1, hinge.position.z + tall * 0.7, 0.8);
    // Whoever is close feels it.
    const { walker } = host;
    if (walker.grounded && Math.hypot(walker.x - hinge.position.x, walker.z - hinge.position.z) < 16)
      walker.launch(5.5);
    host.act("cheer");
    host.say(lines.end);
    host.note("domino", "You pushed something as tall as a thumb, and waited for what comes after it.");
    host.find("dominoes");
  }
}
