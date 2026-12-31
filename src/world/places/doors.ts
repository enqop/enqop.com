import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { type Door, doors, bear as lines, possible, rounds } from "@/content/arcade";
import { skin } from "../air";
import { createGlow, type Kit, type Materials, Sign } from "../kit";
import type { Host, Thing } from "../thing";
import type { Solid } from "../walker";

const COLORS: Record<Door, number> = { red: 0xc83a34, blue: 0x2f6fd0, green: 0x2f9a5a };
const EACH = 2.5;

/** Three doors without a house, honey behind one of them, and a bear who never says anything true. They look west. */
export class Doors {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  readonly things: Thing[];
  private readonly host: Host;
  private readonly leaves = new Map<Door, { hinge: Group; at: Vector3; open: number }>();
  private readonly sign: Sign;
  private readonly bear = new Group();
  private readonly pot = new Group();
  private round = 0;
  private opened: Door | undefined;
  private left = 0;
  private time = 0;
  private greeted = false;

  constructor(host: Host, x: number, y: number, z: number, kit: Kit, { wood, brass, dark }: Materials) {
    this.host = host;
    const { shared } = host;
    doors.forEach((door, index) => {
      const at = new Vector3(x, y, z + (index - 1) * EACH);
      for (const side of [-1, 1]) kit.block([0.2, 2.75, 0.2], wood, at.x, y, at.z + side * 0.78);
      kit.box([0.26, 0.2, 1.9], wood, at.x, y + 2.6, at.z);
      kit.box([1.1, 0.08, 1.7], dark, at.x - 0.2, y - 0.02, at.z);
      const paint = skin(
        new MeshStandardMaterial({
          color: COLORS[door],
          roughness: 0.5,
          emissive: COLORS[door],
          emissiveIntensity: 0.16,
        }),
        shared,
      );
      const hinge = new Group();
      hinge.position.set(at.x, y + 0.06, at.z - 0.66);
      const leaf = new Mesh(new BoxGeometry(0.09, 2.5, 1.32), paint);
      leaf.position.set(0, 1.25, 0.66);
      leaf.castShadow = true;
      hinge.add(leaf);
      for (const up of [0.68, 1.82]) {
        const panel = new Mesh(new BoxGeometry(0.04, 0.86, 0.92), paint);
        panel.position.set(-0.05, up, 0.66);
        hinge.add(panel);
      }
      const knob = new Mesh(new SphereGeometry(0.06, 14, 10), brass);
      knob.position.set(-0.11, 1.2, 1.17);
      hinge.add(knob);
      this.group.add(hinge);
      this.solids.push({ x: at.x, z: at.z, wide: 0.1, deep: 0.7, bottom: y, top: y + 2.6 });
      this.leaves.set(door, { hinge, at, open: 0 });
    });

    // The bear: brown, round, and offended.
    const fur = skin(new MeshStandardMaterial({ color: 0x6b4327, roughness: 0.95 }), shared);
    const pale = skin(new MeshStandardMaterial({ color: 0xc49a6c, roughness: 0.95 }), shared);
    const black = skin(new MeshStandardMaterial({ color: 0x0c0a0a, roughness: 0.3 }), shared);
    const ball = (size: number, material: MeshStandardMaterial, a: number, b: number, c: number, flat = 1) => {
      const mesh = new Mesh(new SphereGeometry(size, 22, 16).scale(flat, 1, 1), material);
      mesh.position.set(a, b, c);
      mesh.castShadow = true;
      this.bear.add(mesh);
      return mesh;
    };
    const body = new Mesh(new CapsuleGeometry(0.52, 0.5, 8, 22), fur);
    body.position.y = 0.78;
    this.bear.add(body);
    ball(0.38, pale, -0.24, 0.74, 0, 0.8);
    ball(0.42, fur, -0.04, 1.62, 0);
    ball(0.19, pale, -0.38, 1.52, 0, 0.9);
    ball(0.06, black, -0.55, 1.58, 0);
    for (const side of [-1, 1]) {
      ball(0.14, fur, 0, 1.96, side * 0.3, 0.6);
      ball(0.045, black, -0.39, 1.74, side * 0.14);
      const arm = ball(0.16, fur, -0.3, 1.14, side * 0.5);
      arm.scale.set(1.5, 0.8, 0.8);
    }
    const clay = skin(new MeshStandardMaterial({ color: 0xa65a2c, roughness: 0.6 }), shared);
    const jar = new Mesh(new CylinderGeometry(0.3, 0.24, 0.52, 24), clay);
    jar.position.y = 0.3;
    const honey = new Mesh(new CylinderGeometry(0.27, 0.27, 0.06, 24), createGlow(shared, 0xffb02e, 1.6));
    honey.position.y = 0.57;
    this.pot.add(jar, honey);
    this.bear.visible = this.pot.visible = false;
    this.group.add(this.bear, this.pot);

    this.sign = new Sign(
      shared,
      7,
      1.24,
      ({ context, width, height, write }) => {
        context.fillStyle = "rgb(8 7 9 / 0.88)";
        context.beginPath();
        context.roundRect(0, 0, width, height, 0.2);
        context.fill();
        const claims = rounds[this.round];
        write(`The bear says (${Math.min(this.round + 1, rounds.length)} of ${rounds.length})`, 0.3, 0.12, 0.2, {
          color: "#c9a27a",
        });
        const said = claims?.map(({ text }) => text) ?? ["Nothing. He is thinking about his life."];
        const size = said.length > 1 ? 0.28 : 0.36;
        said.forEach((text, index) => {
          write(text, 0.3, 0.44 + index * 0.37, size, { bold: true, wide: 6.6, color: "#ffe7c4" });
        });
      },
      { density: 170 },
    );
    this.sign.at(x - 0.1, y + 3.7, z, -Math.PI / 2);
    this.group.add(this.sign.mesh);

    this.things = doors.map((door, index) => ({
      id: `door-${door}`,
      at: new Vector3(x - 1, y + 1.1, z + (index - 1) * EACH),
      reach: 1.3,
      label: () => {
        if (this.opened || this.round >= rounds.length) return undefined;
        this.greet();
        return `Open the ${door} door`;
      },
      use: () => this.open(door),
    }));
  }

