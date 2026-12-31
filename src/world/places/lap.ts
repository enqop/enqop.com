import { Group, Vector3 } from "three";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { paths } from "../land";
import type { Host, Place, Thing } from "../thing";
import { turnTo } from "../walker";

const MARATHON = 42_195;
const [road = []] = paths;
/** Meters around the lake, on the road. */
export const LAP = road.reduce((sum, [x, z], index) => {
  const before = road[index - 1];
  return before ? sum + Math.hypot(x - before[0], z - before[1]) : 0;
}, 0);
/** How often somebody has to do that for a marathon. */
export const LAPS = Math.round(MARATHON / LAP);

/** Which part of the road the arch stands on, as an angle around the lake. */
const TURN = -0.45;
const OUT = 74.5;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}.${Math.floor((seconds * 10) % 10)}`;

/** The arch on the shore, with a clock. It starts when somebody runs through, and wants the whole lake. */
export class Lap implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[] = [];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly sign: Sign;
  private last = 0;
  /** How far around they have come, as an angle. */
  private done: number | undefined;
  private seconds = 0;
  private best: number | undefined;
  private written = "";
  private told = false;

  constructor(host: Host, { iron, dark }: Materials) {
    this.host = host;
    const { shared, land } = host;
    const kit = new Kit();
    const [s, c] = [Math.sin(TURN), Math.cos(TURN)];
    const [x, z] = [s * OUT, c * OUT];
    const y = land.height(x, z);
    // The road runs across the line to the middle of the lake.
    const yaw = TURN + Math.PI / 2;
    for (const side of [-1, 1]) {
      const [px, pz] = [x + s * side * 3.3, z + c * side * 3.3];
      kit.block([0.34, 5.6, 0.34], iron, px, land.height(px, pz) - 0.3, pz, yaw, 0.05);
    }
    kit.box([7, 1.5, 0.3], dark, x, y + 4.1, z, yaw, 0.06);
    kit.build(this.group);
    this.solids = kit.solids;
    this.sign = new Sign(
      shared,
      6.8,
      1.36,
      ({ context, width, write }) => {
        write(this.done === undefined ? "Start" : clock(this.seconds), 0.26, 0.16, 0.66, { bold: true, mono: true });
        context.textAlign = "right";
        write(`One lap: ${Math.round(LAP)} m`, width - 0.26, 0.2, 0.27, { wide: 6 });
        write(
          this.best === undefined ? `A marathon: ${LAPS} laps` : `Your best: ${clock(this.best)}`,
          width - 0.26,
          0.66,
          0.27,
          { wide: 6, color: "#ffc27a" },
        );
        context.textAlign = "left";
      },
      { density: 150 },
    );
    this.sign.at(x + Math.sin(yaw) * 0.17, y + 4.85, z + Math.cos(yaw) * 0.17, yaw);
    const back = this.sign.mesh.clone();
    back.position.set(x - Math.sin(yaw) * 0.17, y + 4.85, z - Math.cos(yaw) * 0.17);
    back.rotation.y = yaw + Math.PI;
    const line = new Kit();
    line.box([6.2, 0.02, 0.3], createGlow(shared, 0xffffff, 0.35), x, y + 0.03, z, yaw, 0.005);
    line.build(this.group);
    this.group.add(this.sign.mesh, back);
    this.glows.push({ at: new Vector3(x, y + 3.6, z), strength: 0.7, bare: true });
  }

  update(delta: number) {
    const { host, done } = this;
    const { walker } = host;
    const out = Math.hypot(walker.x, walker.z);
    const turn = Math.atan2(walker.x, walker.z);
    const step = turnTo(this.last, turn);
    this.last = turn;
    const onRoad = out > 62 && out < 90 && !walker.carried && Math.abs(step) < 0.2;
    if (done === undefined) {
      const past = turnTo(TURN, turn);
      if (!onRoad || out > OUT + 3.3 || out < OUT - 3.3 || walker.speed < 5) return;
      if (Math.sign(past) === Math.sign(past - step) || Math.abs(past) > 0.2) return;
      this.done = past;
      this.seconds = 0;
      host.sound?.ask();
      if (!this.told)
        host.say(
          `The clock is running. It’s ${Math.round(LAP)} meters around the lake. Hold Shift, and stay on the road.`,
        );
      this.told = true;
    } else {
      this.seconds += delta;
      this.done = done + step;
      if (!onRoad || this.seconds > 240) {
        this.done = undefined;
        if (this.seconds > 6) host.sound?.tick(false);
      } else if (Math.abs(this.done) >= Math.PI * 2) this.finish();
    }
    const text = this.done === undefined ? "" : clock(this.seconds).slice(0, -2);
    if (text === this.written) return;
    this.written = text;
    this.sign.write();
  }

  private finish() {
    const { host, seconds } = this;
    this.done = undefined;
    this.best = Math.min(this.best ?? Number.POSITIVE_INFINITY, seconds);
    host.sound?.pass();
    host.act("cheer");
    host.say(
      `${clock(seconds)}. A marathon is that ${LAPS} times. Enrique runs them, on real ground, and without a coat that flies.`,
    );
    host.note("lap", "You ran all the way around the lake, and nobody had asked you to.");
    host.find("lap");
    this.sign.write();
  }
}
