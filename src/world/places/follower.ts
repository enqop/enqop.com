import {
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from "three";
import { follower as lines } from "@/content/arcade";
import { air, finish, noise, paint, skin } from "../air";
import { createGlow, type Kit, type Materials, Sign } from "../kit";
import type { Host, Thing } from "../thing";

const MANY = 9;
/** Seconds until the last one has come. */
const COMING = 20;

interface Ghost {
  at: Vector3;
  /** How long it has been there, and whether it has been seen in the light. */
  age: number;
  seen: number;
  sway: number;
}

/**
 * 1 New Follower, out in the open: whoever picks up the phone is followed by something that is only mist, until a flash
 * shows how many of them there are.
 */
export class Follower {
  readonly group = new Group();
  readonly things: Thing[];
  private readonly host: Host;
  private readonly ghosts: Ghost[];
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly places: InstancedBufferAttribute;
  private readonly phone: Mesh;
  private readonly rest: Vector3;
  private readonly picture: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly frame: Mesh;
  private readonly wall: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly told: Sign;
  private readonly here = new Vector3();
  private on = false;
  private time = 0;
  private shown = 0;
  private flash = 0;
  private best = 0;
  private count = 0;

  constructor(host: Host, x: number, y: number, z: number, yaw: number, kit: Kit, { iron, dark }: Materials) {
    this.host = host;
    const { shared } = host;
    // A head, and a skirt that nobody has under control.
    const outline = [
      [0.001, 0.62],
      [0.17, 0.59],
      [0.29, 0.48],
      [0.35, 0.3],
      [0.37, 0.05],
      [0.4, -0.25],
      [0.46, -0.55],
    ].map(([r = 0, up = 0]) => new Vector2(r, up));
    const shape = new LatheGeometry(outline.reverse(), 26);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const name of ["position", "normal"]) geometry.setAttribute(name, shape.getAttribute(name));
    this.places = new InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
    const states = new InstancedBufferAttribute(new Float32Array(MANY * 2), 2);
    geometry.setAttribute("place", this.places);
    geometry.setAttribute("state", states);
    geometry.instanceCount = MANY;
    this.mesh = new Mesh(
      geometry,
      paint(shared, {
        vertexShader: /* glsl */ `
          attribute vec4 place; // where, and which way it looks
          attribute vec2 state; // how much of it is there, and how much of it can be seen
          uniform float time;
          varying vec3 at;
          varying vec3 side;
          varying vec3 world;
          varying vec2 kind;
          void main() {
            vec3 p = position;
            float skirt = smoothstep(0.1, -0.55, p.y);
            float turn = atan(p.x, p.z);
            p.y += skirt * 0.09 * sin(turn * 6.0 + time * 4.0 + place.x);
            p.xz *= 1.0 + skirt * 0.13 * sin(turn * 3.0 - time * 2.6 + place.z);
            at = p;
            p *= 0.25 + 0.75 * state.x;
            float c = cos(place.w), s = sin(place.w);
            p.xz = mat2(c, -s, s, c) * p.xz;
            vec3 n = normal;
            n.xz = mat2(c, -s, s, c) * n.xz;
            side = n;
            kind = state;
            world = p + place.xyz;
            gl_Position = state.x < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(world, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float time;
          varying vec3 at;
          varying vec3 side;
          varying vec3 world;
          varying vec2 kind;
          ${noise}
          ${air}
          void main() {
            float facing = abs(dot(normalize(side), normalize(cameraPosition - world)));
            float rim = pow(1.0 - facing, 1.6);
            float mist = 0.10 + 0.5 * rim * (0.5 + 0.5 * clouds(world.xy * 3.0 + time * 0.3));
            float body = mix(mist, 0.94, kind.y) * kind.x * smoothstep(-0.62, -0.3, at.y);
            vec3 color = mix(vec3(0.42, 0.66, 0.95) * (0.4 + rim), vec3(0.66, 0.74, 0.88) * (0.45 + 0.5 * facing), kind.y);
            // Two eyes, and a mouth that is happy to see somebody.
            if (at.z < 0.0) {
              vec2 q = vec2(abs(at.x) - 0.125, at.y - 0.27);
              float eye = smoothstep(0.012, -0.012, length(q * vec2(1.0, 0.72)) - 0.052);
              vec2 m = vec2(at.x, at.y - 0.12);
              float mouth = smoothstep(0.012, -0.012, length(m * vec2(1.0, 1.4)) - 0.055) * step(m.y, 0.01);
              color = mix(color, vec3(0.02, 0.02, 0.05), max(eye, mouth) * (0.35 + 0.65 * kind.y));
            }
            gl_FragColor = vec4(inAir(color, world), body);
            ${finish}
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.ghosts = Array.from({ length: MANY }, (_, i) => ({ at: new Vector3(), age: -1, seen: 0, sway: i * 1.7 }));

    // The phone lies on a stand, in front of the wall for the pictures.
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    const stand = { x: x + c * 3.4, z: z - s * 3.4 };
    kit.block([0.7, 0.95, 0.5], dark, stand.x, y - 0.05, stand.z, yaw, 0.05);
    this.rest = new Vector3(stand.x, y + 1.18, stand.z);
    this.phone = new Mesh(new PlaneGeometry(0.24, 0.46), createGlow(shared, 0xbfe4ff, 1.5));
    this.phone.position.copy(this.rest);
    this.phone.rotation.y = yaw;
    const back = { x: x - s * 2.2, z: z - c * 2.2 };
    kit.block([5.4, 4.6, 0.24], dark, back.x, y - 0.1, back.z, yaw, 0.08);
    this.wall = new Mesh(new PlaneGeometry(4.2, 2.36), skin(new MeshBasicMaterial({ color: 0x14181f }), shared));
    this.wall.position.set(back.x + s * 0.14, y + 2.72, back.z + c * 0.14);
    this.wall.rotation.y = yaw;
    this.told = new Sign(shared, 5, 1.3, ({ write }) => {
      write("1 New Follower", 0.38, 0.08, 0.46, { bold: true, color: "#bfe4ff" });
      write(
        this.best ? `Best picture: ${this.best} followers` : "Pick up the phone, and don’t look back",
        0.4,
        0.72,
        0.25,
        {
          color: "#d8d3e6",
        },
      );
    });
    this.told.at(back.x + s * 0.14, y + 0.86, back.z + c * 0.14, yaw);
    this.picture = new Mesh(new PlaneGeometry(1.12, 0.63), skin(new MeshBasicMaterial(), shared));
    this.frame = new Mesh(new PlaneGeometry(1.24, 0.86), createGlow(shared, 0xf4f2ec, 0.55));
    this.picture.visible = this.frame.visible = false;
    const eye = new Mesh(new SphereGeometry(0.05, 12, 8), createGlow(shared, 0xff5a6e, 2));
    eye.position.set(back.x + s * 0.2 + c * 2.3, y + 4.2, back.z + c * 0.2 - s * 2.3);
    kit.box([0.1, 0.1, 0.1], iron, eye.position.x, eye.position.y - 0.05, eye.position.z);
    this.group.add(this.mesh, this.phone, this.wall, this.told.mesh, this.picture, this.frame, eye);

    const self = this;
    this.things = [
      {
        id: "phone",
        at: this.rest,
        reach: 2,
        label: () => (this.on ? undefined : "Pick up the phone"),
        use: () => this.begin(),
      },
      {
        // It is wherever they are.
        id: "selfie",
        get at() {
          return self.here;
        },
        reach: 1,
        label: () => {
          if (!this.on || this.flash > 0) return undefined;
          return this.behind ? `Take a selfie with ${this.behind}` : undefined;
        },
        use: () => this.shoot(),
      },
    ];
  }

  private get behind() {
    return this.ghosts.filter(({ age, at }) => age > 1 && at.distanceTo(this.here) < 9).length;
  }

  private begin() {
    const { host } = this;
    this.on = true;
    this.time = 0;
    this.phone.visible = false;
    for (const ghost of this.ghosts) Object.assign(ghost, { age: -1, seen: 0 });
    host.sound?.tick(true);
    host.say(...lines.begin);
  }

  private shoot() {
    const { host, here } = this;
    const { walker } = host;
    this.count = this.behind;
    // They stand close together, as in every picture with friends.
    const [s, c] = [Math.sin(walker.heading), Math.cos(walker.heading)];
    let index = 0;
    for (const ghost of this.ghosts) {
      if (ghost.age <= 1) continue;
      const row = Math.floor(index / 4);
      const side = ((index % 4) - 1.5) * 1.05 + (row % 2) * 0.5;
      const back = 1.1 + row * 0.75;
      ghost.at.set(
        here.x + s * back + c * side,
        here.y + 0.95 + row * 0.62 + (index % 2) * 0.12,
        here.z + c * back - s * side,
      );
      ghost.seen = 1;
      index++;
    }
    host.act("wave");
    this.draw(true);
    const eye = new Vector3(here.x - s * 2.5 + c * 0.4, here.y + 1.5, here.z - c * 2.5 - s * 0.4);
    const look = new Vector3(here.x + s * 0.8, here.y + 1.12, here.z + c * 0.8);
    const map = host.photograph(eye, look);
    for (const { material } of [this.picture, this.wall]) {
      material.map = map;
      material.color.setScalar(1);
      material.needsUpdate = true;
    }
    this.flash = 6;
    this.shown = 0;
    this.best = Math.max(this.best, this.count);
    this.told.write();
    host.sound?.shutter();
    host.say(lines.taken(this.count));
    host.note("ghosts", `You took a selfie with ${this.count === 1 ? "a ghost" : `${this.count} ghosts`}.`);
  }

  private draw(now = false) {
    const states = this.mesh.geometry.getAttribute("state") as InstancedBufferAttribute;
    const { here } = this;
    this.ghosts.forEach((ghost, index) => {
      const { at, age } = ghost;
      const there = Math.max(0, Math.min(1, age / 1.5));
      const yaw = Math.atan2(-(here.x - at.x), -(here.z - at.z));
      // In the picture they look at the camera.
      const [s, c] = [Math.sin(this.host.walker.heading), Math.cos(this.host.walker.heading)];
      const to = now || this.flash > 4.6 ? Math.atan2(-(here.x - s * 3 - at.x), -(here.z - c * 3 - at.z)) : yaw;
      this.places.setXYZW(index, at.x, at.y, at.z, to);
      states.setXY(index, there, ghost.seen);
    });
    this.places.needsUpdate = states.needsUpdate = true;
  }

  update(delta: number) {
    const { host, here, ghosts } = this;
    const { walker } = host;
    this.mesh.material.depthWrite = this.flash > 3.4;
    here.set(walker.x, walker.y, walker.z);
    this.mesh.visible = this.on || ghosts.some(({ age }) => age > 0);
    if (!this.on) return;
    this.time += delta;
    const before = this.flash;
    this.flash = Math.max(0, this.flash - delta);
    if (before > 0 && this.flash === 0) this.stop();
    const [s, c] = [Math.sin(walker.heading), Math.cos(walker.heading)];
    ghosts.forEach((ghost, index) => {
      if (ghost.age < 0) {
        if (this.flash > 0 || this.time < 1 + (index / MANY) * COMING) return;
        // Out of the dark behind them.
        const turn = walker.heading + (index % 2 ? 0.7 : -0.7) * (index / MANY);
        ghost.at.set(here.x + Math.sin(turn) * 13, here.y + 1.6, here.z + Math.cos(turn) * 13);
        ghost.age = 0;
        host.sound?.slip(0.25);
      }
      ghost.age += delta;
      if (this.flash > 3.4) return;
      if (this.flash > 0) {
        ghost.at.y += delta * 5;
        ghost.age = Math.min(ghost.age, 1.5) - delta * 1.6;
        return;
      }
      ghost.seen = Math.max(0, ghost.seen - delta);
      const row = Math.floor(index / 3);
      const side = ((index % 3) - 1) * 1.5;
      const back = 2.6 + row * 1.6;
      const goal = { x: here.x + s * back + c * side, z: here.z + c * back - s * side };
      const quick = 1 - Math.exp(-delta * (1.1 + (index % 3) * 0.3));
      ghost.at.x += (goal.x - ghost.at.x) * quick;
      ghost.at.z += (goal.z - ghost.at.z) * quick;
      const low = Math.max(host.land.height(ghost.at.x, ghost.at.z), here.y);
      ghost.at.y += (low + 1.05 + Math.sin(this.time * 2 + ghost.sway) * 0.16 - ghost.at.y) * quick;
    });
    this.draw();
    // The picture hangs in the air beside them for a moment.
    this.shown += delta;
    const seen = this.flash > 0.5 && this.shown > 0.7;
    this.picture.visible = this.frame.visible = seen;
    if (!seen) return;
    const size = Math.min(1, (this.shown - 0.7) * 3);
    host.facing(this.picture, 0.62, 0.12, 1.75);
    host.facing(this.frame, 0.62, 0.07, 1.76);
    this.picture.scale.setScalar(size * 0.62);
    this.frame.scale.setScalar(size * 0.62);
  }

  private stop() {
    this.on = false;
    this.phone.visible = true;
    for (const ghost of this.ghosts) ghost.age = -1;
    this.draw();
  }
}
