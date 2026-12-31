import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  type Material,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { AreaId } from "@/content/chain";
import { Kit } from "../kit";

const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);
const ball = (r: number) => new SphereGeometry(r, 18, 12);
const disc = (r: number, high: number) => new CylinderGeometry(r, r, high, 28);
const ring = (r: number, thick: number) => new TorusGeometry(r, thick, 10, 36);

/** A small sculpture for each area of work. `body` is what it is made of, and `lit` is the part that shines. */
const shapes: Record<AreaId, (kit: Kit, body: Material, lit: Material) => void> = {
  // Two layers of a network, and all of the lines between them.
  ai(kit, body, lit) {
    const [from, to] = [
      [-0.26, 0, 0.26],
      [-0.13, 0.13],
    ];
    for (const y of from) kit.add(ball(0.085), body, -0.3, y);
    for (const y of to) kit.add(ball(0.085), body, 0.04, y);
    kit.add(ball(0.12), lit, 0.36);
    const line = (x: number, y: number, a: number, b: number) => {
      const rod = new CylinderGeometry(0.013, 0.013, Math.hypot(a - x, b - y), 6);
      kit.add(rod, lit, (x + a) / 2, (y + b) / 2, 0, 0, 0, Math.atan2(b - y, a - x) + Math.PI / 2);
    };
    for (const y of from) for (const b of to) line(-0.3, y, 0.04, b);
    for (const b of to) line(0.04, b, 0.36, 0);
  },
  // A window, with a page in it.
  frontend(kit, body, lit) {
    kit.add(box(0.86, 0.62, 0.08), body);
    kit.add(box(0.78, 0.03, 0.02), lit, 0, 0.18, 0.05);
    for (const x of [-0.34, -0.27, -0.2]) kit.add(ball(0.024), lit, x, 0.245, 0.045);
    kit.add(box(0.3, 0.32, 0.02), lit, -0.22, -0.06, 0.05);
    for (const y of [0.06, -0.05, -0.16]) kit.add(box(0.3, 0.045, 0.02), lit, 0.2, y, 0.05);
  },
  // Three disks of a database.
  backend(kit, body, lit) {
    for (const y of [-0.25, 0, 0.25]) {
      kit.add(disc(0.34, 0.18), body, 0, y);
      kit.add(ring(0.345, 0.018), lit, 0, y - 0.11, 0, 0, Math.PI / 2);
    }
  },
  // Three links, and none of them can be taken out.
  blockchain(kit, body, lit) {
    for (const [index, x] of [-0.36, 0, 0.36].entries())
      kit.add(ring(0.24, 0.06), index === 1 ? lit : body, x, 0, 0, 0, index === 1 ? Math.PI / 2 : 0);
  },
  // Somebody looks for something, and it is found.
  search(kit, body, lit) {
    kit.add(ring(0.27, 0.05), body, -0.06, 0.08);
    kit.add(new CapsuleGeometry(0.055, 0.3, 4, 12), body, 0.24, -0.27, 0, 0, 0, 0.75);
    for (const [x, high] of [
      [-0.2, 0.1],
      [-0.06, 0.2],
      [0.08, 0.3],
    ] as const)
      kit.add(box(0.08, high, 0.05), lit, x, -0.06 + high / 2);
  },
  // An open book.
  learning(kit, body, lit) {
    for (const side of [-1, 1]) {
      kit.add(box(0.44, 0.56, 0.05), body, side * 0.21, 0, 0, side * -0.32);
      for (const y of [0.15, 0.04, -0.07]) kit.add(box(0.28, 0.035, 0.02), lit, side * 0.21, y, 0.04, side * -0.32);
    }
  },
  mobile(kit, body, lit) {
    kit.add(box(0.44, 0.84, 0.07), body);
    kit.add(box(0.37, 0.68, 0.02), lit, 0, 0.02, 0.035);
    kit.add(box(0.13, 0.02, 0.02), lit, 0, -0.38, 0.035);
  },
  // A microphone, and somebody who listens.
  talks(kit, body, lit) {
    kit.add(new CapsuleGeometry(0.15, 0.2, 6, 18), lit, 0, 0.2);
    kit.add(new TorusGeometry(0.24, 0.028, 8, 24, Math.PI), body, 0, 0.14, 0, 0, 0, Math.PI);
    kit.add(disc(0.03, 0.26), body, 0, -0.2);
    kit.add(disc(0.18, 0.05), body, 0, -0.34);
  },
  // One of those who built all this.
  agents(kit, body, lit) {
    kit.add(ball(0.3), body, 0, 0.02);
    kit.add(new ConeGeometry(0.2, 0.26, 20), body, 0, -0.3);
    for (const x of [-0.1, 0.1]) kit.add(ball(0.05), lit, x, 0.06, 0.26);
    kit.add(disc(0.014, 0.18), body, 0, 0.38);
    kit.add(ball(0.05), lit, 0, 0.49);
    kit.add(ring(0.42, 0.014), lit, 0, 0.02, 0, 0, Math.PI / 2 - 0.3);
  },
};

export function createEmblem(id: AreaId, body: Material, lit: Material) {
  const [kit, group] = [new Kit(), new Group()];
  shapes[id](kit, body, lit);
  kit.build(group);
  return group;
}
