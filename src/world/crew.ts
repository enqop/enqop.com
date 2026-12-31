import { Group, Vector3 } from "three";
import { crew as lines } from "@/content/lines";
import type { Change } from "./glitches";
import { Sign } from "./kit";
import type { Lamps } from "./lamps";
import type { Land } from "./land";
import { People, type Person } from "./people";
import { Sparks } from "./sparks";
import type { Host, Thing } from "./thing";
import { turnTo } from "./walker";

const HURRY = 4.6;
/** Seconds between two lamps that break on their own. */
const PEACE = [38, 70] as const;

/** What happens to something that is broken, in this order. The one who repairs it never reviews it. */
export type Step = "dark" | "coming" | "repair" | "review" | "again" | "check" | "live" | "leaving";

interface Agent extends Person {
  /** Where they were before, and go back to. */
  home: Vector3;
}

/** Three agents who keep the lamps going. One repairs, one helps, and one only looks at what the others did. */
export class Crew {
  readonly group = new Group();
  readonly people: People;
  readonly thing: Thing;
  onChange: ((change: Change) => void) | undefined;
  /** What they are at, or nothing. */
  step: Step | undefined;
  private readonly host: Host;
  private readonly lamps: Lamps;
  private readonly land: Land;
  private readonly agents: Agent[];
  private readonly sign: Sign;
  private readonly sparks: Sparks;
  private index = 0;
  private time = 0;
  private peace = 26;
  /** Somebody put it out on purpose. */
  private kicked = false;
  private number = 0;
  private readonly at = new Vector3();

  constructor(host: Host, lamps: Lamps) {
    this.host = host;
    this.lamps = lamps;
    this.land = host.land;
    this.people = new People(host.shared, 3, true);
    this.agents = Array.from({ length: 3 }, () => ({
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      awake: 0,
      here: 0,
      carries: false,
      home: new Vector3(),
    }));
    this.sparks = new Sparks(host.shared);
    this.sign = new Sign(
      host.shared,
      3.5,
      1.02,
      ({ context, width, height, write }) => {
        const { step } = this;
        const said = step && lines.steps[step];
        context.fillStyle = "rgb(6 8 11 / 0.86)";
        context.beginPath();
        context.roundRect(0, 0, width, height, 0.12);
        context.fill();
        context.fillStyle = said?.color ?? "#8fd8ff";
        context.fillRect(0, 0.16, 0.05, height - 0.32);
        write(`Lamp ${this.index + 1}`, 0.22, 0.13, 0.17, { mono: true, color: "#9aa5b5" });
        write(said?.text ?? "", 0.22, 0.42, 0.235, { bold: true, color: said?.color ?? "#e9ecf2" });
      },
      { density: 220 },
    );
    this.sign.mesh.visible = false;
    this.group.add(this.people.mesh, this.sparks.points, this.sign.mesh);
    this.thing = {
      id: "lamp",
      at: this.at,
      reach: 1.45,
      label: () => (this.step === undefined && this.under() >= 0 ? "Kick this lamp" : undefined),
      use: () => {
        const index = this.under();
        if (index < 0) return;
        host.act("kick");
        this.breaks(index, true);
      },
    };
  }

  /** The lamp that somebody stands at. */
  private under() {
    const { x, y, z } = this.host.walker;
    return this.lamps.posts.findIndex((post) => Math.hypot(post.x - x, post.z - z) < 1.45 && Math.abs(post.y - y) < 2);
  }

  private get lamp() {
    return this.lamps.posts[this.index] ?? this.at;
  }

  private go(step: Step) {
    this.step = step;
    this.time = 0;
    this.sign.write();
  }

  breaks(index: number, kicked = false) {
    if (this.step !== undefined || !this.lamps.posts[index]) return;
    this.index = index;
    this.kicked = kicked;
    this.go("dark");
    const { lamp, host } = this;
    host.sound?.clack(0.6);
    this.sparks.at(lamp.x, lamp.y + 3.3, lamp.z, 0.5);
    // They come from the road, and from both sides.
    this.agents.forEach((agent, i) => {
      for (let turn = 0; turn < 12; turn++) {
        const way = i * 2.1 + turn * 0.7 + index;
        agent.home.set(lamp.x + Math.sin(way) * 15, 0, lamp.z + Math.cos(way) * 15);
        if (this.land.height(agent.home.x, agent.home.z) > 1.2) break;
      }
      Object.assign(agent, { x: agent.home.x, z: agent.home.z, here: 0, awake: 0, carries: i === 2 });
    });
  }

