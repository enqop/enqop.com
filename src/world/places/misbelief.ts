import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  type MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { misbelief as lines } from "@/content/lines";
import { beliefs, lab } from "@/content/misbelief";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";

const OUT = 18.5;
const [WIDE, TALL, DEEP] = [5, 9.4, 1.2];
/** Towards the road, where nothing stands. */
const OPEN = Math.atan2(12, 12);
/** The belief that this lab is about. */
const WRONG = 2;
const [RED, GREEN, BLUE] = [new Color(3, 0.35, 0.2), new Color(0.5, 2.2, 1.2), new Color(0.6, 1.5, 2.4)];
const INK = { text: "#e9ecf2", quiet: "#9aa5b5", red: "#ff8375", green: "#8fe3ba" };

interface Stone {
  body: Group;
  solid: Solid;
  /** From 0 for standing to 1 for on its back. */
  fallen: number;
  falls: boolean;
  speed: number;
  rock: number;
  light: MeshBasicMaterial;
}
/** A request on its way through the system. */
interface Request {
  mesh: Mesh<SphereGeometry, MeshBasicMaterial>;
  id: number;
  /** Meters from the desk. Below 0 it hasn’t left yet. */
  way: number;
  back: boolean;
  told: boolean;
}

/** Where things stand, in meters from the desk towards the letters. */
const [SIGNED, OWNER, LETTERS] = [3.4, 7, 10.6];

/**
 * A lab from Misbelief, large enough to walk through: a system that somebody attacks, looks into and repairs. The nine
 * stones around it are the beliefs, and one of them is why the attack works.
 */
export class Misbelief implements Place {
  readonly group = new Group();
  readonly solids: Solid[];
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly stones: Stone[];
  private readonly screen: Sign;
  private readonly requests: Request[];
  private readonly check: Group;
  private readonly frame: MeshBasicMaterial;
  private readonly doors: MeshBasicMaterial[] = [];
  private readonly letters: MeshBasicMaterial[] = [];
  private readonly from: Vector3;
  private readonly along: Vector3;
  /** 0 attack, 1 look inside, 2 find the belief, 3 repair, 4 done. */
  private step = 0;
  private shown: "start" | "mine" | "theirs" | "wrong" | "tested" = "start";
  private stopped = 0;
  private raised = 0;
  private wrong = 0;
  private time = 0;

