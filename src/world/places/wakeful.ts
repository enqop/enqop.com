import { CylinderGeometry, Group, Mesh, SphereGeometry, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildings } from "@/scene/buildings";
import { Shop } from "@/scene/shop";
import { BUYERS, type Health, ROOM, type Service, type State, System, services, WORKERS } from "@/scene/system";
import { createBody } from "../agents";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow, Lamps } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";

const SCALE = 2.2;

const tones: Record<State, string> = { well: "#8fe8bd", strained: "#ffc266", failing: "#ff8a7a" };

/** What every machine is there for, and how it is at the moment. */
const parts: Record<Service, { name: string; tell: (health: Health) => string }> = {
  edge: { name: "Edge", tell: () => `${BUYERS} buyers a second come in` },
  balancer: { name: "Load balancer", tell: () => "gives everybody a free server" },
  web: { name: "Web", tell: () => "five copies of the shop" },
  catalog: { name: "Catalog", tell: () => "knows what is on tonight" },
  cache: { name: "Cache", tell: () => "answers from memory" },
  database: { name: "Database", tell: () => "keeps seats and orders" },
  checkout: { name: "Checkout", tell: ({ busy }) => `${Math.round(busy * WORKERS)} of ${WORKERS} workers busy` },
  queue: { name: "Queue", tell: () => "holds whatever can wait" },
  worker: { name: "Worker", tell: () => "sends the tickets" },
  payments: { name: "Payments", tell: ({ payment }) => `${payment.toFixed(1)} seconds for each payment` },
};
/** The board remembers this many looks at the shop, four of them each second. */
const MEMORY = 240;

const knobShape = () =>
  mergeGeometries([new CylinderGeometry(0.02, 0.02, 0.3, 8), new SphereGeometry(0.07, 14, 10).translate(0, 0.17, 0)]);

/** The ticket shop from Wakeful, large enough to walk through. Every lamp in the valley hangs on it. */
export class Wakeful implements Place {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  readonly system = new System();
  /** Seconds since somebody broke it. */
  down = 0;
  private readonly host: Host;
  private readonly lamps: Lamps;
  private readonly shop: Shop;
  private readonly board: Sign;
  private broken = false;
  private next = 0;
  private readonly names: { sign: Sign; tell: (health: Health) => string; said: string }[];
  private readonly line: number[] = [];
  private told = false;

