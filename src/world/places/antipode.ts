import { CylinderGeometry, Group, Mesh, TorusGeometry, Vector3 } from "three";
import type { Answer } from "@/scene/globe";
import { Planet } from "@/scene/planet";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";

const RADIUS = 8;
const HIGH = 14.5;

/** The visitor's side of the planet, as well as the clock of their computer knows it. */
const here = () => {
  const lon = Math.max(-179, Math.min(179, (-new Date().getTimezoneOffset() / 60) * 15));
  return { name: "you", lat: 38, lon };
};

/** Antipode's planet over the hill in the north. It can be seen from everywhere, like a second moon. */
export class Antipode implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  readonly planet: Planet;
  private readonly host: Host;
  private readonly board: Sign;
  private last: Answer | undefined;
  private far = 0;
  private asked = false;

  constructor(host: Host, { stone, iron, brass, dark }: Materials) {
    this.host = host;
    const { x, y, z } = spots.antipode;
    this.planet = new Planet(host.palette, RADIUS);
    this.planet.group.position.set(x, y + HIGH, z);
    this.planet.onAnswer = (answer) => {
      if (answer.from.name === "you") this.last = answer;
    };
    this.group.add(this.planet.group);

    const kit = new Kit();
    for (const [radius, top] of [
      [10.5, 0.24],
      [9.4, 0.48],
    ] as const) {
      kit.add(new CylinderGeometry(radius, radius + 0.15, 1.4, 64), stone, x, y + top - 0.7, z);
      kit.solids.push({ x, z, wide: radius, deep: 0, round: true, bottom: y - 2, top: y + top });
    }
    const lit = createGlow(host.shared, 0x7cc4ff, 0.9);
    const ring = new Mesh(new TorusGeometry(8.7, 0.025, 6, 120).rotateX(Math.PI / 2), lit);
    ring.position.set(x, y + 0.5, z);
    this.group.add(ring);
    // Ribs that look as if they held the planet, and don't touch it.
    for (let i = 0; i < 5; i++) {
      // None in the south, where people come from.
      const turn = (i / 5) * Math.PI * 2 + Math.PI / 2;
      const rib = new TorusGeometry(10.6, 0.13, 8, 26, 1.02).rotateZ(-0.62).translate(0, 5.6, 0);
      kit.add(rib, iron, x, y + 0.4, z, turn);
      const [px, pz] = [x + Math.cos(turn) * 8.75, z - Math.sin(turn) * 8.75];
      kit.block([0.7, 1, 0.7], dark, px, y + 0.4, pz, turn);
    }
    const desk = { x: x + 0.4, z: z + 6.2 };
    kit.block([1.5, 1, 0.55], iron, desk.x, y + 0.48, desk.z);
    kit.box([1.6, 0.05, 0.62], brass, desk.x, y + 1.48, desk.z);
    this.board = new Sign(
      host.shared,
      3.8,
      1.7,
      ({ context, width, height, write }) => {
        const { nearby } = this.planet;
        context.fillStyle = "#07090c";
        context.fillRect(0, 0, width, height);
        context.fillStyle = nearby ? "#6fb7ff" : "#ff8a4a";
        context.fillRect(0, 0, 0.05, height);
        write("Antipode", 0.22, 0.12, 0.26, { bold: true });
        write(nearby ? "The nearest copy answers" : "One place answers everybody", 0.22, 0.46, 0.14, {
          color: "#b9c4d4",
        });
        const answer = this.last;
        write(answer ? `${Math.round(answer.ms)} ms` : "…", 0.22, 0.72, 0.44, { bold: true });
        write(
          answer ? `from your side of the planet to ${answer.to.name}` : "Ask from your side of the planet",
          0.22,
          1.24,
          0.125,
          { color: "#8d97a8" },
        );
      },
      { clear: false, density: 170 },
    );
    this.board.at(x + 3.9, y + 1.75, z + 5.6, 0.5);
    for (const side of [-1, 1])
      kit.box(
        [0.09, 2.4, 0.09],
        iron,
        x + 3.9 + Math.cos(0.5) * side * 1.95,
        y + 0.3,
        z + 5.6 - Math.sin(0.5) * side * 1.95,
        0.5,
      );
    this.group.add(this.board.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      { at: new Vector3(x, y + 5, z + 3), strength: 0.5 },
      { at: new Vector3(x + 2, y + 3, z + 7), strength: 0.4 },
    );

    this.things = [
      {
        id: "answers",
        at: new Vector3(desk.x, y + 1.4, desk.z),
        reach: 2.6,
        label: () =>
          !this.asked
            ? "Ask for a page from here"
            : this.planet.nearby
              ? "Let one place answer everybody"
              : "Let the nearest copy answer",
        use: () => this.press(),
      },
    ];
  }

  /** The first press asks, and every one after it moves the answers. */
  press() {
    const { planet, host } = this;
    if (this.asked) {
      planet.nearby = !planet.nearby;
      planet.clear();
    }
    planet.ask(here());
    const ms = Math.round(this.last?.ms ?? 0);
    host.sound?.ask();
    if (!this.asked) {
      this.asked = true;
      this.far = ms;
      host.say(
        `${ms} milliseconds until the page was here. The only copy is in Chile, and light doesn’t hurry for anybody.`,
      );
    } else if (planet.nearby) {
      host.note(
        "asked",
        `You brought an answer from ${this.far} milliseconds down to ${ms}, for somebody on the other side.`,
      );
      host.say(`${ms} milliseconds. The same page, from a copy near you. Everybody up there just got it too.`);
    }
    this.board.write();
  }

  update(delta: number, near: boolean) {
    const { planet } = this;
    planet.group.rotation.y += delta * 0.035;
    planet.day.value = this.host.shared.bright.value;
    planet.update(delta, this.pixels, near ? 1 : 0.55);
  }

  /** Height of the drawing in pixels. */
  pixels = 800;
}
