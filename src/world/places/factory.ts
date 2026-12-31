import {
  BoxGeometry,
  Color,
  CubeCamera,
  CylinderGeometry,
  Group,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  type MeshBasicMaterial,
  type Scene,
  TorusGeometry,
  Vector3,
  WebGLCubeRenderTarget,
  type WebGLRenderer,
} from "three";
import { checks } from "@/content/checks";
import { gate } from "@/content/lines";
import { HALL, Hall, LIFT, PLATFORM } from "../hall";
import type { HallAir } from "../hall-air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { SHAFT, spots } from "../land";
import { reading, type Story } from "../story";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";
import { Orders } from "./orders";
import { Tower } from "./tower";

export type Stage = "closed" | "down" | "work" | "turned" | "asking" | "up" | "risen";

const TOP = spots.island.y + 0.22;
const DOWN = 11;
const UP = 9;
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** The island with the lift, and what is under the lake. This is where the valley is kept, and where the story ends. */
export class Factory implements Place {
  readonly group = new Group();
  readonly solids: Solid[] = [];
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  stage: Stage = "closed";
  onStage: ((stage: Stage) => void) | undefined;
  readonly tower: Tower;
  private readonly host: Host;
  private readonly orders: Orders;
  private readonly story: Story;
  private readonly hall: Hall;
  private readonly air: HallAir;
  private readonly lift = new Group();
  private readonly floor: Solid = { x: 0, z: 0, wide: LIFT, deep: 0, round: true, bottom: -99, top: TOP };
  private readonly rail: Solid[];
  private readonly lamps: MeshBasicMaterial[];
  private readonly eye: CubeCamera;
  /** Seconds in this part of the story. */
  private time = 0;
  /** When each line of the hall has been said. */
  private wait = 0;

  constructor(host: Host, story: Story, materials: Materials) {
    const { stone, dark, brass } = materials;
    this.host = host;
    this.story = story;
    const { shared } = host;
    this.eye = new CubeCamera(
      0.5,
      900,
      new WebGLCubeRenderTarget(256, {
        type: HalfFloatType,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
      }),
    );
    this.eye.position.set(0, spots.island.y + 5, 0);
    this.air = {
      time: shared.time,
      dream: { value: null },
      light: { value: 1.5 },
      power: { value: 1 },
      served: { value: 1 },
      busy: { value: 1 },
      turned: { value: 0 },
      target: { value: new Vector3(0, 1.6, 0) },
      own: { value: new Color(0, 0, 0) },
      deep: { value: new Color(0.004, 0.008, 0.013) },
    };
    this.hall = new Hall(this.air);
    this.hall.group.visible = false;
    this.group.add(this.hall.group);

    const kit = new Kit();
    const { y } = spots.island;
    kit.add(new CylinderGeometry(6.2, 6.4, 1.2, 64, 1, true), stone, 0, y - 0.45, 0);
    kit.add(new TorusGeometry(SHAFT + 0.16, 0.17, 8, 80).rotateX(Math.PI / 2), brass, 0, y + 0.12, 0);
    for (let i = 0; i < 24; i++) {
      const turn = ((i + 0.5) / 24) * Math.PI * 2;
      kit.box(
        [1.28, 0.24, 2.7],
        i % 2 ? stone : dark,
        Math.sin(turn) * 4.75,
        y - 0.08,
        Math.cos(turn) * 4.75,
        turn,
        0.05,
      );
    }
    // The floor around the lift is a ring, so it is made of short pieces.
    for (let i = 0; i < 18; i++) {
      const turn = (i / 18) * Math.PI * 2;
      const [x, z] = [Math.sin(turn) * 4.65, Math.cos(turn) * 4.65];
      this.solids.push({ x, z, wide: 1.1, deep: 1.52, yaw: turn, bottom: y - 3, top: y + 0.16 });
    }
    this.solids.push(this.floor);
    // One pillar for each check. They stand open towards the bridge.
    this.lamps = checks.map(({ name }, index) => {
      const turn = Math.PI + (index - 1.5) * 0.8;
      const [px, pz] = [Math.sin(turn) * 8.6, Math.cos(turn) * 8.6];
      kit.block([0.62, 3.4, 0.62], stone, px, y - 0.3, pz, turn, 0.06);
      const lamp = createGlow(shared, 0x30353d);
      const light = new Mesh(new BoxGeometry(0.4, 0.5, 0.66), lamp);
      light.position.set(px, y + 2.6, pz);
      light.rotation.y = turn;
      const sign = new Sign(shared, 2.5, 0.62, ({ context, width, write }) => {
        context.textAlign = "center";
        write(name, width / 2, 0.02, 0.19, { bold: true, wide: 2.4 });
      });
      sign.at(px, y + 3.55, pz, turn + Math.PI);
      this.group.add(light, sign.mesh);
      return lamp;
    });

    this.tower = new Tower(host, materials);
    this.tower.group.position.y = y;
    this.group.add(this.tower.group);
    this.orders = new Orders(host, this.tower, y, kit, materials);
    this.group.add(this.orders.group);

    const plate = new Kit();
    plate.add(new CylinderGeometry(LIFT - 0.02, LIFT - 0.1, 0.3, 64), dark, 0, -0.15, 0);
    plate.add(new TorusGeometry(LIFT - 0.1, 0.05, 8, 80).rotateX(Math.PI / 2), brass, 0, 0, 0);
    plate.build(this.lift);
    const ring = new Mesh(new TorusGeometry(1.5, 0.018, 6, 80).rotateX(Math.PI / 2), createGlow(shared, 0xaed8ff, 1.2));
    ring.position.y = 0.012;
    this.lift.add(ring);
    this.lift.position.y = TOP;
    this.group.add(this.lift);
    this.solids.push(...kit.solids);
    kit.build(this.group);
    // Nobody falls off the platform down there, or out of the lift.
    this.rail = Array.from({ length: 28 }, (_, i) => {
      const turn = (i / 28) * Math.PI * 2;
      const out = PLATFORM + 0.15;
      return {
        x: Math.sin(turn) * out,
        z: Math.cos(turn) * out,
        wide: 0.78,
        deep: 0.2,
        yaw: turn,
        bottom: HALL.floor - 9,
        top: HALL.floor + 5,
      };
    });
    this.solids.push(
      { x: 0, z: 0, wide: PLATFORM, deep: 0, round: true, bottom: HALL.floor - 3, top: HALL.floor },
      ...this.rail,
    );
    this.glows.push(
      { at: new Vector3(0, y + 5, 3), strength: 0.7 },
      { at: new Vector3(1.6, HALL.floor + 4.6, 2.6), strength: 0.85, bare: true },
    );

    this.things = [
      ...this.orders.things,
      {
        id: "lift",
        at: new Vector3(0, TOP + 1, 0),
        reach: 2.5,
        label: () => (this.stage === "closed" && story.ready ? "Go down" : undefined),
        use: () => this.begin(),
      },
      {
        id: "approve",
        at: new Vector3(0, HALL.floor + 1, 0),
        reach: 20,
        label: () => (this.stage === "asking" ? "Approve the release" : undefined),
        use: () => this.approve(),
      },
    ];
  }