  constructor(host: Host, { stone, pale, iron, dark }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.misbelief;
    const kit = new Kit();
    kit.add(new CylinderGeometry(9.4, 9.7, 0.5, 72), stone, x, y - 0.12, z);
    kit.solids.push({ x, z, wide: 9.4, deep: 0, round: true, bottom: y - 1, top: y + 0.13 });
    const floor = y + 0.13;
    // From the road towards the back: the desk, the two checks, and the letters.
    this.along = new Vector3(-Math.sin(OPEN), 0, Math.cos(OPEN));
    const { along } = this;
    const across = new Vector3(-along.z, 0, along.x);
    const facing = Math.atan2(-along.x, -along.z);
    const local = (v: number, up = 0, u = 0) =>
      new Vector3(x, floor + up, z).addScaledVector(along, v - 5.6).addScaledVector(across, u);
    this.from = local(0, 1.3);

    const desk = local(0);
    kit.block([2, 1.15, 0.7], dark, desk.x, floor - 0.02, desk.z, facing, 0.08);
    const path = local(LETTERS / 2);
    const line = new Mesh(new BoxGeometry(0.5, 0.012, LETTERS), createGlow(shared, 0x5f7f9c, 0.35));
    line.position.set(path.x, floor + 0.01, path.z);
    line.rotation.y = facing;
    this.group.add(line);

    /** A frame that a request has to go through, with the question that it asks. */
    const gate = (v: number, u: number, name: string, about: string, to: Group) => {
      const at = local(v);
      const beside = local(v, 1.55, u);
      const light = createGlow(shared, 0xffffff, 1);
      const arch = new Mesh(new TorusGeometry(1.35, 0.07, 8, 44), light);
      arch.position.set(at.x, floor + 1.45, at.z);
      arch.rotation.y = facing;
      const sign = new Sign(
        shared,
        3.4,
        0.9,
        ({ context, width, write }) => {
          context.textAlign = "center";
          write(name, width / 2, 0.02, 0.32, { bold: true });
          write(about, width / 2, 0.46, 0.22, { color: INK.quiet });
        },
        { sky: true },
      );
      sign.at(beside.x, beside.y, beside.z, facing);
      to.add(arch, sign.mesh);
      return light;
    };
    this.doors.push(gate(SIGNED, -3, "Who are you?", "Signed in", this.group));
    // The second question is missing, and only its place is there.
    this.check = new Group();
    this.doors.push(gate(OWNER, 3, "Is it yours?", "Owner of the letter", this.check));
    const hole = local(OWNER);
    this.frame = createGlow(shared, 0xff3a24, 0);
    for (let i = 0; i < 18; i++) {
      const turn = (i / 18) * Math.PI * 2;
      const piece = new Mesh(new BoxGeometry(0.2, 0.05, 0.05), this.frame);
      piece.position
        .copy(hole)
        .addScaledVector(across, Math.cos(turn) * 1.35)
        .setY(floor + 1.45 + Math.sin(turn) * 1.35);
      piece.rotation.set(0, facing, turn + Math.PI / 2, "YXZ");
      this.group.add(piece);
    }
    this.group.add(this.check);

    // Two letters, and they belong to different people.
    for (const [index, { id, to }] of [lab.mine, lab.theirs].entries()) {
      const u = index ? 1.5 : -1.5;
      const at = local(LETTERS, 0, u);
      kit.block([1.7, 1, 1.2], dark, at.x, floor - 0.02, at.z, facing, 0.08);
      const light = createGlow(shared, 0xffffff, 0.5);
      const letter = new Mesh(new BoxGeometry(1.1, 0.75, 0.07), light);
      letter.position.set(at.x, floor + 1.55, at.z);
      letter.rotation.y = facing;
      const sign = new Sign(shared, 2, 0.9, ({ context, width, write }) => {
        context.textAlign = "center";
        write(String(id), width / 2, 0, 0.42, { bold: true, mono: true });
        write(to, width / 2, 0.52, 0.22, { color: INK.quiet });
      });
      const over = local(LETTERS - 0.7, 0.45, u);
      sign.at(over.x, over.y, over.z, facing);
      this.group.add(letter, sign.mesh);
      this.letters.push(light);
    }

    const back = local(LETTERS + 2.3);
    this.screen = new Sign(shared, 12.4, 5.9, (pen) => this.draw(pen), { clear: false, density: 150 });
    this.screen.at(back.x, floor + 6.4, back.z, facing);
    const behind = local(LETTERS + 2.5);
    kit.box([12.8, 6.3, 0.3], dark, behind.x, floor + 3.25, behind.z, facing, 0.12);
    for (const side of [-1, 1]) {
      const post = local(LETTERS + 2.6, 0, side * 5.4);
      kit.block([0.3, 3.7, 0.3], iron, post.x, floor - 0.3, post.z, facing);
    }
    // The name can be read from the road.
    const entry = local(-4.6);
    const name = new Sign(
      shared,
      11,
      2.3,
      ({ context, width, write }) => {
        context.textAlign = "center";
        write(lab.title, width / 2, 0, 1.15, { bold: true });
        write(lab.about, width / 2, 1.5, 0.48, { color: "#c9d2df" });
      },
      { sky: true },
    );
    name.at(entry.x, floor + 8.6, entry.z, facing);
    for (const side of [-1, 1]) {
      const post = local(-4.6, 0, side * 5.7);
      kit.block([0.24, 10.4, 0.24], iron, post.x, y - 0.5, post.z, facing);
    }
    const bar = local(-4.6);
    kit.box([11.6, 0.12, 0.12], iron, bar.x, floor + 7.2, bar.z, facing);

    this.stones = beliefs.map((belief, index) => {
      const turn = OPEN + ((index + 1) / (beliefs.length + 1)) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(turn) * OUT, z - Math.cos(turn) * OUT];
      const towards = Math.atan2(x - px, z - pz);
      // It turns around the edge that is farther away.
      const body = new Group();
      body.position.set(px - Math.sin(towards) * (DEEP / 2), y - 0.4, pz - Math.cos(towards) * (DEEP / 2));
      body.rotation.set(0, towards, 0, "YXZ");
      const parts = new Kit();
      parts.box([WIDE, TALL, DEEP], index % 2 ? stone : pale, 0, 0, DEEP / 2, 0, 0.14);
      parts.build(body);
      const light = createGlow(shared, 0xff3a24, 0);
      const seam = new Mesh(new CylinderGeometry(0.05, 0.05, WIDE - 0.5, 8).rotateZ(Math.PI / 2), light);
      seam.position.set(0, 0.52, DEEP + 0.03);
      const sign = new Sign(shared, WIDE - 0.7, 5.6, ({ context, width, write }) => {
        context.textAlign = "center";
        const color = index % 2 ? "#ffffff" : "#14161b";
        write("Belief", width / 2, 0.05, 0.3, { color });
        write(belief, width / 2, 0.5, 0.68, { bold: true, wide: width - 0.1, color });
      });
      sign.at(0, TALL - 3.7, DEEP + 0.02);
      body.add(seam, sign.mesh);
      this.group.add(body);
      const solid: Solid = { x: px, z: pz, wide: WIDE / 2, deep: DEEP / 2, yaw: towards, bottom: y - 1, top: y + TALL };
      kit.solids.push(solid);
      return { body, solid, fallen: 0, falls: false, speed: 0, rock: 0, light };
    });

