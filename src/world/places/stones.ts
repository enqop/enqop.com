import { BoxGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from "three";
import { areas, forged, record } from "@/content/chain";
import { skin } from "../air";
import { Chain } from "../chain";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";
import { createEmblem } from "./emblems";

const SLABS = 13;
const GOOD = new Color(0.35, 1, 0.66);
const BAD = new Color(1, 0.2, 0.12);

/** A record in nine blocks beside the road, each with the hash of the one before it. The bridge rises when they hold. */
export class Stones implements Place {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly chain = new Chain(record);
  private readonly signs: Sign[];
  private readonly links: MeshBasicMaterial[];
  private readonly lit: MeshBasicMaterial[];
  private readonly emblems: { emblem: Group; y: number; yaw: number }[];
  private readonly slabs: { mesh: Mesh; solid: Solid }[] = [];
  /** Seconds since the chain holds. */
  private whole = 0;
  private time = 0;

  constructor(host: Host, { stone, dark }: Materials) {
    this.host = host;
    const { land, shared } = host;
    this.chain.write(forged.index, forged.text);
    const kit = new Kit();
    // They stand west of the road, and look at whoever comes down from the hill.
    const spots_ = record.map((_, index) => {
      const z = 107 - index * 5;
      const x = -8.6 + Math.sin(index * 0.9) * 0.5;
      return { x, z, y: Math.max(0.4, land.height(x, z)), yaw: 0.72 };
    });
    this.signs = spots_.map(({ x, y, z, yaw }, index) => {
      kit.block([3.3, 2.75, 0.5], dark, x, y - 0.35, z, yaw, 0.09);
      kit.block([3.6, 0.3, 0.9], stone, x, y - 0.12, z, yaw, 0.05);
      const sign = new Sign(
        shared,
        3.1,
        2.1,
        ({ context, write }) => {
          const block = this.chain.blocks[index];
          if (!block) return;
          const { broken } = this.chain;
          const bad = broken !== undefined && index > broken;
          const area = areas[index];
          write(area?.name ?? "", 0.08, 0.06, 0.25, { bold: true, wide: 3 });
          write(block.text, 0.08, 0.44, 0.17, { color: "#c9d2df", wide: 2.9 });
          write(`Shown by ${area?.proof.name}`, 0.08, 1.2, 0.145, { bold: true, color: "#8fd8ff" });
          context.fillStyle = "#3a424e";
          context.fillRect(0.08, 1.52, 2.94, 0.012);
          write(`block ${index}  previous ${block.before.slice(0, 18)}…`, 0.08, 1.6, 0.115, {
            mono: true,
            color: bad ? "#ff8375" : "#9aa5b5",
          });
          write(`sha256 ${block.hash.slice(0, 26)}…`, 0.08, 1.82, 0.115, {
            mono: true,
            color: index === broken ? "#ff8375" : "#8fe3ba",
          });
        },
        { density: 260 },
      );
      sign.at(x + Math.sin(yaw) * 0.265, y + 1.26, z + Math.cos(yaw) * 0.265, yaw);
      this.group.add(sign.mesh);
      return sign;
    });
    const body = skin(new MeshStandardMaterial({ color: 0x9aa4b4, roughness: 0.35, metalness: 0.5 }), shared);
    this.lit = areas.map(() => createGlow(shared, 0x8fe3ba, 1.3));
    this.emblems = areas.map(({ id }, index) => {
      const emblem = createEmblem(id, body, this.lit[index] ?? body);
      const { x, y, z, yaw } = spots_[index] ?? { x: 0, y: 0, z: 0, yaw: 0 };
      emblem.position.set(x, y + 3.05, z);
      emblem.rotation.y = yaw;
      emblem.scale.setScalar(1.15);
      this.group.add(emblem);
      return { emblem, y: y + 3.05, yaw };
    });
    this.links = spots_.slice(1).map((to, index) => {
      const from = spots_[index] ?? to;
      const material = skin(new MeshBasicMaterial(), shared);
      // From the edge of one block to the edge of the next.
      const edge = { x: Math.cos(to.yaw) * 1.6, z: -Math.sin(to.yaw) * 1.6 };
      const a = new Vector3(from.x + edge.x, from.y + 0.6, from.z + edge.z);
      const b = new Vector3(to.x - edge.x, to.y + 0.6, to.z - edge.z);
      const link = new Mesh(new BoxGeometry(0.07, 0.07, a.distanceTo(b)), material);
      link.position.copy(a).lerp(b, 0.5);
      link.lookAt(b);
      this.group.add(link);
      return material;
    });
    kit.build(this.group);
    this.solids.push(...kit.solids);

    for (let i = 0; i < SLABS; i++) {
      const z = 66 - i * 4.05;
      const solid = { x: Math.sin(i * 1.7) * 0.18, z, wide: 1.75, deep: 1.85, bottom: -9, top: 0.46 };
      const slab = new Kit();
      slab.box([3.5, 0.5, 3.7], i % 2 ? stone : dark, 0, -0.5, 0, 0, 0.1);
      const mesh = new Group();
      slab.build(mesh);
      const [first] = mesh.children;
      if (!(first instanceof Mesh)) continue;
      first.position.set(solid.x, solid.top, z);
      this.group.add(first);
      this.slabs.push({ mesh: first, solid });
      this.solids.push(solid);
    }
    const middle = spots_[3] ?? { x: 0, y: 0, z: 0 };
    this.glows.push({ at: new Vector3(middle.x + 2.4, middle.y + 3.4, middle.z + 2), strength: 0.7 });
    this.glows.push({ at: new Vector3(middle.x + 3.6, middle.y + 3, middle.z - 11), strength: 0.6 });

    this.things = spots_.map(({ x, y, z, yaw }, index) => ({
      id: `block-${index}`,
      at: new Vector3(x + Math.sin(yaw), y + 1, z + Math.cos(yaw)),
      reach: 2.6,
      label: () => {
        if (this.chain.broken !== undefined) return "Check the hash";
        const { card, name } = (areas[index] ?? areas[0]).proof;
        return card === "chain" ? "Read about the blockchain work" : `See ${name}`;
      },
      use: () => {
        if (this.chain.broken !== undefined) this.check(index);
        else host.open((areas[index] ?? areas[0]).proof.card);
      },
    }));
  }

  get holds() {
    return this.chain.broken === undefined;
  }

  /** Puts the chain right without looking for the mistake. For somebody who was here before. */
  mend() {
    this.chain.write(forged.index, record[forged.index] ?? "");
    for (const sign of this.signs) sign.write();
  }

  check(index: number) {
    const { host } = this;
    const { broken } = this.chain;
    if (broken === undefined) return;
    if (index !== broken) {
      host.sound?.tick(false);
      host.say(
        index < broken
          ? `Block ${index} is unchanged. Follow the green line until it stops.`
          : `Block ${index} is unchanged too, but it holds a different hash for the block before it. Look further up the hill.`,
      );
      return;
    }
    this.mend();
    host.find("stone");
    host.sound?.mend();
    host.note("chain", "You found the one block that somebody had changed, by its hash.");
    host.say(
      "One word in it had been changed: the faucet is on Solana, not on Bitcoin. The next block still held the old hash, so it couldn’t be hidden. The record is whole again, and the bridge is coming up.",
    );
  }

  update(delta: number, near: boolean) {
    this.time += delta;
    const { broken } = this.chain;
    if (broken === undefined) this.whole += delta;
    this.slabs.forEach(({ mesh, solid }, index) => {
      const wave = this.whole > 0 ? 0.5 * Math.exp(-this.whole * 0.8) * Math.sin(this.whole * 7 - index * 0.8) : 0;
      solid.top = 0.46 + (this.whole * 7 > index * 0.8 ? wave : 0) + Math.sin(this.time * 0.9 + index) * 0.02;
      mesh.position.y = solid.top;
    });
    if (!near) return;
    this.emblems.forEach(({ emblem, y, yaw }, index) => {
      emblem.position.y = y + Math.sin(this.time * 1.1 + index * 0.8) * 0.06;
      emblem.rotation.y = yaw + Math.sin(this.time * 0.5 + index) * 0.45;
      const good = broken === undefined || index < broken;
      this.lit[index]?.color.copy(good ? GOOD : BAD).multiplyScalar(good ? 1.15 : index === broken ? 1.4 : 0.5);
    });
    this.links.forEach((material, index) => {
      const good = broken === undefined || index < broken;
      const wave = 0.7 + 0.5 * Math.sin(this.time * 4 - index * 1.4);
      const last = index === broken;
      material.color
        .copy(good ? GOOD : BAD)
        .multiplyScalar(good ? wave * 1.2 : last ? (Math.sin(this.time * 19) > 0.2 ? 1.6 : 0.2) : 0.12);
    });
  }
}
