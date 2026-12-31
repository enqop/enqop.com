import { Group, Mesh, type MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";
import { factoryWords, floors, type Order, orders } from "@/content/orders";
import { createGlow, type Kit, type Materials, type Pen, Sign } from "../kit";
import type { Host, Thing } from "../thing";
import { Aurora } from "../works/aurora";
import { Lanterns } from "../works/lanterns";
import { Wheel } from "../works/wheel";
import type { Work } from "../works/work";
import type { Tower } from "./tower";

const KEY = "valley:built";
const [WIDE, HIGH] = [11.4, 5];
const INK = "#e9ecf2";
const QUIET = "#9aa5b5";
const [BLUE, GREEN, RED, AMBER] = ["#8fd8ff", "#8fe3ba", "#ff9d90", "#ffc27a"];

const load = (): string[] => {
  try {
    const built: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(built) ? built.map(String) : [];
  } catch {
    return [];
  }
};

/** The desk of the Software Factory. Somebody orders something, and sees every step until it is live. */
export class Orders {
  readonly group = new Group();
  readonly things: Thing[];
  private readonly host: Host;
  private readonly tower: Tower;
  private readonly board: Sign;
  private readonly works: Record<Order["id"], Work>;
  private readonly built = new Set<string>(load());
  /** The order that the desk shows. */
  private pick = 0;
  /** The one that is being built. */
  private now: Order | undefined;
  private step = 0;
  private time = 0;
  private shown = 0;
  private told = false;
  private lines: string[] = [];
  private readonly lamp: MeshBasicMaterial;

  constructor(host: Host, tower: Tower, y: number, kit: Kit, { iron, dark }: Materials) {
    this.host = host;
    this.tower = tower;
    const { shared } = host;
    this.works = { wheel: new Wheel(host), lanterns: new Lanterns(host), aurora: new Aurora(host) };
    for (const { id } of orders) {
      this.group.add(this.works[id].group);
      if (this.built.has(id)) this.works[id].finish();
    }
    // The board is a gate at the end of the bridge. Whoever comes over walks under it.
    this.board = new Sign(shared, WIDE, HIGH, (pen) => this.draw(pen), { clear: false, density: 150 });
    this.board.at(0, y + 6.2, 10.7);
    kit.box([WIDE + 0.4, HIGH + 0.4, 0.3], dark, 0, y + 3.5, 10.5, 0, 0.12);
    for (const side of [-1, 1]) kit.block([0.42, 9.2, 0.42], iron, side * 5.9, y - 0.6, 10.5);
    // The desk stands to the right of the way.
    const desk = new Vector3(3.6, y, 13.4);
    kit.block([1.9, 1.15, 0.8], dark, desk.x, y - 0.2, desk.z, -0.35, 0.08);
    const screen = new Sign(shared, 1.7, 0.95, ({ context, width, height, write }) => {
      context.fillStyle = "#06080b";
      context.fillRect(0, 0, width, height);
      write("New order", 0.14, 0.12, 0.15, { color: QUIET });
      write(orders[this.pick]?.name ?? "", 0.14, 0.36, 0.2, { bold: true });
      write(this.now ? "In progress" : "Ready", 0.14, 0.68, 0.13, { color: this.now ? AMBER : GREEN });
    });
    screen.at(desk.x - 0.05, y + 1.32, desk.z + 0.12, -0.35, -0.6);
    this.desk = screen;
    this.lamp = createGlow(shared, 0x8fd8ff, 1.6);
    const lamp = new Mesh(new PlaneGeometry(1.7, 0.03), this.lamp);
    lamp.position.set(desk.x + 0.13, y + 0.85, desk.z + 0.42);
    lamp.rotation.y = -0.35;
    this.group.add(this.board.mesh, screen.mesh, lamp);

    const waits = () => this.now?.steps[this.step]?.lasts === 0;
    this.things = [
      {
        id: "order",
        at: new Vector3(2.4, y + 1, 15),
        reach: 4.6,
        label: () => {
          if (waits()) return "Approve it";
          if (this.now) return undefined;
          const order = orders[this.pick];
          return order && `Order: ${order.name}`;
        },
        detail: () => {
          const order = this.now ?? orders[this.pick];
          if (waits()) return "Release the northern lights to the whole valley. This can’t be rolled back.";
          return this.now ? undefined : order?.ask;
        },
        use: () => (waits() ? this.advance() : this.begin()),
        other: {
          label: () => (waits() ? "Not today" : this.now ? "" : "Something else"),
          use: () => {
            if (waits()) return this.decline();
            if (this.now) return;
            this.pick = (this.pick + 1) % orders.length;
            host.sound?.tap();
            this.desk.write();
            if (!this.now) this.board.write();
          },
        },
      },
    ];
  }

  private readonly desk: Sign;

  private begin() {
    const order = orders[this.pick];
    if (!order || this.now) return;
    this.host.act("press");
    this.host.sound?.ask();
    this.now = order;
    this.step = 0;
    this.time = this.shown = 0;
    this.lines = [];
    if (!this.told) this.host.say(factoryWords.first);
    this.told = true;
    this.redraw();
  }

  private redraw() {
    this.board.write();
    this.desk.write();
    const step = this.now?.steps[this.step];
    this.tower.focus(step && floors.findIndex(({ id }) => id === step.floor), step?.fails);
  }

  private decline() {
    this.now = undefined;
    this.host.sound?.tick(false);
    this.host.say(factoryWords.declined);
    this.redraw();
  }

  private advance() {
    const { now, host } = this;
    if (!now) return;
    this.step++;
    this.time = this.shown = 0;
    const step = now.steps[this.step];
    if (step) {
      host.sound?.tap();
      this.redraw();
      return;
    }
    this.built.add(now.id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...this.built]));
    } catch {}
    host.sound?.pass();
    host.act("cheer");
    host.say(...now.live);
    host.note("order", `At the Software Factory, you took ${now.name.toLowerCase()} from order to release.`);
    this.now = undefined;
    this.pick = Math.max(
      0,
      orders.findIndex(({ id }) => !this.built.has(id)),
    );
    this.redraw();
  }

  private draw({ context, width, height, write }: Pen) {
    const { now, step, lines } = this;
    context.fillStyle = "#07090d";
    context.fillRect(0, 0, width, height);
    write("Software Factory", 0.45, 0.24, 0.42, { bold: true });
    context.textAlign = "right";
    write("Simulation of a project in development", width - 0.45, 0.34, 0.2, { color: QUIET, wide: 8 });
    context.textAlign = "left";
    const order = now ?? orders[this.pick];
    write(
      now ? now.ask : "From order to release, with independent verification. Place one at the desk.",
      0.45,
      0.86,
      0.25,
      {
        color: now ? INK : QUIET,
        wide: 10.4,
      },
    );
    const active = now?.steps[step];
    const at = active ? floors.findIndex(({ id }) => id === active.floor) : -1;
    const failed = now?.steps.slice(0, step).some(({ fails }) => fails);
    const furthest = now
      ? Math.max(...now.steps.slice(0, step + 1).map(({ floor }) => floors.findIndex(({ id }) => id === floor)))
      : -1;
    const room = (width - 0.9) / floors.length;
    for (const [index, { name, task }] of floors.entries()) {
      const x = 0.45 + index * room;
      const done = now && index < furthest && index !== at;
      const tone = index === at ? (active?.fails ? RED : active?.lasts === 0 ? AMBER : BLUE) : done ? GREEN : "#2b3340";
      context.fillStyle = tone;
      context.beginPath();
      context.roundRect(x, 1.62, room - 0.14, 0.09, 0.045);
      context.fill();
      write(name, x, 1.82, 0.25, { bold: true, color: index === at || done || !now ? INK : QUIET });
      write(task, x, 2.18, 0.155, { color: QUIET, wide: room - 0.3 });
    }
    if (!order) return;
    write("Done means", 0.45, 2.85, 0.18, { color: QUIET });
    const proven = now ? step >= now.steps.length - 1 : false;
    order.done.forEach((text, index) => {
      const y = 3.2 + index * 0.42;
      context.beginPath();
      context.arc(0.56, y + 0.15, 0.075, 0, 7);
      context.fillStyle = proven ? GREEN : "#2b3340";
      context.fill();
      write(text, 0.8, y, 0.22, { color: proven ? INK : QUIET, wide: 3.6 });
    });
    if (failed) write("Sent back once", 0.45, 4.5, 0.18, { color: RED });
    write("What they write", 4.9, 2.85, 0.18, { color: QUIET });
    if (!now) {
      write("No active orders.", 4.9, 3.2, 0.2, { color: QUIET });
      return;
    }
    lines.slice(-4).forEach((line, index, all) => {
      const [who = "", ...what] = line.split(" ");
      const y = 3.18 + index * 0.4;
      write(who, 4.9, y, 0.18, { mono: true, color: QUIET });
      write(what.join(" "), 6, y, 0.2, { color: index === all.length - 1 ? INK : QUIET, wide: 5.1 });
    });
  }

  update(delta: number) {
    const { now, works } = this;
    for (const { id } of orders) if (this.built.has(id) && now?.id !== id) works[id].update(delta, "live", 1);
    this.lamp.color
      .setRGB(0.5, 1.2, 1.7)
      .multiplyScalar(now ? 1 : 0.7 + 0.4 * Math.sin(this.host.shared.time.value * 3));
    if (!now) return;
    const step = now.steps[this.step];
    if (!step) return;
    this.time += delta;
    const share = step.lasts ? Math.min(1, this.time / step.lasts) : 1;
    const due = Math.min(step.log.length, Math.floor(share * step.log.length * 1.15) + 1);
    if (this.shown < due) {
      const line = step.log[this.shown++];
      if (line) this.lines.push(line);
      this.host.sound?.tap();
      this.board.write();
    }
    works[now.id].update(delta, step.act, share);
    if (step.lasts && this.time >= step.lasts) this.advance();
  }
}
