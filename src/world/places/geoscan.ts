import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { districts, forecast, HOUR, geoscan as lines, WEEKS } from "@/content/geoscan";
import { skin } from "../air";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { luckOf } from "../luck";
import type { Host, Place, Thing } from "../thing";

const CELLS = 22;
const CELL = 0.31;
const TABLE = 3.9;
const DOTS = 240;
const COLD = new Color(0.03, 0.2, 0.4);
const HOT = new Color(1.5, 0.42, 0.1);
const up = new Vector3(0, 1, 0);

/** Which district lies in a direction from the middle of the city. */
const districtAt = (x: number, z: number) => {
  const turn = (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1;
  return Math.floor(turn * districts.length) % districts.length;
};

type State = "start" | "history" | "guess" | "forecast" | "done";

/** A table with a city of light. It shows what the project is about, with a city and numbers that are made up. */
export class GeoScan implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly city: InstancedMesh;
  private readonly heat: InstancedMesh;
  private readonly dots: InstancedMesh;
  private readonly board: Sign;
  private readonly phone: Sign;
  private readonly names: { sign: Sign; at: Vector3 }[];
  private readonly cells: { x: number; z: number; tall: number; district: number; near: number }[] = [];
  private readonly spots_: { x: number; z: number; week: number }[] = [];
  private readonly middle: Vector3;
  private readonly ring: Mesh;
  private state: State = "start";
  private time = 0;
  /** Weeks that have been shown. */
  private weeks = 0;
  private hour = 6;
  private grown = 0;
  private guess = 0;
  private second = 0;

  constructor(host: Host, { stone, dark, iron }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.geoscan;
    const kit = new Kit();
    kit.add(new CylinderGeometry(9.2, 9.5, 0.5, 72), stone, x, y - 0.12, z);
    kit.solids.push({ x, z, wide: 9.3, deep: 0, round: true, bottom: y - 1, top: y + 0.13 });
    const floor = y + 0.13;
    kit.add(new CylinderGeometry(TABLE + 0.25, TABLE - 0.3, 0.42, 64), dark, x, floor + 0.21, z);
    kit.solids.push({ x, z, wide: TABLE + 0.2, deep: 0, round: true, bottom: y - 1, top: floor + 0.44 });
    this.middle = new Vector3(x, floor + 0.45, z);
    const rim = new Mesh(
      new TorusGeometry(TABLE + 0.2, 0.035, 8, 96).rotateX(Math.PI / 2),
      createGlow(shared, 0x6fd3ff, 1.4),
    );
    rim.position.copy(this.middle);
    this.group.add(rim);

    for (let i = 0; i < CELLS; i++)
      for (let j = 0; j < CELLS; j++) {
        const [u, v] = [(i - (CELLS - 1) / 2) * CELL, (j - (CELLS - 1) / 2) * CELL];
        const out = Math.hypot(u, v);
        if (out > TABLE - 0.35) continue;
        const index = this.cells.length;
        const district = districtAt(u, v);
        // Around the middle of its district it is the most likely.
        const turn = ((district + 0.5) / districts.length) * Math.PI * 2;
        const near = Math.exp(-(((u - Math.sin(turn) * 2) ** 2 + (v - Math.cos(turn) * 2) ** 2) / 1.1));
        const street = i % 4 === 0 || j % 5 === 0;
        const tall = street ? 0 : 0.1 + luckOf(index, 4) ** 2 * 1.15 * Math.exp(-out * 0.35) + luckOf(index, 9) * 0.1;
        this.cells.push({ x: u, z: v, tall, district, near });
      }
    const many = this.cells.length;
    this.city = new InstancedMesh(
      new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      skin(new MeshStandardMaterial({ color: 0x6c8296, roughness: 0.6, emissive: 0x16324a }), shared),
      many,
    );
    this.heat = new InstancedMesh(
      new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      skin(new MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false }), shared),
      many,
    );
    const [all, turn, size, at] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3()];
    this.cells.forEach((cell, index) => {
      at.set(cell.x, 0, cell.z);
      const flat = cell.tall === 0;
      size.set(flat ? 0 : CELL * 0.8, flat ? 0 : cell.tall, flat ? 0 : CELL * 0.8);
      this.city.setMatrixAt(index, all.compose(at, turn, size));
      this.heat.setMatrixAt(index, all.makeScale(0, 0, 0));
      this.heat.setColorAt(index, COLD);
    });

    // Reports that nobody ever made. They follow the same odds that the forecast has to find again.
    const total = districts.reduce((sum, { weight }) => sum + weight, 0);
    for (let i = 0; i < DOTS; i++) {
      let left = luckOf(i, 3) * total;
      let district = 0;
      while (district < districts.length - 1 && left > (districts[district]?.weight ?? 0))
        left -= districts[district++]?.weight ?? 0;
      const angle = ((district + 0.12 + luckOf(i, 5) * 0.76) / districts.length) * Math.PI * 2;
      const out = 0.7 + Math.sqrt(luckOf(i, 7)) * 2.7;
      this.spots_.push({ x: Math.sin(angle) * out, z: Math.cos(angle) * out, week: (i / DOTS) * WEEKS });
    }
    this.dots = new InstancedMesh(new SphereGeometry(0.05, 10, 8), createGlow(shared, 0xff7a4a, 1.7), DOTS);
    const world = new Group();
    world.position.copy(this.middle);
    world.add(this.city, this.heat, this.dots);
    for (const mesh of [this.city, this.heat, this.dots]) mesh.frustumCulled = false;
    this.group.add(world);

    this.ring = new Mesh(new TorusGeometry(0.95, 0.03, 8, 48).rotateX(Math.PI / 2), createGlow(shared, 0xffffff, 1.6));
    this.group.add(this.ring);
    const yaw = Math.atan2(-x, -z);
    this.names = districts.map((_, index) => {
      const angle = ((index + 0.5) / districts.length) * Math.PI * 2;
      const at = new Vector3(Math.sin(angle), 0, Math.cos(angle));
      const sign = new Sign(
        shared,
        2.2,
        0.8,
        ({ context, width, write }) => {
          context.textAlign = "center";
          write(districts[index]?.name ?? "", width / 2, 0, 0.3, { bold: true });
          if (this.state !== "forecast" && this.state !== "done") return;
          write(`${Math.round((forecast(HOUR)[index] ?? 0) * 100)}%`, width / 2, 0.38, 0.27, { color: "#ffc27a" });
        },
        { sky: true },
      );
      // The ones in the back stand higher, so that nobody hides behind somebody else.
      const behind = 0.5 - (at.x * Math.sin(yaw) + at.z * Math.cos(yaw)) * 0.5;
      sign.at(x + at.x * 3.7, floor + 0.62 + behind * 0.95, z + at.z * 3.7, yaw);
      this.group.add(sign.mesh);
      return { sign, at };
    });

    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const local = (u: number, rise: number, v: number) =>
      new Vector3(x + u * c + v * s, floor + rise, z - u * s + v * c);
    const back = local(-1.6, 5.5, -6.6);
    this.board = new Sign(shared, 9.6, 4.6, (pen) => this.draw(pen), { clear: false, density: 170 });
    this.board.at(back.x, back.y, back.z, yaw + 0.08);
    kit.box([9.9, 4.9, 0.25], dark, back.x - s * 0.18, floor + 3.05, back.z - c * 0.18, yaw + 0.08, 0.1);
    for (const side of [-1, 1]) {
      const post = local(-1.6 + side * 4.2, 0, -6.95);
      kit.block([0.26, 3.5, 0.26], iron, post.x, floor - 0.3, post.z, yaw);
    }
    // The other half of the project is an app. This one is as tall as a door.
    const app = local(6.1, 2.35, -4);
    const turned = yaw - 0.55;
    this.phone = new Sign(shared, 2.02, 4.2, (pen) => this.app(pen), { clear: false, density: 230 });
    this.phone.at(app.x, app.y, app.z, turned);
    kit.block(
      [2.24, 4.45, 0.2],
      iron,
      app.x - Math.sin(turned) * 0.12,
      app.y - 2.22,
      app.z - Math.cos(turned) * 0.12,
      turned,
      0.16,
    );
    this.group.add(this.board.mesh, this.phone.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      { at: local(0, 4.2, 1), strength: 0.8, bare: true },
      { at: local(4.4, 3.6, 0), strength: 0.5, bare: true },
    );
    this.things = [
      {
        id: "city",
        at: this.middle.clone().setY(floor + 1),
        reach: TABLE + 3.2,
        label: () => {
          if (this.state === "start") return "Show twelve weeks of reports";
          if (this.state === "guess") return `Guess: ${districts[this.guess]?.name}`;
          return this.state === "done" ? "Start again" : undefined;
        },
        detail: () => (this.state === "guess" ? `Where will it be busy at ${HOUR}:00?` : undefined),
        use: () => this.go(),
      },
    ];
    this.move();
  }

  private write() {
    this.board.write();
    this.phone.write();
    for (const { sign } of this.names) sign.write();
  }

  private go() {
    const { host } = this;
    host.act("press");
    if (this.state === "start" || this.state === "done") {
      this.state = "history";
      this.weeks = this.grown = 0;
      this.hour = 6;
      host.sound?.sweep();
      host.say(lines.hello, lines.history);
    } else if (this.state === "guess") {
      this.state = "forecast";
      this.hour = 6;
      host.sound?.ask();
    }
    this.write();
  }

  private finish() {
    const { host } = this;
    this.state = "done";
    const odds = forecast(HOUR);
    const best = odds.indexOf(Math.max(...odds));
    const right = best === this.guess;
    host.sound?.mend();
    if (right) host.act("cheer");
    host.say(right ? lines.right : lines.wrong(districts[best]?.name ?? ""), lines.end);
    host.note("geoscan", "You compared your own guess with a forecast, and asked how sure it was.");
    this.write();
  }

  private move() {
    const [all, turn, size, at] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3()];
    this.spots_.forEach((spot, index) => {
      const age = this.weeks - spot.week;
      const fall = Math.max(0, 1 - age * 1.6);
      at.set(spot.x, 0.55 + fall * fall * 3, spot.z);
      size.setScalar(age > 0 ? 1 - 0.3 * Math.min(1, this.grown) : 0);
      this.dots.setMatrixAt(index, all.compose(at, turn, size));
    });
    this.dots.instanceMatrix.needsUpdate = true;
    if (this.grown <= 0 && this.state !== "history") return;
    const odds = forecast(this.hour);
    const color = new Color();
    this.cells.forEach((cell, index) => {
      const heat = Math.min(1, (odds[cell.district] ?? 0) * cell.near * 2.6) * this.grown;
      at.set(cell.x, 0.02, cell.z);
      size.set(CELL * 0.96, 0.03 + heat * 1.9, CELL * 0.96);
      this.heat.setMatrixAt(index, all.compose(at, turn, this.grown > 0 ? size : size.setScalar(0)));
      this.heat.setColorAt(index, color.lerpColors(COLD, HOT, heat ** 0.8));
    });
    this.heat.instanceMatrix.needsUpdate = true;
    if (this.heat.instanceColor) this.heat.instanceColor.needsUpdate = true;
  }

  private draw({ context, width, height, write }: Pen) {
    const { state } = this;
    const quiet = "#9aa5b5";
    context.fillStyle = "#07090d";
    context.fillRect(0, 0, width, height);
    write("GeoScan", 0.45, 0.25, 0.7, { bold: true });
    write("AI crime forecasting, with a mobile app", 0.47, 1.12, 0.32, { color: "#c9d2df" });
    context.textAlign = "right";
    write("Academic project", width - 0.45, 0.36, 0.24, { color: quiet });
    write("Simulated city", width - 0.45, 0.7, 0.24, { color: quiet });
    context.textAlign = "left";
    context.fillStyle = "#2b3340";
    context.fillRect(0.45, 1.72, width - 0.9, 0.03);
    const said = {
      start: "Can past reports tell where the next evening will be busy?",
      history: `Week ${Math.min(WEEKS, Math.floor(this.weeks) + 1)} of ${WEEKS}`,
      guess: "Walk around the table. Where will it be busy at 19:00?",
      forecast: `${String(Math.floor(this.hour)).padStart(2, "0")}:00`,
      done: "Forecast for 19:00",
    }[state];
    write(said, 0.45, 1.92, 0.42, { bold: true, wide: width - 0.9 });
    if (state !== "forecast" && state !== "done") {
      write("Place, hour and history go in. A map of risk comes out.", 0.45, 3.35, 0.27, { color: quiet });
      write("It forecasts places, and never people.", 0.45, 3.78, 0.27, { color: quiet });
      return;
    }
    const odds = forecast(state === "done" ? HOUR : this.hour);
    const best = Math.max(...odds);
    odds.forEach((share, index) => {
      const [x, y] = [0.45 + (index % 3) * 2.95, 2.68 + Math.floor(index / 3) * 0.86];
      const mine = index === this.guess;
      write(districts[index]?.name ?? "", x, y, 0.23, { color: mine ? "#e9ecf2" : quiet, bold: mine });
      context.fillStyle = "#1c232e";
      context.fillRect(x, y + 0.36, 2.6, 0.13);
      context.fillStyle = share === best ? "#ff7a4a" : "#4d86ad";
      context.fillRect(x, y + 0.36, 2.6 * Math.min(1, share * 1.7), 0.13);
      context.textAlign = "right";
      write(`${Math.round(share * 100)}%`, x + 2.6, y, 0.23, { bold: share === best });
      context.textAlign = "left";
    });
  }

  /** What the app could show. It is drawn for this valley, and isn’t a screenshot. */
  private app({ context, width, height, write }: Pen) {
    const quiet = "#9aa5b5";
    context.fillStyle = "#0c1016";
    context.fillRect(0, 0, width, height);
    write("GeoScan", 0.16, 0.16, 0.17, { bold: true });
    write("Tonight", 0.16, 0.44, 0.115, { color: quiet });
    // A small map with the same districts.
    const [cx, cy, r] = [width / 2, 1.52, 0.78];
    const odds = forecast(HOUR);
    const known = this.state === "done";
    districts.forEach((_, index) => {
      const from = Math.PI / 2 - ((index + 0.02) / districts.length) * Math.PI * 2;
      const to = Math.PI / 2 - ((index + 0.98) / districts.length) * Math.PI * 2;
      context.beginPath();
      context.moveTo(cx, cy);
      context.arc(cx, cy, r, from, to, true);
      context.closePath();
      const share = known ? (odds[index] ?? 0) : 0;
      context.fillStyle = `rgb(${Math.round(30 + share * 540)} ${Math.round(52 + share * 110)} ${Math.round(76 - share * 60)})`;
      context.fill();
    });
    context.fillStyle = "#6fd3ff";
    context.beginPath();
    context.arc(cx + 0.2, cy + 0.3, 0.05, 0, 7);
    context.fill();
    context.fillStyle = "#161c26";
    context.beginPath();
    context.roundRect(0.12, 2.5, width - 0.24, 0.92, 0.1);
    context.fill();
    const best = odds.indexOf(Math.max(...odds));
    write(known ? (districts[best]?.name ?? "") : "No forecast yet", 0.24, 2.6, 0.17, { bold: true });
    write(known ? "Busier than usual, 18:00 to 21:00" : "Waiting for the table", 0.24, 2.88, 0.115, {
      color: quiet,
      wide: width - 0.45,
    });
    write("A forecast about places. It says nothing about people.", 0.16, 3.6, 0.105, {
      color: quiet,
      wide: width - 0.3,
    });
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.time += delta;
    const { walker } = this.host;
    const { middle, state } = this;
    if (state === "history") {
      const before = Math.floor(this.weeks);
      this.weeks += delta * 2.1;
      if (Math.floor(this.weeks) !== before) {
        this.board.write();
        if (this.weeks < WEEKS) this.host.sound?.note(392 * 2 ** ((before % 5) / 6), 0.03);
      }
      if (this.weeks > WEEKS + 1.2) {
        this.state = "guess";
        this.write();
      }
    } else if (state === "guess") {
      const next = districtAt(walker.x - middle.x, walker.z - middle.z);
      if (next !== this.guess) this.host.sound?.tap();
      this.guess = next;
    } else if (state === "forecast") {
      this.grown = Math.min(1, this.grown + delta * 0.8);
      this.hour = Math.min(HOUR, this.hour + delta * 2.6);
      const second = Math.floor(this.hour * 2);
      if (second !== this.second) this.board.write();
      this.second = second;
      if (this.hour >= HOUR) this.finish();
    }
    if (state === "history" || state === "forecast") this.move();
    const chosen = this.names[this.guess];
    this.ring.visible = state === "guess" || state === "forecast" || state === "done";
    if (chosen)
      this.ring.position.set(
        middle.x + chosen.at.x * 2.1,
        middle.y + 0.75 + Math.sin(this.time * 3) * 0.06,
        middle.z + chosen.at.z * 2.1,
      );
    this.ring.quaternion.setFromAxisAngle(up, this.time * 0.5);
  }
}