  constructor(host: Host, materials: Materials, lamps: Lamps) {
    this.host = host;
    this.lamps = lamps;
    const { x, y, z } = spots.wakeful;
    // Whoever stands in the line is as tall as the visitor.
    const person = createBody(false)
      .scale(1 / SCALE, 1 / SCALE, 1 / SCALE)
      .rotateY(-Math.PI / 2)
      .deleteAttribute("head");
    this.shop = new Shop(host.palette, person, host.shared, y);
    const { group } = this.shop;
    group.position.set(x, y + 0.02, z);
    group.scale.setScalar(SCALE);
    this.group.add(group);

    for (const service of services) {
      const { at, size } = buildings[service];
      const solid = { x: x + at[0] * SCALE, z: z + at[1] * SCALE, bottom: y, top: y + size[1] * SCALE };
      const [wide, deep] = [(size[0] * SCALE) / 2 + 0.05, (size[2] * SCALE) / 2 + 0.05];
      if (service === "edge") {
        for (const side of [-1, 1])
          this.solids.push({ ...solid, z: solid.z + (side * (size[2] - 0.9) * SCALE) / 2, wide, deep: 0.45 * SCALE });
        this.solids.push({ ...solid, wide, deep, bottom: solid.top - 0.5 * SCALE });
      } else this.solids.push({ ...solid, wide, deep, round: service === "database" });
    }

    const kit = new Kit();
    const { iron } = materials;
    const stand = { x: x - 25.2, z: z - 7.2 };
    const [wide, high] = [7.4, 4.1];
    this.board = new Sign(host.shared, wide, high, (pen) => this.draw(pen), { clear: false, density: 190 });
    const facing = Math.atan2(-1, 0.42);
    const [c, s] = [Math.cos(facing), -Math.sin(facing)];
    this.board.at(stand.x, y + 2.75, stand.z, facing);
    kit.box(
      [wide + 0.18, high + 0.18, 0.16],
      iron,
      stand.x - Math.sin(facing) * 0.1,
      y + 0.61,
      stand.z - Math.cos(facing) * 0.1,
      facing,
      0.06,
    );
    for (const side of [-1, 1])
      kit.box(
        [0.9, 0.7, 0.7],
        materials.dark,
        stand.x + c * side * 2.5,
        y - 0.06,
        stand.z + s * side * 2.5,
        facing,
        0.06,
      );
    kit.solids.push({ x: stand.x, z: stand.z, wide: wide / 2 + 0.1, deep: 0.2, yaw: facing, bottom: y, top: y + 4.9 });
    this.names = services.map((service) => {
      const { at, size } = buildings[service];
      const { name, tell } = parts[service];
      const sign = new Sign(
        host.shared,
        5,
        1.12,
        ({ context, width, write }) => {
          const { health } = this.system;
          const said = tell(health);
          context.textAlign = "center";
          // A plate that is as wide as what is written on it.
          const wide = Math.max(name.length * 0.27, said.length * 0.148) + 0.5;
          context.fillStyle = "rgba(6, 9, 14, 0.86)";
          context.beginPath();
          context.roundRect((width - wide) / 2, 0, wide, 1.1, 0.12);
          context.fill();
          write(name, width / 2, 0.1, 0.42, { bold: true });
          write(said, width / 2, 0.64, 0.27, { bold: true, color: tones[health.states[service]], wide: 9 });
        },
        { density: 170 },
      );
      const top = size[1] + (service === "payments" ? 1.85 : service === "cache" ? 0.75 : 0.85);
      sign.at(x + at[0] * SCALE, y + top * SCALE, z + at[1] * SCALE);
      this.group.add(sign.mesh);
      return { sign, tell, said: "" };
    });
    this.group.add(this.board.mesh);

    // The lever is at the building that everybody else waits for.
    const tower = new Vector3(x + buildings.payments.at[0] * SCALE - 3.1, y, z + buildings.payments.at[1] * SCALE);
    kit.block([0.5, 1.05, 0.7], iron, tower.x, y, tower.z);
    const knob = new Mesh(knobShape(), createGlow(host.shared, 0xff5a1f, 1.6));
    knob.position.set(tower.x, y + 1.12, tower.z);
    const desk = new Vector3(x - 26.4, y, z - 1.6);
    kit.block([0.7, 1.05, 0.5], iron, desk.x, y, desk.z + 5.6);
    const other = knob.clone();
    other.position.set(desk.x, y + 1.12, desk.z + 5.6);
    this.group.add(knob, other);
    kit.build(this.group);
    this.solids.push(...kit.solids);
    this.glows.push(
      { at: new Vector3(tower.x - 1, y + 3.4, tower.z), strength: 0.7 },
      { at: new Vector3(x - 8, y + 4.6, z), strength: 0.8 },
      { at: new Vector3(x + 12, y + 4.6, z - 8), strength: 0.7 },
    );

    const use = () => (this.system.slow ? this.repair() : this.break());
    this.things = [
      {
        id: "payments",
        at: tower.clone().setY(y + 1),
        reach: 3,
        label: () => (this.system.slow ? "Put payments right" : "Slow payments down"),
        use,
      },
      {
        id: "payments-far",
        at: new Vector3(desk.x, y + 1, desk.z + 5.6),
        reach: 2.4,
        label: () => (this.system.slow ? undefined : "Slow payments down"),
        use,
      },
    ];
  }