    this.requests = Array.from({ length: 10 }, () => {
      const mesh = new Mesh(new SphereGeometry(0.19, 18, 12), createGlow(shared, 0xffffff, 1));
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, id: 41, way: -1, back: false, told: true };
    });
    this.group.add(this.screen.mesh, name.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    for (let i = 0; i < 4; i++) {
      const turn = OPEN + ((i + 0.6) / 4.2) * Math.PI * 2;
      this.glows.push({
        at: new Vector3(x + Math.sin(turn) * 11.5, y + 4.6, z - Math.cos(turn) * 11.5),
        strength: 1.5,
        bare: true,
      });
    }
    this.glows.push({ at: local(-1.6, 3), strength: 0.8, bare: true });

    const stand = local(-1.5, 1);
    this.things = [
      {
        id: "lab",
        at: stand,
        reach: 3.6,
        label: () =>
          this.flying
            ? undefined
            : [
                this.shown === "start" ? "Open your letter, number 41" : "Change 41 to 42",
                "Look inside",
                undefined,
                "Check who owns the letter",
                "Attack it again",
              ][this.step],
        detail: () =>
          this.flying
            ? undefined
            : this.step === 0
              ? `GET /letters/${this.shown === "start" ? 41 : "42"}`
              : this.step === 3
                ? "Which repair stops the attack?"
                : undefined,
        use: () => this.go(),
        other: {
          label: () => (this.step === 3 && !this.flying ? "Hide the numbers" : ""),
          use: () => this.step === 3 && this.hide(),
        },
      },
      ...this.stones.map(({ solid }, index) => ({
        id: `belief-${index}`,
        at: new Vector3(solid.x + (x - solid.x) * 0.1, y + 1, solid.z + (z - solid.z) * 0.1),
        reach: 4.4,
        label: () => (this.step === 2 && !this.stones[index]?.falls ? "Push this belief over" : undefined),
        use: () => this.push(index),
      })),
    ];
  }

  private get flying() {
    return this.requests.some(({ way }) => way > -1);
  }

  private send(ids: readonly number[]) {
    this.requests.forEach((request, index) => {
      const id = ids[index];
      if (id === undefined) return;
      Object.assign(request, { id, way: -index * 0.9 - 0.01, back: false, told: false });
      if (index) request.way = Math.max(-0.99, -index * 0.099);
    });
    this.host.sound?.happen("leap", 0.5, "stone");
  }

  private show(shown: Misbelief["shown"]) {
    this.shown = shown;
    this.screen.write();
  }

  /** The next step at the desk. */
  private go() {
    const { host } = this;
    host.act("press");
    switch (this.step) {
      case 0:
        this.send([this.shown === "start" ? 41 : 42]);
        break;
      case 1:
        this.step = 2;
        host.sound?.sweep();
        host.say(...lines.inside);
        this.screen.write();
        break;
      case 3:
        this.step = 4;
        this.stopped = 0;
        host.sound?.weld();
        host.say(lines.repaired);
        this.screen.write();
        this.send(Array.from({ length: 10 }, (_, i) => (i === 4 ? 41 : 42 + i)));
        break;
      case 4:
        this.stopped = 0;
        this.send(Array.from({ length: 10 }, (_, i) => (i === 4 ? 41 : 42 + i)));
        break;
      default:
    }
  }

  /** The repair that everybody thinks of first. */
  private hide() {
    this.show("wrong");
    this.host.sound?.fail();
    this.host.say(lines.hidden);
    this.send([42]);
  }

  private push(index: number) {
    const { host } = this;
    const stone = this.stones[index];
    if (!stone) return;
    host.act("point");
    if (index !== WRONG) {
      stone.rock = 1;
      this.wrong++;
      host.sound?.fail();
      host.say(this.wrong > 1 ? lines.hint : lines.holds);
      return;
    }
    stone.falls = true;
    stone.speed = 0.12;
    host.sound?.tick(true);
  }

  private landed(stone: Stone) {
    const { host } = this;
    host.sound?.topple();
    stone.light.color.setRGB(3.2, 0.5, 0.25);
    host.act("cheer");
    this.step = 3;
    this.screen.write();
    host.say(...lines.fallen);
  }

  /** A request has arrived somewhere. */
  private arrived(request: Request) {
    const { host } = this;
    if (this.step >= 4) return;
    if (request.id === 41) {
      this.show("mine");
      host.sound?.note(587.33, 0.06);
      host.say(lines.mine);
      return;
    }
    host.sound?.fail();
    if (this.step !== 0) return;
    this.step = 1;
    this.show("theirs");
    host.say(lines.theirs);
  }

  private move(delta: number) {
    const { from, along, requests, host } = this;
    for (const request of requests) {
      if (request.way <= -1) continue;
      const { mesh } = request;
      if (request.way < 0) {
        request.way += delta * 0.35;
        if (request.way >= 0) request.way = 0;
        mesh.visible = false;
        continue;
      }
      const mine = request.id === 41;
      request.way += delta * (request.back ? -9 : 5.2);
      if (!request.back && this.step >= 4 && !mine && request.way >= OWNER - 0.1) {
        request.back = true;
        this.stopped++;
        host.sound?.clack(0.5);
        if (this.stopped === 9) this.tested();
      }
      const color = mine ? BLUE : RED;
      mesh.material.color.copy(color);
      const side = mine ? -1.5 : 1.5;
      const turn = Math.max(0, (request.way - SIGNED) / (LETTERS - SIGNED));
      mesh.position.copy(from).addScaledVector(along, request.way);
      mesh.position.x -= along.z * side * turn;
      mesh.position.z += along.x * side * turn;
      mesh.position.y += Math.sin(request.way * 1.4) * 0.12;
      mesh.visible = true;
      if (request.way >= LETTERS) {
        if (!request.told) this.arrived(request);
        request.told = true;
      }
      if (request.way >= LETTERS + 0.2 || (request.back && request.way <= 0)) {
        request.way = -1;
        mesh.visible = false;
      }
    }
  }

  private tested() {
    const { host } = this;
    const first = this.shown !== "tested";
    this.show("tested");
    host.sound?.mend();
    if (!first) return;
    host.note("belief", `You broke into a small system, and repaired it. The belief was: “${beliefs[WRONG]}”`);
    host.say(...lines.done);
    host.pass("misbelief");
  }

  /** The screen says what happens, and shows the code as soon as somebody looks inside. */
  private draw({ context, width, height, write }: Pen) {
    const { step, shown } = this;
    context.fillStyle = "#07090d";
    context.fillRect(0, 0, width, height);
    const room = (width - 1) / lab.steps.length;
    for (const [index, text] of lab.steps.entries()) {
      const x = 0.5 + index * room;
      const now = index === step;
      const done = index < step;
      context.fillStyle = now ? "#8fd8ff" : done ? INK.green : "#2b3340";
      context.fillRect(x, 0.42, room - 0.18, 0.07);
      write(`${index + 1}  ${text}`, x, 0.62, 0.27, { bold: now, color: now || done ? INK.text : INK.quiet });
    }
    const id = shown === "start" || shown === "mine" ? 41 : 42;
    if (step < 2) {
      context.fillStyle = "#141922";
      context.beginPath();
      context.roundRect(0.5, 1.45, width - 1, height - 1.95, 0.16);
      context.fill();
      write("post.valley.example/letters/", 0.85, 1.72, 0.3, { mono: true, color: INK.quiet });
      write(String(id), 6.1, 1.72, 0.3, { mono: true, bold: true, color: id === 42 ? INK.red : INK.green });
      if (shown === "start") {
        write("You are signed in. Two letters are waiting, and one of them is yours.", 0.85, 2.6, 0.42, {
          bold: true,
          wide: 10.4,
        });
        write("Open yours at the desk.", 0.85, 4.1, 0.28, { color: INK.quiet });
        return;
      }
      const letter = shown === "mine" ? lab.mine : lab.theirs;
      write(`To: ${letter.to}`, 0.85, 2.5, 0.28, { color: shown === "mine" ? INK.green : INK.red });
      write(letter.text, 0.85, 2.98, 0.46, { bold: true, wide: 10.4 });
      write(
        shown === "mine" ? "What happens if you ask for the next number?" : "You just read somebody else’s letter.",
        0.85,
        4.35,
        0.32,
        { color: shown === "mine" ? INK.quiet : INK.red },
      );
      return;
    }
    write("letters.js", 0.5, 1.4, 0.24, { mono: true, color: INK.quiet });
    let y = 1.82;
    for (const row of lab.code) {
      const bad = "bad" in row;
      const text = bad && step >= 4 ? lab.repaired : row.text;
      if (bad) {
        context.fillStyle = step >= 4 ? "rgb(89 217 154 / 0.16)" : "rgb(255 74 54 / 0.2)";
        context.fillRect(0.35, y - 0.05, width - 0.7, 0.45);
      }
      write(text, 0.5, y, 0.27, { mono: true, color: bad ? (step >= 4 ? INK.green : INK.red) : INK.text, wide: 14 });
      y += 0.47;
    }
    const said =
      step === 2
        ? "Which belief let you in? Find its stone, and push it over."
        : step === 3
          ? shown === "wrong"
            ? "Hidden isn’t locked. The attack still works."
            : "Now repair it. The same attack will be run against your repair."
          : shown === "tested"
            ? "9 attacks stopped, and your own letter still opens."
            : "Running the attacks again…";
    write(said, 0.5, 4.55, 0.38, {
      bold: true,
      wide: width - 1,
      color: shown === "tested" ? INK.green : shown === "wrong" && step === 3 ? INK.red : INK.text,
    });
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.time += delta;
    this.move(delta);
    const beat = 0.75 + 0.25 * Math.sin(this.time * 3);
    this.raised += ((this.step >= 4 ? 1 : 0) - this.raised) * Math.min(1, delta * 3);
    this.check.position.y = (this.raised - 1) * 5.2;
    this.check.visible = this.raised > 0.02;
    this.doors[0]?.color.copy(GREEN).multiplyScalar(0.6 * beat);
    this.doors[1]?.color.copy(GREEN).multiplyScalar(0.9 * beat);
    // Where nobody asks, the missing question can be seen as soon as somebody looks inside.
    this.frame.color.copy(RED).multiplyScalar(this.step === 2 || this.step === 3 ? 0.35 + 0.5 * beat : 0);
    this.letters[0]?.color.copy(BLUE).multiplyScalar(this.shown === "start" ? 0.25 : 0.5);
    this.letters[1]?.color
      .copy(this.step >= 1 && this.step < 4 ? RED : BLUE)
      .multiplyScalar(this.step >= 1 && this.step < 4 ? 0.7 * beat : 0.18);
    for (const stone of this.stones) {
      const { body, solid } = stone;
      stone.rock = Math.max(0, stone.rock - delta * 0.9);
      if (stone.falls && stone.fallen < 1) {
        // The farther it leans, the faster it goes.
        stone.speed += (0.35 + stone.fallen * 5.2) * delta;
        stone.fallen += stone.speed * delta;
        if (stone.fallen >= 1) {
          stone.fallen = 1;
          this.landed(stone);
        }
      }
      const rock = Math.sin(stone.rock * 22) * stone.rock ** 2 * 0.035;
      body.rotation.x = -stone.fallen * (Math.PI / 2 - 0.05) + rock;
      solid.gone = stone.fallen > 0.25;
    }
  }
}
