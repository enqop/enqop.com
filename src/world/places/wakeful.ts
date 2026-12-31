import {
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildings } from "@/scene/buildings";
import { Shop } from "@/scene/shop";
import { System, services } from "@/scene/system";
import { createBody } from "../agents";
import { skin } from "../air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow, Lamps } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";

const SCALE = 2.2;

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
    this.shop = new Shop(host.palette, person);
    const { group } = this.shop;
    group.position.set(x, y + 0.02, z);
    group.scale.setScalar(SCALE);
    const done = new Set<Material>();
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const material = object.material as Material;
      const lit = material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial;
      if (lit && !done.has(material)) skin(material, host.shared);
      done.add(material);
    });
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
    this.board = new Sign(
      host.shared,
      6,
      3,
      ({ context, width, height, write }) => {
        const { sold, waiting, wait } = this.system.health;
        const bad = this.system.slow || waiting > 40;
        context.fillStyle = "#07090c";
        context.fillRect(0, 0, width, height);
        context.fillStyle = bad ? "#ff4a36" : "#59d99a";
        context.fillRect(0, 0, 0.07, height);
        write("Wakeful", 0.36, 0.2, 0.42, { bold: true });
        write(bad ? "Checkout is in trouble" : "Every service is well", 0.36, 0.74, 0.21, {
          color: bad ? "#ff9184" : "#9fe9c5",
        });
        const rows = [
          ["Tickets sold", `${Math.round(sold * 100)}%`],
          ["People in line", `${Math.round(waiting)}`],
          ["Wait for a ticket", `${wait.toFixed(1)} s`],
        ] as const;
        rows.forEach(([name, value], index) => {
          const x = 0.36 + index * 1.95;
          write(value, x, 1.35, 0.52, { bold: true, color: bad ? "#ffd9d4" : "#ffffff" });
          write(name, x, 2.05, 0.19, { color: "#9aa3b2" });
        });
        write("No outage here is scripted. It comes out when more goes in than fits.", 0.36, 2.48, 0.155, {
          color: "#7d8696",
        });
      },
      { clear: false, density: 150 },
    );
    const facing = Math.atan2(-1, 0.42);
    this.board.at(stand.x, y + 2.15, stand.z, facing);
    const [c, s] = [Math.cos(facing), -Math.sin(facing)];
    for (const side of [-1, 1])
      kit.box([0.14, 3.7, 0.14], iron, stand.x + c * side * 3.08, y - 0.1, stand.z + s * side * 3.08, facing);
    kit.solids.push({ x: stand.x, z: stand.z, wide: 3.15, deep: 0.12, yaw: facing, bottom: y, top: y + 3.7 });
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

  break() {
    if (this.system.slow) return;
    this.system.slow = this.broken = true;
    this.told = false;
    this.down = 0;
    this.host.sound?.fail();
    this.host.say("Payments is slow now. It isn’t down. Watch what that does to everybody else.");
  }

  repair() {
    if (!this.system.slow) return;
    this.system.slow = false;
    this.host.sound?.mend();
    this.host.note(
      "broke",
      `You broke the shop, and put it right after ${Math.max(1, Math.round(this.down))} seconds.`,
    );
    this.host.say("Payments is quick again. The line still has to go away by itself.");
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
        "There. One slow building, and the whole valley is going dark. The lever is at the tower in the back.",
      );
    }
    if (this.broken && !system.slow && health.waiting < 30) {
      this.broken = false;
      this.host.say("The lamps are back. It fell over, and it got up again.");
    }
    if (!near) return;
    this.shop.update(delta, health);
    this.next -= delta;
    if (this.next > 0) return;
    this.next = 0.25;
    this.board.write();
  }
}