  /** A lamp breaks that somebody can see from where they are. */
  private wear(yaw: number) {
    const { x, z } = this.host.walker;
    const seen = this.lamps.posts.findIndex((post) => {
      const [dx, dz] = [post.x - x, post.z - z];
      const far = Math.hypot(dx, dz);
      return far > 12 && far < 32 && (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / far > 0.8;
    });
    if (seen >= 0) this.breaks(seen);
  }

  /** Walks there, and says whether somebody has arrived. */
  private walk(agent: Agent, x: number, z: number, delta: number) {
    const [dx, dz] = [x - agent.x, z - agent.z];
    const far = Math.hypot(dx, dz);
    if (far < 0.12) return true;
    const step = Math.min(far, HURRY * delta);
    agent.x += (dx / far) * step;
    agent.z += (dz / far) * step;
    agent.yaw += turnTo(agent.yaw, Math.atan2(-dx, -dz)) * Math.min(1, delta * 9);
    return false;
  }

  private face(agent: Agent, to: { x: number; z: number }, delta: number) {
    agent.yaw += turnTo(agent.yaw, Math.atan2(agent.x - to.x, agent.z - to.z)) * Math.min(1, delta * 6);
  }

  update(delta: number, yaw: number, quiet: boolean) {
    const { host, lamps } = this;
    this.sparks.update(delta);
    const near = this.under();
    const post = lamps.posts[near];
    if (post) this.at.set(post.x, post.y + 1.3, post.z);
    const { step } = this;
    this.sign.mesh.visible = step !== undefined && step !== "leaving";
    if (step === undefined) {
      this.peace -= delta;
      if (this.peace > 0 || !quiet) return;
      this.peace = PEACE[0] + Math.random() * (PEACE[1] - PEACE[0]);
      return this.wear(yaw);
    }
    this.time += delta;
    const { time, lamp, index } = this;
    this.sign.at(lamp.x, lamp.y + 4.55, lamp.z, Math.atan2(host.walker.x - lamp.x, host.walker.z - lamp.z));

    // Two at the lamp, and the third a few steps away until it is their turn.
    const [first, second, third] = this.agents;
    if (!first || !second || !third) return;
    const inward = Math.atan2(-lamp.x, -lamp.z);
    const beside = (turn: number, far: number) =>
      [lamp.x + Math.sin(inward + turn) * far, lamp.z + Math.cos(inward + turn) * far] as const;
    const leaving = step === "leaving";
    const reviews = step === "review" || step === "check";
    const goals = leaving
      ? this.agents.map(({ home }) => [home.x, home.z] as const)
      : [
          reviews ? beside(1.9, 2.4) : beside(0.9, 0.75),
          reviews ? beside(-2.1, 2.6) : beside(-0.8, 0.8),
          reviews ? beside(0, 0.95) : beside(0.1, 3.4),
        ];
    let there = 0;
    this.agents.forEach((agent, i) => {
      const goal = goals[i] ?? [agent.x, agent.z];
      if (step !== "dark" && this.walk(agent, goal[0], goal[1], delta)) {
        there++;
        // When it is done, they look at whoever was watching.
        const watch = step === "live" && Math.hypot(host.walker.x - agent.x, host.walker.z - agent.z) < 12;
        this.face(agent, watch ? host.walker : lamp, delta);
        agent.awake += ((watch ? 1 : 0) - agent.awake) * Math.min(1, delta * 5);
      }
      const here = step === "dark" || (leaving && (there > 0 || time > 2.6)) ? 0 : 1;
      agent.here = Math.max(0, Math.min(1, agent.here + (here ? delta : -delta) * 1.7));
      agent.y = this.land.height(agent.x, agent.z);
      this.people.set(i, agent);
    });
    const arrived = there === this.agents.length;

    switch (step) {
      case "dark": {
        // It fights for a moment.
        lamps.dim(index, time < 0.9 && Math.sin(time * 57) > 0.1 ? 0.7 : 0);
        if (time > (this.kicked ? 1.6 : 2.4)) this.go("coming");
        break;
      }
      case "coming":
        if (arrived || time > 9) this.go("repair");
        break;
      case "repair":
      case "again": {
        const long = step === "repair" ? 3.6 : 2.6;
        if (!this.sparks.busy && time < long - 0.5) {
          this.sparks.at(lamp.x, lamp.y + 1 + Math.random() * 0.5, lamp.z, 0.22 + Math.random() * 0.3);
          if (Math.hypot(host.walker.x - lamp.x, host.walker.z - lamp.z) < 26) host.sound?.weld();
        }
        if (time > long) this.go(step === "repair" ? "review" : "check");
        break;
      }
      case "review":
        // The first try is never good enough. It is why there is a second pair of eyes.
        lamps.dim(index, Math.sin(time * 31) * Math.sin(time * 13) > 0.1 ? 0.55 : 0.12);
        if (arrived && time > 3.4) {
          host.sound?.tick(false);
          this.go("again");
          lamps.dim(index, 0);
        }
        break;
      case "check":
        lamps.dim(index, Math.min(1, time * 1.4));
        if (arrived && time > 2.6) {
          host.sound?.mend();
          this.go("live");
          this.number++;
          this.onChange?.({ number: this.number, live: true, what: `Repair lamp ${index + 1}`, state: lines.live });
          if (this.kicked) {
            host.say(...lines.kicked);
            host.find("lamp");
          }
        }
        break;
      case "live":
        if (time > 3.2) this.go("leaving");
        break;
      case "leaving":
        if (this.agents.every(({ here }) => here === 0)) this.step = undefined;
    }
  }
}
