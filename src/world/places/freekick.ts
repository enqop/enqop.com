import {
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { freekick as lines, type Mutator, mutators } from "@/content/arcade";
import { skin } from "../air";
import { createGlow, type Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Thing } from "../thing";

const GOAL = { far: 14.5, wide: 3.1, high: 2.35 };
const WALL = 6;
const BALLS = 48;
const DOTS = 16;
const PULL = 9.8;
const PINK = 0xb4126a;

interface Ball {
  at: Vector3;
  speed: Vector3;
  curl: number;
  live: boolean;
  scored: boolean;
  age: number;
}

/**
 * Free Kick Overload, small enough for a clearing: aim around the wall, score, and take a change that stays. Everything
 * is counted from the ball, to the right and away from whoever shoots.
 */
export class FreeKick {
  readonly group = new Group();
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly field = new Group();
  private readonly balls: Ball[];
  private readonly mesh: InstancedMesh;
  private readonly path: InstancedMesh;
  private readonly keeper = new Group();
  private readonly board: Sign;
  private readonly grass: Sign;
  private readonly has = new Map<Mutator["id"], number>();
  private state: "aim" | "fly" | "pick" = "aim";
  private offer: [Mutator, Mutator] = [mutators[0], mutators[1]];
  private aim = 0;
  private time = 0;
  private side = 0;
  private wait = 0;
  private goals = 0;
  private kicks = 0;
  private best = 0;
  private lives = 3;
  private now = 0;

  constructor(host: Host, kit: Kit, { iron }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.pitch;
    const floor = y + 0.05;
    // Whoever comes from the arcade looks at the goal.
    const [dx, dz] = [-0.925, 0.38];
    const yaw = Math.atan2(-dx, -dz);
    const from = new Vector3(x - dx * 7.5, floor, z - dz * 7.5);
    this.field.position.copy(from);
    this.field.rotation.y = yaw;
    this.group.add(this.field);
    const world = (u: number, up: number, far: number) =>
      new Vector3(u, up, -far).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(from);

    const grass = new Sign(
      shared,
      15,
      21,
      ({ context, width, height }) => {
        for (let i = 0; i < 7; i++) {
          context.fillStyle = i % 2 ? "#2f9a50" : "#38a95b";
          context.fillRect(0, i * 3, width, 3.02);
        }
        context.strokeStyle = "rgb(255 255 255 / 0.85)";
        context.lineWidth = 0.1;
        context.strokeRect(0.4, 0.8, width - 0.8, height - 1.2);
        context.strokeRect(width / 2 - 5.2, 0.8, 10.4, 6);
        context.strokeRect(width / 2 - 4, 0.8, 8, 2.2);
        context.beginPath();
        context.arc(width / 2, 0.8 + GOAL.far, 0.12, 0, 7);
        context.stroke();
        context.beginPath();
        context.arc(width / 2, 6.1, 2.2, 0.32, Math.PI - 0.32);
        context.stroke();
      },
      { clear: false, density: 60 },
    );
    grass.mesh.rotation.x = -Math.PI / 2;
    grass.mesh.position.set(0, 0.012, -GOAL.far - 0.8 + 21 / 2 + 0.8 - 0.8);
    this.grass = grass;
    this.field.add(grass.mesh);

    const white = createGlow(shared, 0xf2f5fa, 0.9);
    const bar = (long: number, u: number, up: number, across: boolean) => {
      const post = new Mesh(new CylinderGeometry(0.07, 0.07, long, 12), white);
      if (across) post.rotation.z = Math.PI / 2;
      post.position.set(u, up, -GOAL.far);
      this.field.add(post);
    };
    bar(GOAL.high, -GOAL.wide, GOAL.high / 2, false);
    bar(GOAL.high, GOAL.wide, GOAL.high / 2, false);
    bar(GOAL.wide * 2 + 0.14, 0, GOAL.high, true);
    const net = new Sign(shared, GOAL.wide * 2, GOAL.high, ({ context, width, height }) => {
      context.strokeStyle = "rgb(255 255 255 / 0.5)";
      context.lineWidth = 0.018;
      for (let i = 0; i <= 30; i++) {
        context.beginPath();
        context.moveTo((i / 30) * width, 0);
        context.lineTo((i / 30) * width, height);
        context.moveTo(0, (i / 30) * height * 2.6);
        context.lineTo(width, (i / 30) * height * 2.6);
        context.stroke();
      }
    });
    net.mesh.position.set(0, GOAL.high / 2, -GOAL.far - 1.1);
    this.field.add(net.mesh);

    const cloth = (color: number) => skin(new MeshStandardMaterial({ color, roughness: 0.75 }), shared);
    const body = new CapsuleGeometry(0.27, 0.78, 6, 16);
    const head = new SphereGeometry(0.21, 18, 14);
    const [pink, face, yellow] = [cloth(PINK), cloth(0xe0b08e), cloth(0xffd23f)];
    const player = (to: Group, shirt: MeshStandardMaterial, u: number, far: number) => {
      const torso = new Mesh(body, shirt);
      torso.position.set(u, 0.68, -far);
      const skull = new Mesh(head, face);
      skull.position.set(u, 1.42, -far);
      for (const mesh of [torso, skull]) mesh.castShadow = true;
      to.add(torso, skull);
    };
    for (const u of [-0.62, 0, 0.62]) player(this.field, pink, u, WALL);
    player(this.keeper, yellow, 0, 0);
    for (const side of [-1, 1]) {
      const arm = new Mesh(new CapsuleGeometry(0.09, 0.5, 4, 10), yellow);
      arm.position.set(side * 0.42, 1.12, 0);
      arm.rotation.z = side * -0.9;
      const glove = new Mesh(new SphereGeometry(0.14, 12, 10), cloth(0xff9f1c));
      glove.position.set(side * 0.68, 1.32, 0);
      this.keeper.add(arm, glove);
    }
    this.keeper.position.set(0, 0, -GOAL.far + 0.35);
    this.field.add(this.keeper);

    const leather = skin(new MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, flatShading: true }), shared);
    this.mesh = new InstancedMesh(new IcosahedronGeometry(0.17, 1), leather, BALLS);
    this.path = new InstancedMesh(new SphereGeometry(0.055, 8, 6), createGlow(shared, 0xffd23f, 1.4), DOTS);
    this.mesh.frustumCulled = this.path.frustumCulled = false;
    this.mesh.castShadow = true;
    this.field.add(this.mesh, this.path);
    this.balls = Array.from({ length: BALLS }, () => ({
      at: new Vector3(),
      speed: new Vector3(),
      curl: 0,
      live: false,
      scored: false,
      age: 0,
    }));

    this.board = new Sign(
      shared,
      10,
      3.7,
      ({ context, width, height, write }) => {
        context.fillStyle = "#1b1f4b";
        context.fillRect(0, 0, width, height);
        context.fillStyle = "#ff9f1c";
        context.fillRect(0, height - 0.14, width, 0.14);
        context.save();
        context.transform(1, 0, -0.16, 1, 0.5, 0);
        write("FREE KICK OVERLOAD", 0.45, 0.34, 0.76, { bold: true, color: "#ffd23f", wide: 20 });
        context.restore();
        write(`Goals ${this.goals}`, 0.45, 1.62, 0.46, { bold: true, color: "#ffffff" });
        write(`Best ${this.best}`, 3.1, 1.62, 0.46, { bold: true, color: "#aab2e0" });
        write("Lives", 5.7, 1.62, 0.46, { bold: true, color: "#aab2e0" });
        for (let i = 0; i < 3; i++) {
          context.beginPath();
          context.arc(7.5 + i * 0.6, 1.95, 0.19, 0, 7);
          context.fillStyle = i < this.lives ? "#46c56f" : "#363c78";
          context.fill();
        }
        const kept = mutators
          .filter(({ id }) => this.has.has(id))
          .map(({ id, name }) => `${name} ×${this.has.get(id)}`);
        write(kept.length ? kept.join("   ") : "Score, and choose a change that stays", 0.45, 2.6, 0.36, {
          color: kept.length ? "#ffd23f" : "#ffffff",
          wide: width - 0.8,
        });
      },
      { clear: false, density: 130 },
    );
    this.board.mesh.position.set(0, 5.2, -GOAL.far - 3.6);
    this.field.add(this.board.mesh);
    for (const side of [-1, 1]) {
      const post = world(side * 4.6, 0, GOAL.far + 3.8);
      kit.block([0.26, 4.2, 0.26], iron, post.x, y - 0.6, post.z, yaw);
      const mast = world(side * 8, 0, 4);
      kit.block([0.2, 7.6, 0.2], iron, mast.x, y - 0.6, mast.z, yaw);
      const lamp = world(side * 8, 7.2, 4);
      kit.box([1.3, 0.5, 0.3], createGlow(shared, 0xf4f8ff, 1.9), lamp.x, lamp.y, lamp.z, yaw);
      this.glows.push({ at: world(side * 6.4, 5.6, 6), strength: 1.2, bare: true });
    }
    const stand = world(0, 1, -0.9);
    this.things = [
      {
        id: "kick",
        at: stand,
        reach: 2.7,
        label: () => (this.state === "aim" ? "Shoot" : this.state === "pick" ? this.offer[0].name : undefined),
        detail: () =>
          this.state === "pick"
            ? `${this.offer[0].name}: ${this.offer[0].about}. ${this.offer[1].name}: ${this.offer[1].about}.`
            : undefined,
        use: () => (this.state === "aim" ? this.shoot() : this.take(0)),
        other: {
          label: () => (this.state === "pick" ? this.offer[1].name : ""),
          use: () => this.state === "pick" && this.take(1),
        },
      },
    ];
  }

  private count(id: Mutator["id"]) {
    return this.has.get(id) ?? 0;
  }

  /** The way that a ball takes. It leaves on one side of the wall, and comes back on the other. */
  private kick(aim: number, spread = 0) {
    const goal = aim * (GOAL.wide - 0.35) + spread;
    const curl = -Math.sign(aim || 1) * (5.5 + this.count("curl") * 2.6);
    const seconds = 1.05;
    const across = goal / seconds - (curl * seconds) / 2;
    const high = 1.15 + 0.5 * Math.cos(aim * 5);
    return {
      curl,
      speed: new Vector3(across, high / seconds + (PULL * seconds) / 2, -GOAL.far / seconds),
    };
  }

  private shoot() {
    const { host } = this;
    this.state = "fly";
    this.wait = 0;
    this.now = 0;
    this.kicks++;
    host.walker.heading = this.field.rotation.y;
    host.turn(this.field.rotation.y, -0.2);
    host.act("press");
    host.sound?.shoot();
    for (const ball of this.balls) ball.live = false;
    const many = Math.min(9, 1 + this.count("multi") * 2);
    for (let i = 0; i < many; i++) {
      const off = i ? Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 0.85 : 0;
      this.launch(new Vector3(0, 0.2, 0), this.kick(this.aim, off));
    }
  }

  private launch(at: Vector3, { curl, speed }: { curl: number; speed: Vector3 }) {
    const free = this.balls.find(({ live }) => !live);
    if (!free) return;
    free.at.copy(at);
    free.speed.copy(speed);
    Object.assign(free, { curl, live: true, scored: false, age: 0 });
  }

  private take(index: 0 | 1) {
    const { id } = this.offer[index];
    this.has.set(id, this.count(id) + 1);
    this.state = "aim";
    this.host.sound?.mend();
    this.host.act("cheer");
    this.board.write();
  }

  /** All balls have come to rest, or it has taken long enough. */
  private judge() {
    const { host } = this;
    if (this.now) {
      this.goals += this.now;
      this.best = Math.max(this.best, this.goals);
      this.state = "pick";
      const first = (this.kicks * 2 + this.goals) % mutators.length;
      this.offer = [
        mutators[first] ?? mutators[0],
        mutators[(first + 1 + (this.kicks % 3)) % mutators.length] ?? mutators[1],
      ];
      if (this.offer[0] === this.offer[1]) this.offer[1] = mutators.find((one) => one !== this.offer[0]) ?? mutators[1];
      host.say(this.kicks === 1 ? lines.first : this.now > 3 ? lines.many(this.now) : lines.goal);
      host.note("kick", "You bent a ball around a wall.");
    } else {
      this.lives--;
      this.state = "aim";
      if (this.lives > 0) host.say(lines.missed);
      else {
        host.say(lines.over(this.goals));
        this.lives = 3;
        this.goals = this.kicks = 0;
        this.has.clear();
      }
    }
    this.board.write();
  }

  private fly(ball: Ball, delta: number) {
    const { at, speed } = ball;
    const { host } = this;
    const size = 0.17 * this.size;
    const before = at.z;
    ball.age += delta;
    if (ball.age < 1.4 && !ball.scored) speed.x += ball.curl * delta;
    speed.y -= PULL * delta;
    at.addScaledVector(speed, delta);
    const passes = (far: number) => before > -far && at.z <= -far;
    // Three people who don’t jump.
    if (passes(WALL) && Math.abs(at.x) < 0.95 + size && at.y < 1.62 + size * 0.5) {
      speed.z *= -0.35;
      at.z = -WALL + 0.05;
      host.sound?.bounce(0.6);
      this.split(ball);
    }
    if (passes(GOAL.far - 0.35) && !ball.scored) {
      const off = at.x - this.keeper.position.x;
      if (Math.abs(off) < 0.72 + size && at.y < 1.75) {
        speed.z *= -0.45;
        speed.x += off * 4;
        at.z = -GOAL.far + 0.4;
        host.sound?.bounce(0.9);
        this.split(ball);
      }
    }
    if (passes(GOAL.far) && !ball.scored) {
      const in_ = Math.abs(at.x) < GOAL.wide - 0.06 && at.y < GOAL.high - 0.06;
      if (in_) {
        ball.scored = true;
        this.now++;
        speed.multiplyScalar(0.25);
        host.sound?.swish();
        if (this.now === 1) host.sound?.crowd();
      }
    }
    if (ball.scored && at.z < -GOAL.far - 0.95) {
      at.z = -GOAL.far - 0.95;
      speed.z = 0;
    }
    if (at.y < size) {
      at.y = size;
      if (speed.y < -1.2) {
        host.sound?.bounce(Math.min(0.7, -speed.y / 12));
        this.split(ball);
      }
      speed.y = speed.y < -1.2 ? -speed.y * 0.55 : 0;
      speed.x *= 0.93;
      speed.z *= 0.93;
    }
  }

  /** With Swarm, every bounce makes one more. */
  private split(ball: Ball) {
    if (!this.count("swarm") || ball.scored) return;
    if (this.balls.filter(({ live }) => live).length > 8 + this.count("swarm") * 12) return;
    const speed = ball.speed.clone();
    speed.x += (Math.random() - 0.5) * 5;
    speed.z -= 2 + Math.random() * 5;
    speed.y = Math.abs(speed.y) * 0.5 + 3;
    this.launch(ball.at.clone(), { curl: 0, speed });
  }

  private get size() {
    return 1 + this.count("big") * 0.55;
  }

  update(delta: number) {
    const { state, keeper } = this;
    this.grass.mesh.material.color.setScalar(0.28 + this.host.shared.day.value * 1.1);
    this.time += delta;
    if (state === "aim") this.aim = Math.sin(this.time * 1.25) * 0.98;
    const slow = 0.62 ** this.count("sleepy");
    // The keeper waits in the middle, sees the ball a little late, and goes for it.
    let goal = Math.sin(this.time * 0.9) * 0.9;
    let quick = 1.4;
    if (state === "fly") {
      const next = this.balls.filter(({ live, scored }) => live && !scored).sort((a, b) => a.at.z - b.at.z)[0];
      if (next) goal = Math.max(-GOAL.wide + 0.4, Math.min(GOAL.wide - 0.4, next.at.x + next.speed.x * 0.12));
      quick = this.wait > 0.34 ? 2.5 * slow : 0;
    }
    const step = Math.max(-quick * delta, Math.min(quick * delta, goal - this.side));
    this.side += step;
    keeper.position.x = this.side;
    keeper.rotation.z += (-(step / Math.max(delta, 1e-4)) * 0.2 - keeper.rotation.z) * Math.min(1, delta * 8);
    if (state === "fly") {
      this.wait += delta;
      for (let i = 0; i < 3; i++) for (const ball of this.balls) if (ball.live) this.fly(ball, delta / 3);
      if (this.wait > (this.count("swarm") ? 3.6 : 2.4)) this.judge();
    }
    const [all, turn, size, at] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3()];
    this.balls.forEach((ball, index) => {
      const rests = index === 0 && this.state !== "fly";
      at.copy(rests ? at.set(0, 0.17 * this.size, 0) : ball.at);
      turn.setFromAxisAngle(size.set(1, 0, 0), rests ? 0 : -ball.age * 11);
      const shown = this.state === "fly" ? ball.live : rests;
      this.mesh.setMatrixAt(index, all.compose(at, turn, size.setScalar(shown ? this.size : 0)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    const near = Math.hypot(this.host.walker.x - this.field.position.x, this.host.walker.z - this.field.position.z) < 5;
    this.path.visible = this.state === "aim" && near;
    if (!this.path.visible) return;
    const { curl, speed } = this.kick(this.aim);
    for (let i = 0; i < DOTS; i++) {
      const t = ((i + 1) / DOTS) * 1.05;
      at.set(speed.x * t + (curl * t * t) / 2, 0.2 + speed.y * t - (PULL * t * t) / 2, speed.z * t);
      this.path.setMatrixAt(i, all.compose(at, turn.identity(), size.setScalar(1 - (i / DOTS) * 0.5)));
    }
    this.path.instanceMatrix.needsUpdate = true;
  }
}
