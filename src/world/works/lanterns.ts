import { Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { skin } from "../air";
import { luckOf } from "../luck";
import type { Host } from "../thing";
import { ease, type Work } from "./work";

const COUNT = 100;
const UP = new Vector3(0, 1, 0);

/** Lanterns that go up over the lake: one, then three, and all of them only when those three are steady. */
export class Lanterns implements Work {
  readonly group = new Group();
  private readonly host: Host;
  private readonly mesh: InstancedMesh;
  private readonly up = new Float32Array(COUNT);
  private time = 0;
  private live = false;
  private warned = false;

  constructor(host: Host) {
    this.host = host;
    const shape = new CylinderGeometry(0.42, 0.3, 0.9, 10, 1);
    this.mesh = new InstancedMesh(shape, skin(new MeshBasicMaterial(), host.shared), COUNT);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.group.visible = false;
  }

  finish() {
    this.live = true;
    this.up.fill(1);
  }

  update(delta: number, act: string, share: number) {
    if (act === "wait") return;
    this.group.visible = true;
    this.time += delta;
    const allowed =
      this.live || (act === "all" && share > 0.75)
        ? COUNT
        : act === "one"
          ? 1
          : act === "all"
            ? 3 + ease(share / 0.75) * (COUNT - 3)
            : 3;
    if (act === "all" && share > 0.95) this.live = true;
    const bad = act === "three" && share > 0.4;
    if (bad && !this.warned) {
      this.warned = true;
      this.host.sound?.slip(0.8);
    }
    const [all, at, turn, size, color] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3(), new Color()];
    for (let i = 0; i < COUNT; i++) {
      const before = this.up[i] ?? 0;
      const next = i < allowed ? Math.min(1, before + delta / 5) : before;
      if (before === 0 && next > 0 && i < 40) this.host.sound?.note(587.33 * 2 ** ((i % 5) / 6), 0.02);
      this.up[i] = next;
      const t = ease(next);
      // The first three stay beside the bridge, where they can be watched.
      const around = i < 3 ? 2.7 + i * 0.16 : i * 2.39996;
      const out = i < 3 ? 27 : 20 + 34 * Math.sqrt(luckOf(i, 2));
      const goal = [Math.sin(around) * out, 5 + luckOf(i, 6) * 20, Math.cos(around) * out] as const;
      const drift = this.time * 0.2 + i;
      at.set(
        goal[0] * t + Math.sin(drift) * 0.9 * t,
        2 + (goal[1] - 2) * t + Math.sin(drift * 1.7) * 0.5,
        9 + (goal[2] - 9) * t + Math.cos(drift) * 0.9 * t,
      );
      const weak = i === 2 && (bad || (act === "repair" && share < 0.6));
      const fire = weak
        ? 0.1 + 0.9 * Math.round(luckOf(Math.floor(this.time * 11), 1))
        : 0.82 + 0.18 * Math.sin(this.time * 5 + i * 3);
      color.setRGB(2.3, 0.95 + 0.4 * luckOf(i, 8), 0.3).multiplyScalar(fire);
      if (weak) color.setRGB(2.4 * fire, 0.25 * fire, 0.12 * fire);
      turn.setFromAxisAngle(UP, drift);
      this.mesh.setMatrixAt(i, all.compose(at, turn, size.setScalar(next > 0 ? 1 : 0)));
      this.mesh.setColorAt(i, color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