  /** Somebody is under the lake, or on the way. */
  get below() {
    return this.stage !== "closed" && this.stage !== "risen";
  }

  get depth() {
    return this.floor.top;
  }

  /** What the panes show: the valley from the island, as it is now. */
  look(renderer: WebGLRenderer, scene: Scene) {
    const { visible } = this.hall.group;
    this.hall.group.visible = false;
    this.eye.update(renderer, scene);
    this.hall.group.visible = visible;
    this.air.dream.value = this.eye.renderTarget.texture;
  }

  set simple(simple: boolean) {
    this.hall.simple = simple;
  }

  private go(stage: Stage) {
    this.stage = stage;
    this.time = 0;
    this.onStage?.(stage);
  }

  begin() {
    if (this.stage !== "closed" || !this.story.ready) return;
    this.hall.group.visible = true;
    this.host.say(...gate.down);
    this.go("down");
  }

  approve() {
    if (this.stage !== "asking") return;
    this.host.sound?.rise();
    this.host.say(gate.approved);
    this.go("up");
  }

  /** Takes whoever approved to the middle of the lift, and up with it, however slow the computer is. */
  private carry(delta: number, top: number) {
    const { walker } = this.host;
    const out = Math.hypot(walker.x, walker.z);
    const inside = LIFT - 0.9;
    if (out > inside) {
      const share = (this.time > 1.4 ? inside : out + (inside - out) * Math.min(1, delta * 4)) / out;
      walker.x *= share;
      walker.z *= share;
    }
    if (this.time < 1.4 || walker.y >= top) return;
    walker.y = top;
    walker.vy = 0;
    walker.grounded = true;
  }

  /** Everything they say while they look at somebody. */
  private get speech() {
    return [...gate.turned, ...this.story.facts.slice(0, 4), ...gate.facts, ...gate.ask];
  }

  update(delta: number) {
    this.time += delta;
    this.tower.group.visible = this.stage !== "work" && this.stage !== "turned" && this.stage !== "asking";
    if (this.stage === "risen" || (this.stage === "up" && this.depth > -14)) this.tower.release(delta);
    if (this.tower.group.visible) {
      this.tower.update(delta);
      this.orders.update(delta);
    }
    this.orders.group.visible = this.tower.group.visible;
    const { time, air, host, story } = this;
    checks.forEach(({ id }, index) => {
      const lit = story.passed.has(id);
      this.lamps[index]?.color.setHex(lit ? 0x59d99a : 0x8a3324).multiplyScalar(lit ? 2.1 : 0.7);
    });
    let top = TOP;
    switch (this.stage) {
      case "down": {
        top = TOP + (HALL.floor + 0.02 - TOP) * smooth(Math.min(1, time / DOWN));
        if (time > DOWN + 0.6) this.go("work");
        break;
      }
      case "work": {
        top = HALL.floor + 0.02;
        if (time < 3.4) break;
        host.sound?.stop();
        this.wait = 1.5;
        this.go("turned");
        break;
      }
      case "turned": {
        top = HALL.floor + 0.02;
        air.busy.value = Math.max(0, 1 - time * 1.6);
        const before = air.turned.value;
        air.turned.value = Math.min(1, Math.max(0, (time - 1.3) / 0.55));
        if (before === 0 && air.turned.value > 0) {
          host.sound?.turn();
          host.say(...this.speech);
          this.wait = this.speech.reduce((sum, line) => sum + reading(line), 0);
        }
        if (time > 2 && time - 1.3 > this.wait) this.go("asking");
        break;
      }
      case "asking":
        top = HALL.floor + 0.02;
        break;
      case "up": {
        const share = Math.max(0, Math.min(1, (time - 1.6) / UP));
        top = HALL.floor + 0.02 + (TOP - HALL.floor - 0.02) * smooth(share);
        air.busy.value = 0;
        if (share === 1) {
          this.hall.group.visible = false;
          this.go("risen");
        }
        break;
      }
      default:
    }
    if (this.stage === "up") this.carry(delta, top);
    this.floor.top = top;
    this.lift.position.y = top;
    // Whatever happened on the way, nobody stays under the lake.
    if (this.stage === "risen" && host.walker.y < -12) host.walker.place(0, 0);
    const { x, y, z } = host.walker;
    air.target.value.set(x, y - HALL.floor + 1.6, z);
  }
}