  private draw({ context, width, height, write }: Pen) {
    const { sold, waiting, wait, states } = this.system.health;
    const bad = this.system.slow || waiting > 40;
    const quiet = "#93a0b3";
    const left = 0.4;
    context.fillStyle = "#06090e";
    context.fillRect(0, 0, width, height);
    write("Wakeful", left, 0.24, 0.46, { bold: true });
    write("Site reliability training", left, 0.82, 0.2, { color: "#c4d0e0" });
    context.textAlign = "right";
    write(bad ? "Checkout is in trouble" : "Every service is well", width - left, 0.36, 0.22, {
      bold: true,
      color: bad ? tones.failing : tones.well,
    });
    context.textAlign = "left";
    // A lamp for each service.
    services.forEach((service, index) => {
      context.fillStyle = { well: "#46c98a", strained: "#ffad33", failing: "#ff4a36" }[states[service]];
      context.beginPath();
      context.roundRect(width - left - (services.length - index) * 0.2 + 0.05, 0.84, 0.15, 0.15, 0.04);
      context.fill();
    });
    const rows = [
      ["Tickets sold", `${Math.round(sold * 100)}%`, sold < 0.9],
      ["People in line", `${Math.round(waiting)}`, waiting > 40],
      ["Wait for a ticket", `${wait.toFixed(1)} s`, wait > 4],
    ] as const;
    rows.forEach(([name, value, wrong], index) => {
      const x = left + index * 2.3;
      write(value, x, 1.22, 0.54, { bold: true, color: wrong ? tones.failing : "#ffffff" });
      write(name, x, 1.86, 0.19, { color: quiet });
    });
    // The line in front of the checkout, over the last minute.
    const [top, bottom] = [2.36, height - 0.56];
    const right = width - left;
    context.strokeStyle = "#1a2432";
    context.lineWidth = 0.012;
    for (let i = 0; i <= 3; i++) {
      const y = top + ((bottom - top) * i) / 3;
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
    }
    const color = bad ? "#ff6a55" : "#46c98a";
    const place = (index: number, value: number) =>
      [
        right - ((this.line.length - 1 - index) / (MEMORY - 1)) * (right - left),
        bottom - Math.min(1, value / ROOM) * (bottom - top) - 0.02,
      ] as const;
    if (this.line.length > 1) {
      context.beginPath();
      this.line.forEach((value, index) => {
        context.lineTo(...place(index, value));
      });
      context.strokeStyle = color;
      context.lineWidth = 0.035;
      context.stroke();
      context.lineTo(right, bottom);
      context.lineTo(place(0, 0)[0], bottom);
      context.closePath();
      context.globalAlpha = 0.2;
      context.fillStyle = color;
      context.fill();
      context.globalAlpha = 1;
    }
    write("People in line, last minute", left, bottom + 0.1, 0.17, { color: quiet });
    context.textAlign = "right";
    write("No outage here is scripted", right, bottom + 0.1, 0.17, { color: quiet });
    context.textAlign = "left";
  }

  break() {
    if (this.system.slow) return;
    this.system.slow = this.broken = true;
    this.told = false;
    this.down = 0;
    this.host.sound?.fail();
    this.host.say("The payment service is slow, but not down. Watch how that affects the other services.");
  }

  repair() {
    if (!this.system.slow) return;
    this.system.slow = false;
    this.host.sound?.mend();
    this.host.note(
      "broke",
      `At Wakeful, you caused an outage and recovered after ${Math.max(1, Math.round(this.down))} seconds.`,
    );
    this.host.say("The payment service has recovered. The queue still has to drain.");
  }

  update(delta: number, near: boolean) {
    const { system, lamps } = this;
    system.pass(delta);
    const { health } = system;
    if (this.broken) this.down += delta;
    const trouble = Math.min(1, health.waiting / 260) * (health.waiting > 40 ? 1 : 0.3);
    lamps.alarm += (trouble - lamps.alarm) * Math.min(1, delta * 1.6);
    if (system.slow && !this.told && health.waiting > 200) {
      this.told = true;
      this.host.say(
        "One slow dependency has filled the queue, and the lamps are failing. Reset the lever at the back tower.",
      );
    }
    if (this.broken && !system.slow && health.waiting < 30) {
      this.broken = false;
      this.host.say("The queue has drained, and the lamps are back.");
    }
    this.next -= delta;
    const due = this.next <= 0;
    if (due) {
      this.next = 0.25;
      this.line.push(health.waiting);
      if (this.line.length > MEMORY) this.line.shift();
    }
    if (!near) return;
    this.shop.update(delta, health);
    const { walker } = this.host;
    for (const { sign } of this.names) {
      const { position, rotation } = sign.mesh;
      rotation.y = Math.atan2(walker.x - position.x, walker.z - position.z);
    }
    if (!due) return;
    this.board.write();
    for (const part of this.names) {
      const said = part.tell(health);
      if (said === part.said) continue;
      part.said = said;
      part.sign.write();
    }
  }
}
