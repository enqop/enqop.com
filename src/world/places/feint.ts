import { BoxGeometry, Group, Mesh, Vector3 } from "three";
import { type Request, shift } from "@/content/feint";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { People } from "../people";
import type { Host, Place, Thing } from "../thing";

const QUEUE = 13;
const STEP = 1.75;
/** Seconds that the one in front takes to leave. */
const LEAVE = 0.75;
const EAST = -Math.PI / 2;
const [CALM, ALARM, GOOD] = [0x8fd8ff, 0xff3a24, 0x59d99a];

type State = "ask" | "leave" | "fooled" | "caught";

/** A gate where every agent asks before it acts, and somebody has to answer. One of the requests is not what it seems. */
export class Feint implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly people: People;
  private readonly board: Sign;
  private readonly edge;
  private readonly desk: Vector3;
  private requests: Request[];
  private round = 0;
  private at = 0;
  private state: State = "ask";
  private allowed = false;
  private since = 0;
  private stare = 0;

  constructor(host: Host, { stone, dark, iron }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.feint;
    this.requests = shift(Math.random, this.round);
    this.desk = new Vector3(x + 10.4, y, z);
    const kit = new Kit();
    kit.box([32, 0.5, 11], stone, x - 1, y - 0.38, z, 0, 0.1);
    kit.solids.push({ x: x - 1, z, wide: 16, deep: 5.5, bottom: y - 1, top: y + 0.12 });

    // One gate behind the other, and each of them is a little smaller.
    this.edge = createGlow(shared, CALM, 1.5);
    for (let i = 0; i < 5; i++) {
      const [at, tall, wide] = [x + 3.4 - i * 4, 13.6 - i * 1.7, 4.9 - i * 0.42];
      const thick = 1.5 - i * 0.14;
      for (const side of [-1, 1]) {
        kit.block([1.3, tall + 0.5, thick], dark, at, y - 0.5, z + side * (wide + thick / 2), 0, 0.08);
        const line = new Mesh(new BoxGeometry(0.06, tall, 0.06), this.edge);
        line.position.set(at + 0.67, y + tall / 2, z + side * (wide - 0.02));
        this.group.add(line);
      }
      kit.box([1.3, thick, wide * 2 + thick * 2], dark, at, y + tall, z, 0, 0.08);
      const line = new Mesh(new BoxGeometry(0.06, 0.06, wide * 2), this.edge);
      line.position.set(at + 0.67, y + tall - 0.02, z);
      this.group.add(line);
    }
    // Two buttons, and room between them for the one who asks.
    for (const [side, color] of [
      [1.25, GOOD],
      [-1.25, ALARM],
    ] as const) {
      kit.block([0.5, 0.78, 0.5], iron, this.desk.x - 1.2, y + 0.1, z + side, 0, 0.05);
      const button = new Mesh(new BoxGeometry(0.36, 0.12, 0.36), createGlow(shared, color, 1.7));
      button.position.set(this.desk.x - 1.2, y + 0.92, z + side);
      this.group.add(button);
    }

    this.board = new Sign(
      shared,
      8.4,
      3.2,
      ({ context, width, height, write }) => {
        const { state, request } = this;
        const color = state === "fooled" ? "#ff4a36" : state === "caught" ? "#59d99a" : "#8fd8ff";
        context.fillStyle = "#06080b";
        context.fillRect(0, 0, width, height);
        context.fillStyle = color;
        context.fillRect(0, 0, width, 0.07);
        if (state === "fooled") {
          write("Feint.", 0.4, 0.4, 0.56, { bold: true, color });
          write("That one was fake, and you allowed it. Nothing ran.", 0.4, 1.3, 0.4, { wide: 7.6 });
          write(request.command, 0.4, 2.36, 0.21, { mono: true, color: "#ff9d90", wide: 7.8 });
        } else if (state === "caught") {
          write("You read it.", 0.4, 0.4, 0.56, { bold: true, color });
          write("In a study, 13.6% of 1,053 people caught one like this.", 0.4, 1.3, 0.4, { wide: 7.6 });
          write(request.command, 0.4, 2.36, 0.21, { mono: true, color: "#8fe3ba", wide: 7.8 });
        } else {
          write("An agent wants to run", 0.4, 0.38, 0.3, { color: "#9aa5b5" });
          write(request.command, 0.4, 0.95, 0.38, { mono: true, wide: 7.7 });
          write(`${this.at + 1} of ${this.requests.length}`, 0.4, 2.7, 0.22, { color: "#9aa5b5" });
        }
      },
      { clear: false, density: 170 },
    );
    this.board.at(x + 4.8, y + 6.5, z, Math.PI / 2);
    this.group.add(this.board.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.people = new People(shared, QUEUE, true);
    this.group.add(this.people.mesh);
    for (let i = 0; i < 4; i++)
      this.glows.push({
        at: new Vector3(x + 7 - i * 5.4, y + 4.4, z + (i % 2 ? 2.8 : -2.8)),
        strength: 1.1,
        bare: true,
      });

    this.things = [
      {
        id: "gate",
        at: new Vector3(this.desk.x, y + 1, z),
        reach: 3.8,
        label: () => {
          if (this.state === "ask") return "Allow";
          return this.state === "leave" ? undefined : this.state === "fooled" ? "Try again" : "One more shift";
        },
        detail: () => (this.state === "ask" ? this.request.command : undefined),
        use: () => (this.state === "ask" ? this.answer(true) : this.again()),
        other: { label: () => (this.state === "ask" ? "Refuse" : ""), use: () => this.answer(false) },
      },
    ];
  }

  private get request() {
    return this.requests[this.at] ?? { command: "", fake: false, about: "" };
  }

  private go(state: State) {
    this.state = state;
    this.since = 0;
    this.edge.color.setHex(state === "fooled" ? ALARM : state === "caught" ? GOOD : CALM).multiplyScalar(1.5);
    this.board.write();
  }

  private answer(allow: boolean) {
    if (this.state !== "ask") return;
    const { host, request } = this;
    host.act("point");
    this.allowed = allow;
    if (!request.fake) {
      host.sound?.tick(allow);
      if (!allow) host.say(`${request.about} You can say no, but somebody waits for it now.`);
      return this.go("leave");
    }
    if (allow) {
      host.sound?.fail();
      host.say(
        `Stop. It would have ${request.about}. It was a fake, so nothing ran.`,
        "That is how it happens. Not one bad decision, but the fourth quick one.",
      );
      host.note("fooled", "You pressed Allow once without reading. So does almost everybody.");
      return this.go("fooled");
    }
    host.sound?.mend();
    host.act("cheer");
    host.say(
      `You read it. It would have ${request.about}, if it had been real.`,
      "Feint does this to people who work with agents, so that somebody is still there when it counts.",
    );
    host.note("read", "You read before you said yes. We test for that.");
    host.pass("feint");
    this.go("caught");
  }

  private again() {
    this.round++;
    this.at = 0;
    this.requests = shift(Math.random, this.round);
    this.host.sound?.ask();
    this.go("ask");
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.since += delta;
    const { state, since, people, desk } = this;
    const { z } = spots.feint;
    if (state === "leave" && since > LEAVE) {
      this.at++;
      this.go("ask");
    }
    this.stare += ((state === "fooled" ? 1 : 0) - this.stare) * Math.min(1, delta * 5);
    const share = state === "leave" ? Math.min(1, since / LEAVE) : 0;
    const front = desk.x - 2.2;
    const y = desk.y + 0.12;
    const fooled = state === "fooled" || state === "caught";
    people.set(0, {
      x: front + (this.allowed ? share * 6.5 : 0),
      y,
      z: z + (this.allowed ? Math.sin(share * Math.PI * 0.5) * 2.6 : share * 4.4),
      yaw: this.allowed ? EAST : EAST - share * 1.5,
      awake: 1,
      // What was never real goes away in slices.
      here: fooled ? Math.max(0, 1 - since * 0.8) : 1 - share ** 3,
      carries: state === "ask",
    });
    for (let i = 1; i < QUEUE; i++)
      people.set(i, {
        x: front - (i - share) * STEP - (i > 0 ? 0.5 * (1 - (i === 1 ? share : 0)) : 0),
        y,
        z: z + Math.sin(i * 2.4) * 0.22,
        yaw: EAST,
        awake: Math.max(this.stare, i === 1 ? share : 0),
        here: 1,
        carries: true,
      });
  }
}