  private greet() {
    if (this.greeted) return;
    this.greeted = true;
    this.host.say(lines.hello);
  }

  private open(door: Door) {
    const claims = rounds[this.round];
    const [truth] = claims ? possible(claims) : [];
    const leaf = this.leaves.get(door);
    if (!truth || !leaf) return;
    const { host } = this;
    this.opened = door;
    this.left = 3;
    host.act("press");
    host.sound?.clack(0.8);
    const who = door === truth.honey ? this.pot : door === truth.bear ? this.bear : undefined;
    if (who) {
      who.visible = true;
      who.position.set(leaf.at.x + 1, leaf.at.y, leaf.at.z);
    }
    if (who === this.pot) {
      this.round++;
      if (this.round < rounds.length) {
        host.sound?.mend();
        host.say(lines.right[this.round - 1] ?? "");
        return;
      }
      host.sound?.pass();
      host.act("cheer");
      host.say(lines.won);
      host.note("bear", "You found the honey, because somebody lied to you every time.");
      host.find("bear");
    } else if (who === this.bear) {
      host.sound?.fail();
      host.say(lines.caught);
      const { walker } = host;
      walker.launch(6);
      walker.vx = -7;
    } else {
      host.sound?.tick(false);
      host.say(lines.empty);
    }
  }

  update(delta: number) {
    this.time += delta;
    if (this.opened) {
      this.left -= delta;
      if (this.left <= 0) {
        this.opened = undefined;
        this.sign.write();
      }
    }
    for (const [door, leaf] of this.leaves) {
      const goal = this.opened === door && this.left > 0.5 ? 1 : 0;
      leaf.open += (goal - leaf.open) * Math.min(1, delta * 7);
      leaf.hinge.rotation.y = leaf.open * 1.9;
    }
    if (!this.opened) this.bear.visible = this.pot.visible = false;
    this.bear.scale.y = 1 + Math.sin(this.time * 11) * 0.03;
    this.pot.rotation.y = this.time;
  }
}
