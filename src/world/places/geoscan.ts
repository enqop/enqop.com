import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { day, districts, forecast, HOUR, geoscan as lines, WEEKS } from "@/content/geoscan";
import { finish, paint } from "../air";
import { createGlow, Kit, type Materials, type Pen, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { luckOf } from "../luck";
import type { Host, Place, Thing } from "../thing";
import { CITY, City, districtAt, middleOf } from "./city";

const DOTS = 260;
const QUIET = "#93a0b3";
const LIGHT = "#6fd3ff";
/** From what hardly ever happens to what is most likely. The city has the same colours. */
const STEPS = ["#101c2e", "#17355f", "#3c3f8f", "#7c3a92", "#c04468", "#f0653c", "#ffb04a"] as const;

const shade = (share: number) => STEPS[Math.max(0, Math.min(6, Math.floor(share * 7)))] ?? STEPS[0];
const clock = (hour: number) => `${String(Math.floor(hour)).padStart(2, "0")}:00`;

type State = "start" | "history" | "guess" | "forecast" | "done";

/** Reports in each week for each district. They are the dots on the table, counted. */
const count = (spots_: readonly { district: number; week: number }[]) => {
  const weeks = districts.map(() => Array.from({ length: WEEKS }, () => 0));
  for (const { district, week } of spots_) {
    const row = weeks[district];
    if (row) row[Math.floor(week)] = (row[Math.floor(week)] ?? 0) + 1;
  }
  return weeks;
};

/** A table with a small city on it. It shows what the project is about, with a city and numbers that are made up. */
export class GeoScan implements Place {
  readonly group = new Group();
  readonly solids;
  readonly things: Thing[];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly city: City;
  private readonly pins: InstancedMesh;
  private readonly heads: InstancedMesh;
  private readonly rings: InstancedMesh;
  private readonly board: Sign;
  private readonly phone: Sign;
  private readonly names: Sign[];
  private readonly spots_: { x: number; z: number; week: number; district: number }[] = [];
  private readonly weekly: number[][];
  private readonly middle: Vector3;
  private readonly hand: Mesh;
  private state: State = "start";
  /** Weeks that have been shown. */
  private weeks = 0;
  private hour = 6;
  private grown = 0;
  private guess = 0;
  private second = 0;

  constructor(host: Host, { stone, dark, iron, brass }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.geoscan;
    const kit = new Kit();
    kit.add(new CylinderGeometry(9.2, 9.5, 0.5, 96), stone, x, y - 0.12, z);
    kit.solids.push({ x, z, wide: 9.3, deep: 0, round: true, bottom: y - 1, top: y + 0.13 });
    const floor = y + 0.13;
    const line = createGlow(shared, 0x4fb8ff, 0.95);
    const seam = new Mesh(new TorusGeometry(8.7, 0.02, 6, 140).rotateX(Math.PI / 2), line);
    seam.position.set(x, floor + 0.01, z);
    this.group.add(seam);

    // The table: a foot, a dark bowl, and a brass edge that is a clock for one day.
    const table = CITY + 0.42;
    const profile = [
      [0, 0],
      [2.3, 0],
      [2.3, 0.08],
      [1.9, 0.2],
      [2.1, 0.36],
      [table - 0.12, 0.6],
      [table, 0.68],
      [table, 0.79],
      [CITY + 0.02, 0.79],
      [CITY + 0.02, 0.7],
    ].map(([out, rise]) => new Vector2(out, rise));
    kit.add(new LatheGeometry(profile, 120), dark, x, floor, z);
    kit.solids.push({ x, z, wide: table, deep: 0, round: true, bottom: y - 1, top: floor + 0.82 });
    this.middle = new Vector3(x, floor + 0.76, z);
    kit.add(new TorusGeometry(table, 0.035, 8, 160).rotateX(Math.PI / 2), brass, x, floor + 0.78, z);
    const glow = new Mesh(new TorusGeometry(CITY + 0.02, 0.014, 6, 160).rotateX(Math.PI / 2), line);
    glow.position.set(x, floor + 0.795, z);
    const foot = new Mesh(new TorusGeometry(2.34, 0.02, 6, 100).rotateX(Math.PI / 2), line);
    foot.position.set(x, floor + 0.03, z);
    this.group.add(glow, foot);
    const yaw = Math.atan2(-x, -z);
    // Noon looks at whoever comes up the road.
    const dial = (hour: number) => yaw + ((hour - 12) / 24) * Math.PI * 2;
    for (let i = 0; i < 96; i++) {
      const turn = dial(i / 4);
      const long = i % 4 ? 0.07 : 0.16;
      const out = table - 0.09 - long / 2;
      kit.add(
        new BoxGeometry(0.014, 0.012, long),
        brass,
        x + Math.sin(turn) * out,
        floor + 0.795,
        z + Math.cos(turn) * out,
        turn,
      );
    }
    this.hand = new Mesh(new BoxGeometry(0.05, 0.05, 0.36), createGlow(shared, 0xffa24a, 1.5));
    this.group.add(this.hand);
    this.turned = (hour) => {
      const turn = dial(hour);
      this.hand.position.set(x + Math.sin(turn) * (table - 0.2), floor + 0.82, z + Math.cos(turn) * (table - 0.2));
      this.hand.rotation.y = turn;
    };
    this.turned(HOUR);

    this.city = new City(shared, this.middle);
    this.group.add(this.city.group);

    // Reports that nobody ever made. They follow the same odds that the forecast has to find again.
    const total = districts.reduce((sum, { weight }) => sum + weight, 0);
    for (let i = 0; i < DOTS; i++) {
      let left = luckOf(i, 3) * total;
      let district = 0;
      while (district < districts.length - 1 && left > (districts[district]?.weight ?? 0))
        left -= districts[district++]?.weight ?? 0;
      const angle = ((district + 0.14 + luckOf(i, 5) * 0.72) / districts.length) * Math.PI * 2;
      const out = 0.8 + Math.sqrt(luckOf(i, 7)) * (district === 0 ? 1.95 : 2.75);
      this.spots_.push({ x: Math.sin(angle) * out, z: Math.cos(angle) * out, week: (i / DOTS) * WEEKS, district });
    }
    this.weekly = count(this.spots_);
    const beam = paint(shared, {
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `varying float rise; void main() { rise = uv.y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying float rise; void main() { gl_FragColor = vec4(vec3(1.0, 0.42, 0.16) * (0.75 - rise * 0.6), 1.0); ${finish} }`,
    });
    this.pins = new InstancedMesh(new CylinderGeometry(0.007, 0.007, 1, 5, 1, true).translate(0, 0.5, 0), beam, DOTS);
    this.heads = new InstancedMesh(new SphereGeometry(0.026, 10, 8), createGlow(shared, 0xff8a4a, 1.35), DOTS);
    this.rings = new InstancedMesh(
      new RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2),
      paint(shared, {
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: `varying float big; void main() { big = length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying float big; void main() { gl_FragColor = vec4(vec3(1.0, 0.45, 0.2) * max(0.0, 1.0 - big / 0.34), 1.0); ${finish} }`,
      }),
      DOTS,
    );
    const marks = new Group();
    marks.position.copy(this.middle);
    marks.add(this.pins, this.heads, this.rings);
    for (const mesh of [this.pins, this.heads, this.rings]) mesh.frustumCulled = false;
    this.group.add(marks);

    this.names = districts.map((_, index) => {
      const at = middleOf(index, 1);
      const sign = new Sign(
        shared,
        1.7,
        0.62,
        ({ context, width, write }) => {
          context.textAlign = "center";
          write(districts[index]?.name ?? "", width / 2, 0, 0.22, { bold: true });
          if (this.state !== "forecast" && this.state !== "done") return;
          const share = forecast(this.state === "done" ? HOUR : this.hour)[index] ?? 0;
          write(`${Math.round(share * 100)}%`, width / 2, 0.29, 0.2, { color: "#ffc27a", bold: true });
        },
        { sky: true, density: 260 },
      );
      // The ones in the back stand higher, so that nobody hides behind somebody else.
      const behind = 0.5 - (at.x * Math.sin(yaw) + at.z * Math.cos(yaw)) * 0.5;
      const rise = 0.12 + behind * 0.95;
      const [sx, sz] = [x + at.x * (CITY + 0.34), z + at.z * (CITY + 0.34)];
      kit.add(new CylinderGeometry(0.012, 0.012, rise, 6), brass, sx, floor + 0.78 + rise / 2, sz);
      sign.at(sx, floor + 0.78 + rise + 0.26, sz, yaw);
      this.group.add(sign.mesh);
      return sign;
    });

    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const local = (u: number, rise: number, v: number) =>
      new Vector3(x + u * c + v * s, floor + rise, z - u * s + v * c);
    const back = local(-1.4, 4.75, -6.7);
    this.board = new Sign(shared, 10, 4.6, (pen) => this.draw(pen), { clear: false, density: 200 });
    this.board.at(back.x, back.y, back.z, yaw + 0.06);
    kit.box([10.18, 4.78, 0.16], iron, back.x - s * 0.1, floor + 2.36, back.z - c * 0.1, yaw + 0.06, 0.07);
    const under = new Mesh(new BoxGeometry(10.1, 0.035, 0.05), line);
    under.position.set(back.x, floor + 2.33, back.z);
    under.rotation.y = yaw + 0.06;
    this.group.add(under);
    for (const side of [-1, 1]) {
      const post = local(-1.4 + side * 3.6, 0, -6.95);
      kit.block([0.34, 2.6, 0.2], iron, post.x, floor - 0.2, post.z, yaw, 0.05);
      kit.box([1.1, 0.12, 0.9], dark, post.x, floor - 0.02, post.z, yaw, 0.05);
    }
    // The other half of the project is an app. This one is as tall as a door.
    const app = local(6, 2.42, -3.7);
    const turned = yaw - 0.55;
    this.phone = new Sign(shared, 2.02, 4.3, (pen) => this.app(pen), { density: 300 });
    this.phone.at(app.x, app.y, app.z, turned);
    const [ps, pc] = [Math.sin(turned), Math.cos(turned)];
    kit.block([2.2, 4.48, 0.2], iron, app.x - ps * 0.112, app.y - 2.24, app.z - pc * 0.112, turned, 0.09);
    kit.box([1.5, 0.14, 1.1], dark, app.x - ps * 0.1, floor, app.z - pc * 0.1, turned, 0.06);
    for (const [side, rise, tall] of [
      [1.11, 3.05, 0.55],
      [-1.11, 3.2, 0.32],
      [-1.11, 2.75, 0.32],
    ] as const)
      kit.box(
        [0.04, tall, 0.08],
        brass,
        app.x - ps * 0.112 + pc * side,
        floor + rise,
        app.z - pc * 0.112 - ps * side,
        turned,
        0.015,
      );
    this.group.add(this.board.mesh, this.phone.mesh);
    kit.build(this.group);
    this.solids = kit.solids;
    this.glows.push(
      { at: local(0, 4.2, 1), strength: 0.45, bare: true },
      { at: local(4.4, 3.6, 0), strength: 0.4, bare: true },
    );
    this.things = [
      {
        id: "city",
        at: this.middle.clone().setY(floor + 1),
        reach: CITY + 3.6,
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
    this.city.update(0);
  }

  /** Turns the hand on the edge of the table to an hour. */
  private readonly turned: (hour: number) => void;

  private write() {
    this.board.write();
    this.phone.write();
    for (const sign of this.names) sign.write();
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

  /** Every report falls from above, stays as a pin, and sends out a ring once. */
  private move() {
    const [all, turn, size, at] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3()];
    const less = 1 - 0.75 * this.grown;
    this.spots_.forEach((spot, index) => {
      const age = this.weeks - spot.week;
      const shown = age > 0 ? 1 : 0;
      const fall = Math.max(0, 1 - age * 1.7);
      const tall = (0.34 + luckOf(index, 14) * 0.2) * less + fall * fall * 2.6;
      this.pins.setMatrixAt(index, all.compose(at.set(spot.x, 0, spot.z), turn, size.set(1, tall * shown, 1)));
      this.heads.setMatrixAt(
        index,
        all.compose(at.set(spot.x, tall, spot.z), turn, size.setScalar(shown * (0.55 + 0.45 * less))),
      );
      const ring = Math.max(0.0001, Math.min(1, (age - 0.5) * 1.1) * 0.34 * shown);
      this.rings.setMatrixAt(index, all.compose(at.set(spot.x, 0.03, spot.z), turn, size.setScalar(ring)));
    });
    for (const mesh of [this.pins, this.heads, this.rings]) mesh.instanceMatrix.needsUpdate = true;
    const { odds, grown } = this.city.uniforms;
    odds.value = forecast(this.hour);
    grown.value = this.grown;
  }

  private draw({ context, width, height, write }: Pen) {
    const { state } = this;
    const [edge, right] = [0.42, width - 0.42];
    context.fillStyle = "#06090e";
    context.fillRect(0, 0, width, height);
    write("GeoScan", edge, 0.26, 0.56, { bold: true });
    write("AI crime forecasting, with a mobile app", edge, 0.98, 0.25, { color: "#c9d5e4" });
    write("Academic project, shown with a made-up city.", edge, 1.34, 0.18, { color: QUIET });
    const wide = 3.3;
    const said = {
      start: "Can twelve weeks of reports tell where the next evening will be busy?",
      history: `Week ${Math.min(WEEKS, Math.floor(this.weeks) + 1)} of ${WEEKS}`,
      guess: `Your guess first. Where will it be busy at ${clock(HOUR)}?`,
      forecast: `Forecast for ${clock(this.hour)}`,
      done: `Forecast for ${clock(HOUR)}`,
    }[state];
    context.fillStyle = "#1c2838";
    context.fillRect(edge, 1.76, wide, 0.014);
    const next = write(said, edge, 1.98, 0.3, { bold: true, wide });
    const odds = forecast(state === "done" ? HOUR : this.hour);
    if (state === "done") {
      const best = odds.indexOf(Math.max(...odds));
      write(
        `${districts[best]?.name}, ${Math.round((odds[best] ?? 0) * 100)}% of what is expected`,
        edge,
        next + 0.06,
        0.2,
        {
          color: "#ffb870",
          wide,
        },
      );
      write(`You said ${districts[this.guess]?.name}.`, edge, next + 0.62, 0.2, { color: QUIET });
    } else if (state === "guess")
      write("Walk around the table to choose a district.", edge, next + 0.06, 0.2, { color: QUIET, wide });
    write("It forecasts places, and never people.", edge, height - 0.52, 0.18, { color: LIGHT });

    // One row for each district. First the weeks that were, and then the hours that come.
    const hours = state === "forecast" || state === "done";
    const [left, top, row] = [6.1, 0.98, 0.47];
    const columns = hours ? 24 : WEEKS;
    const cell = (right - left) / columns;
    write(hours ? "Expected incidents by hour" : "Reports in each week", left, 0.42, 0.2, {
      bold: true,
    });
    const most = hours ? 0.6 : Math.max(...this.weekly.flat());
    districts.forEach(({ name }, index) => {
      const y = top + index * row;
      const mine = index === this.guess && state !== "start" && state !== "history";
      context.textAlign = "right";
      write(name, left - 0.16, y + 0.1, 0.19, { color: mine ? "#ffffff" : QUIET, bold: mine });
      context.textAlign = "left";
      for (let i = 0; i < columns; i++) {
        const known = hours ? state === "done" || i <= this.hour : i < this.weeks;
        const share = (hours ? (day[i]?.[index] ?? 0) : (this.weekly[index]?.[i] ?? 0)) / most;
        context.fillStyle = known ? shade(share) : "#0d141e";
        context.beginPath();
        context.roundRect(left + i * cell + 0.012, y, cell - 0.024, row - 0.05, 0.03);
        context.fill();
      }
    });
    const bottom = top + districts.length * row + 0.04;
    context.textAlign = "center";
    for (let i = 0; i < columns; i += hours ? 6 : 1)
      write(hours ? clock(i) : `${i + 1}`, left + (i + 0.5) * cell, bottom, 0.14, { color: QUIET, wide: 2 });
    context.textAlign = "left";
    if (hours) {
      const now = Math.floor(state === "done" ? HOUR : this.hour);
      context.strokeStyle = "#ffffff";
      context.lineWidth = 0.028;
      context.beginPath();
      context.roundRect(left + now * cell - 0.004, top - 0.03, cell + 0.008, districts.length * row + 0.01, 0.04);
      context.stroke();
    }
    write("few", left, height - 0.36, 0.14, { color: QUIET });
    STEPS.forEach((step, index) => {
      context.fillStyle = step;
      context.fillRect(left + 0.36 + index * 0.26, height - 0.35, 0.24, 0.13);
    });
    write("many", left + 0.42 + STEPS.length * 0.26, height - 0.36, 0.14, { color: QUIET });
  }

  /** What the app could show. It is drawn for this valley, and isn’t a screenshot. */
  private app({ context, width, height, write }: Pen) {
    const known = this.state === "done";
    const odds = forecast(HOUR);
    context.save();
    context.beginPath();
    context.roundRect(0, 0, width, height, 0.2);
    context.clip();
    context.fillStyle = "#0a0f16";
    context.fillRect(0, 0, width, height);
    // The same city from above, a little larger than the screen.
    const [cx, cy, big] = [width / 2 + 0.05, 1.5, 1.42 / CITY];
    context.save();
    context.beginPath();
    context.rect(0, 0, width, 3.0);
    context.clip();
    context.fillStyle = "#0e2436";
    context.fillRect(0, 0, width, 3);
    const spot = (turn: number, out: number) =>
      [cx + Math.sin(turn) * out * big, cy - Math.cos(turn) * out * big] as const;
    const slice = (Math.PI * 2) / districts.length;
    districts.forEach((_, index) => {
      context.beginPath();
      context.moveTo(cx, cy);
      for (let i = 0; i <= 16; i++) {
        const turn = (index + i / 16) * slice;
        context.lineTo(...spot(turn, index === 0 ? 2.86 + 0.16 * Math.sin(turn * 9) : 6));
      }
      context.closePath();
      context.fillStyle = index === 5 ? "#16281f" : index % 2 ? "#182230" : "#1b2736";
      context.fill();
    });
    if (known)
      odds.forEach((share, index) => {
        const [hx, hy] = spot((index + 0.5) * slice, 2.05);
        const reach = 0.24 + share * 1.1;
        const soft = context.createRadialGradient(hx, hy, 0, hx, hy, reach);
        soft.addColorStop(0, share > 0.35 ? "rgba(255,130,60,0.92)" : "rgba(170,70,190,0.55)");
        soft.addColorStop(1, "rgba(60,60,160,0)");
        context.fillStyle = soft;
        context.fillRect(hx - reach, hy - reach, reach * 2, reach * 2);
      });
    context.strokeStyle = "#3a4b60";
    context.lineWidth = 0.028;
    for (const out of [1.42, 2.72]) {
      context.beginPath();
      context.arc(cx, cy, out * big, 0, 7);
      context.stroke();
    }
    districts.forEach((_, index) => {
      context.beginPath();
      context.moveTo(...spot(index * slice, 0.2));
      context.lineTo(...spot(index * slice, 6));
      context.stroke();
    });
    context.textAlign = "center";
    districts.forEach(({ name }, index) => {
      const [nx, ny] = spot((index + 0.5) * slice, 2.05);
      write(name, nx, ny - 0.05, 0.095, { bold: true, color: "#dfe7f2", wide: 2 });
    });
    context.textAlign = "left";
    context.fillStyle = "rgba(111,211,255,0.25)";
    context.beginPath();
    context.arc(cx + 0.14, cy + 0.22, 0.12, 0, 7);
    context.fill();
    context.fillStyle = LIGHT;
    context.strokeStyle = "#ffffff";
    context.lineWidth = 0.018;
    context.beginPath();
    context.arc(cx + 0.14, cy + 0.22, 0.05, 0, 7);
    context.fill();
    context.stroke();
    context.restore();

    const bar = context.createLinearGradient(0, 0, 0, 0.62);
    bar.addColorStop(0, "rgba(8,12,18,0.95)");
    bar.addColorStop(1, "rgba(8,12,18,0)");
    context.fillStyle = bar;
    context.fillRect(0, 0, width, 0.62);
    write(known ? clock(HOUR) : clock(12), 0.2, 0.1, 0.1, { bold: true });
    context.fillStyle = "#000000";
    context.beginPath();
    context.roundRect(width / 2 - 0.28, 0.09, 0.56, 0.14, 0.07);
    context.fill();
    // A card that comes up from below.
    context.fillStyle = "#121a25";
    context.beginPath();
    context.roundRect(0.08, 2.66, width - 0.16, 1.2, 0.14);
    context.fill();
    const best = odds.indexOf(Math.max(...odds));
    write(known ? (districts[best]?.name ?? "") : "No forecast yet", 0.24, 2.78, 0.17, { bold: true });
    write(known ? "Busy from 18:00 to 21:00" : "Start it at the table", 0.24, 3.03, 0.1, {
      color: known ? "#ffb870" : QUIET,
      wide: width - 0.45,
    });
    // How that district goes through the day.
    const step = (width - 0.48) / 24;
    for (let hour = 0; hour < 24; hour++) {
      const share = known ? (day[hour]?.[best] ?? 0) / 0.6 : 0.12;
      const tall = 0.03 + share * 0.34;
      context.fillStyle = known ? (Math.abs(hour - HOUR) < 2 ? "#ff8a4a" : "#3d5578") : "#1e2937";
      context.beginPath();
      context.roundRect(0.24 + hour * step + 0.008, 3.7 - tall, step - 0.016, tall, 0.012);
      context.fill();
    }
    ["Map", "Reports", "Alerts"].forEach((name, index) => {
      const tab = width * ((index + 0.5) / 3);
      context.fillStyle = index ? "#42526a" : LIGHT;
      context.beginPath();
      context.arc(tab, 3.99, 0.035, 0, 7);
      context.fill();
      context.textAlign = "center";
      write(name, tab, 4.05, 0.085, { color: index ? QUIET : "#ffffff", bold: !index, wide: 2 });
      context.textAlign = "left";
    });
    context.restore();
  }

  update(delta: number, near: boolean) {
    if (!near) return;
    this.city.update(delta);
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
      if (next !== this.guess) {
        this.guess = next;
        this.host.sound?.tap();
        this.board.write();
      }
    } else if (state === "forecast") {
      this.grown = Math.min(1, this.grown + delta * 0.8);
      this.hour = Math.min(HOUR, this.hour + delta * 2.4);
      this.turned(this.hour);
      const second = Math.floor(this.hour);
      if (second !== this.second) {
        this.board.write();
        for (const sign of this.names) sign.write();
      }
      this.second = second;
      if (this.hour >= HOUR) this.finish();
    }
    if (state === "history" || state === "forecast") this.move();
    const picked = state === "guess" || state === "forecast" || state === "done";
    this.city.uniforms.chosen.value = picked ? this.guess : -1;
    for (const { mesh } of this.names)
      mesh.rotation.y = Math.atan2(walker.x - mesh.position.x, walker.z - mesh.position.z);
  }
}
