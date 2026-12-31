import {
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
} from "three";

/** What somebody wears on top of the coat, for each season. */
export type Outfit = "plain" | "headphones" | "cap" | "winter";

type Make = (color: number, roughness: number) => MeshStandardMaterial;

/** A band around something, a little thicker than round. */
const ring = (out: number, thick: number, tall = 1) =>
  new TorusGeometry(out, thick, 12, 44).rotateX(Math.PI / 2).scale(1, tall, 1);

function headphones(make: Make, accent: MeshStandardMaterial) {
  const group = new Group();
  const shell = make(0xe9e4f4, 0.4);
  const band = new Mesh(new TorusGeometry(0.236, 0.013, 10, 40, Math.PI), shell);
  band.scale.set(0.98, 1.06, 1.6);
  band.position.y = -0.01;
  group.add(band);
  for (const side of [-1, 1]) {
    const cup = new Mesh(new CylinderGeometry(0.056, 0.062, 0.05, 28).rotateZ(Math.PI / 2), shell);
    cup.position.set(side * 0.236, -0.03, 0.012);
    const dot = new Mesh(new CylinderGeometry(0.032, 0.032, 0.054, 24).rotateZ(Math.PI / 2), accent);
    dot.position.copy(cup.position).setX(side * 0.239);
    group.add(cup, dot);
  }
  return { head: group };
}

/** A flat cap, and round glasses to read with. */
function cap(make: Make, accent: MeshStandardMaterial) {
  const group = new Group();
  const wool = make(0x6d4a2b, 0.95);
  const top = new Mesh(new SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), wool);
  top.scale.set(0.252, 0.135, 0.268);
  top.position.set(0, 0.118, -0.012);
  top.rotation.x = -0.1;
  const edge = new Mesh(ring(0.235, 0.016), accent);
  edge.scale.set(1, 1, 1.06);
  edge.position.set(0, 0.114, -0.008);
  edge.rotation.x = -0.1;
  const peak = new Mesh(new SphereGeometry(1, 28, 12, 0, Math.PI, 0, Math.PI), wool);
  peak.scale.set(0.17, 0.017, 0.12);
  peak.rotation.set(0.24, Math.PI, 0);
  peak.position.set(0, 0.112, -0.2);
  group.add(top, edge, peak);
  const wire = make(0xb08a4a, 0.3);
  for (const side of [-1, 1]) {
    const glass = new Mesh(new TorusGeometry(0.041, 0.0042, 8, 30), wire);
    glass.position.set(side * 0.071, -0.028, -0.206);
    glass.rotation.y = side * -0.32;
    const arm = new Mesh(new CapsuleGeometry(0.003, 0.16, 3, 6).rotateX(Math.PI / 2), wire);
    arm.position.set(side * 0.176, -0.02, -0.1);
    arm.rotation.y = side * -0.42;
    group.add(glass, arm);
  }
  const bridge = new Mesh(new CapsuleGeometry(0.003, 0.05, 3, 6).rotateZ(Math.PI / 2), wire);
  bridge.position.set(0, -0.022, -0.216);
  group.add(bridge);
  return { head: group };
}

/** A knitted hat with a ball on it, and a scarf that goes around twice. */
function winter(make: Make, accent: MeshStandardMaterial) {
  const head = new Group();
  const knit = make(0xe8efec, 0.95);
  const top = new Mesh(new SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.5), knit);
  top.scale.set(0.244, 0.215, 0.244);
  top.position.y = 0.062;
  const fold = new Mesh(ring(0.226, 0.03, 1.35), accent);
  fold.position.y = 0.085;
  const ball = new Mesh(new SphereGeometry(0.056, 18, 14), accent);
  ball.position.y = 0.3;
  head.add(top, fold, ball);
  const chest = new Group();
  for (const [out, y, tilt] of [
    [0.108, 0.33, 0.1],
    [0.12, 0.292, -0.12],
  ] as const) {
    const round = new Mesh(ring(out, 0.034, 0.9), accent);
    round.position.set(0, y, -0.004);
    round.rotation.x = tilt;
    chest.add(round);
  }
  const end = new Mesh(new CapsuleGeometry(0.034, 0.15, 4, 12).scale(1.15, 1, 0.5), accent);
  end.position.set(-0.07, 0.185, -0.166);
  end.rotation.set(0.1, 0, -0.08);
  chest.add(end);
  return { head, chest };
}

const makers = { headphones, cap, winter };

/** Puts one outfit on and takes the other off, each of them with a small jump. */
export class Outfits {
  private readonly worn = new Map<Outfit, Group[]>();
  private readonly sizes = new Map<Outfit, number>();
  private now: Outfit = "plain";

  constructor(head: Object3D, chest: Object3D, make: Make, accent: MeshStandardMaterial) {
    for (const [name, maker] of Object.entries(makers) as [keyof typeof makers, (typeof makers)["winter"]][]) {
      const parts = maker(make, accent);
      // The skull sits a little above the neck.
      parts.head.position.y = 0.215;
      head.add(parts.head);
      if (parts.chest) chest.add(parts.chest);
      const groups = [parts.head, parts.chest].filter((group) => group !== undefined);
      for (const group of groups) group.visible = false;
      this.worn.set(name, groups);
      this.sizes.set(name, 0);
    }
  }

  wear(outfit: Outfit) {
    this.now = outfit;
  }

  update(delta: number) {
    for (const [name, groups] of this.worn) {
      const before = this.sizes.get(name) ?? 0;
      const goal = name === this.now ? 1 : 0;
      if (before === goal) continue;
      const size = Math.max(0, Math.min(1, before + Math.sign(goal - before) * delta * 3.2));
      this.sizes.set(name, size);
      const shown = size * (1 + 0.5 * Math.sin(size * Math.PI));
      for (const group of groups) {
        group.visible = size > 0;
        group.scale.setScalar(Math.max(0.01, shown));
      }
    }
  }
}

export const legs = {
  plain: new Color(0x22252c),
  headphones: new Color(0x2b2446),
  cap: new Color(0x3a2a20),
  winter: new Color(0x1d3a3d),
} satisfies Record<Outfit, Color>;
