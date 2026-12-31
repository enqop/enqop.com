import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Group,
  type IUniform,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type Air, noise, skin, snow, snowColor } from "@/world/air";
import type { Palette } from "./colors";
import { type Health, type Service, services } from "./system";

interface Building {
  at: readonly [x: number, z: number];
  size: readonly [width: number, height: number, depth: number];
}

export const buildings: Record<Service, Building> = {
  edge: { at: [-7.4, 0], size: [0.9, 2.3, 4] },
  balancer: { at: [-3.7, 0], size: [1.7, 0.9, 1.7] },
  web: { at: [0.4, 0], size: [2.6, 1.7, 2.6] },
  catalog: { at: [5.6, -4.2], size: [2.4, 1.4, 2.4] },
  cache: { at: [9.8, -7.4], size: [2.2, 0.7, 2.2] },
  database: { at: [10.6, -1.9], size: [2.2, 2.2, 2.2] },
  checkout: { at: [5.8, 3.8], size: [3.7, 1.2, 3.7] },
  queue: { at: [10.4, 7.4], size: [3, 0.5, 1.3] },
  worker: { at: [14.4, 7.4], size: [1.8, 1.2, 1.8] },
  payments: { at: [14.2, 2.4], size: [2, 3.6, 2] },
};

const box = (width: number, height: number, depth: number, corner = 0.05) =>
  new RoundedBoxGeometry(width, height, depth, 3, corner);

/** The front of a machine: drawers in a rack, and small lamps that blink while there is work. */
const drawers = /* glsl */ `
  vec3 flat_ = normalize(cross(dFdx(inWorld), dFdy(inWorld)));
  float wall = 1.0 - smoothstep(0.35, 0.7, abs(flat_.y));
  vec2 pane = vec2(dot(inWorld.xz, normalize(vec2(-flat_.z, flat_.x) + 1e-4)) / 0.62, inWorld.y / 0.2);
  vec2 drawer = floor(pane);
  vec2 in_ = fract(pane);
  float blur = smoothstep(0.25, 1.0, max(fwidth(pane.x), fwidth(pane.y)) * 2.0);
  float seam = mix(step(in_.y, 0.12) + step(in_.x, 0.03), 0.14, blur);
  diffuseColor.rgb *= 1.0 - 0.72 * wall * min(seam, 1.0);
  diffuseColor.rgb *= 1.0 + 0.35 * wall * (luck(drawer * 1.7) - 0.5);
`;
const lamps = /* glsl */ `
  vec2 bulb = vec2(in_.x * 12.0, in_.y);
  float number = floor(bulb.x);
  float lit = step(0.5, number) * step(number, 5.5) * step(0.38, bulb.y) * step(bulb.y, 0.66) * step(0.25, fract(bulb.x)) * step(fract(bulb.x), 0.75);
  float pace = 1.5 + 6.0 * luck(drawer + number);
  float on = step(0.42, luck(vec2(number + drawer.x * 7.0, drawer.y + floor(time * pace * activity))));
  float bar = step(0.62, in_.x) * step(in_.x, 0.93) * step(0.46, bulb.y) * step(bulb.y, 0.58);
  bar *= step((in_.x - 0.62) / 0.31, 0.25 + 0.7 * noise(vec2(time * activity * 0.7 + luck(drawer) * 40.0, drawer.y)));
  float shining = mix(lit * on + bar * 0.8, 0.085, blur) * wall * step(0.24, inWorld.y - foot);
  totalEmissiveRadiance += lampColor_ * shining * mix(1.25, 0.8, day);
`;

/** Makes the buildings, and keeps the light at the foot of each one. */
export class Builder {
  readonly lights = new Map<Service, MeshBasicMaterial>();
  private readonly activity = new Map<Service, IUniform<number>>();
  private readonly shared: Air;
  private readonly palette: Palette;
  private readonly foot: number;
  private readonly metal: MeshStandardMaterial;
  private readonly pale: MeshStandardMaterial;
  private readonly glass: MeshStandardMaterial;
  private readonly moving: ((time: number, health: Health) => void)[] = [];
  private time = 0;

  /** `foot` is the height of the ground in the world. */
  constructor(palette: Palette, shared: Air, foot: number) {
    this.palette = palette;
    this.shared = shared;
    this.foot = foot;
    const covered = {
      before: `${noise}\n${snow}`,
      color: `diffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor}, snowOn(inWorld) * 0.75);`,
    };
    this.metal = skin(new MeshStandardMaterial({ color: 0x77818f, roughness: 0.38, metalness: 0.5 }), shared, covered);
    this.pale = skin(new MeshStandardMaterial({ color: 0xaab3bf, roughness: 0.5, metalness: 0.15 }), shared, covered);
    this.glass = skin(
      new MeshStandardMaterial({ color: 0x3f6f86, roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.42 }),
      shared,
    );
    for (const service of services) {
      this.lights.set(service, skin(new MeshBasicMaterial({ color: palette.well }), shared));
      this.activity.set(service, { value: 1 });
    }
  }

  /** The body of a machine, with lamps in the colour of how it is. */
  private body(service: Service) {
    const lampColor = { value: this.lights.get(service)?.color ?? new Color() };
    const activity = this.activity.get(service) ?? { value: 1 };
    const material = skin(
      new MeshStandardMaterial({ color: 0x3f4957, roughness: 0.42, metalness: 0.42 }),
      this.shared,
      {
        before: `uniform vec3 lampColor_;\nuniform float activity;\nuniform float foot;\nuniform float time;\n${noise}\n${snow}`,
        color: `${drawers}\ndiffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor}, snowOn(inWorld) * 0.8);`,
      },
    );
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, { lampColor_: lampColor, activity, foot: { value: this.foot } });
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n${lamps}`,
      );
    };
    material.customProgramCacheKey = () => "machine";
    return material;
  }

  build(service: Service) {
    const { at, size } = buildings[service];
    const [width, height, depth] = size;
    const building = new Group();
    const add = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0, to: Group = building) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = !(material instanceof MeshBasicMaterial) && material !== this.glass;
      to.add(mesh);
      return mesh;
    };
    const { metal, pale, glass, moving } = this;
    const light = this.lights.get(service) ?? new MeshBasicMaterial();
    const wall = this.body(service);
    const round = service === "database" || service === "balancer";
    // Everything stands on a step, and the step has a line of light around it.
    const base = (out: number, tall: number, corner = 0.05) =>
      round
        ? new CylinderGeometry(width / 2 + out, width / 2 + out, tall, 64)
        : box(width + out * 2, tall, depth + out * 2, Math.min(corner, tall / 2.1));
    add(base(0.2, 0.05), metal, 0, 0.025);
    add(base(0.13, 0.03), light, 0, 0.062);
    add(base(0.09, 0.06), metal, 0, 0.09);

    switch (service) {
      case "edge": {
        // The gate to the shop. Everybody walks through it.
        for (const side of [-1, 1]) {
          const z = (side * (depth - 0.9)) / 2;
          add(box(width, height, 0.86), wall, 0, height / 2 + 0.08, z);
          add(box(width + 0.06, 0.06, 0.92), pale, 0, height * 0.62, z);
          add(box(width + 0.02, height - 0.36, 0.035, 0.015), light, 0, height / 2, z - side * 0.45);
          for (const x of [-1, 1])
            add(box(0.05, height, 0.05, 0.02), pale, (x * width) / 2, height / 2 + 0.08, z - side * 0.41);
        }
        add(box(width + 0.1, 0.52, depth + 0.1, 0.07), metal, 0, height + 0.02);
        add(box(width - 0.1, 0.03, depth - 1.86, 0.014), light, 0, height - 0.26);
        add(box(width + 0.2, 0.06, depth + 0.24, 0.025), pale, 0, height + 0.31);
        // Turnstiles.
        for (const z of [-0.62, 0, 0.62]) {
          add(box(0.42, 0.42, 0.1, 0.03), metal, 0, 0.28, z);
          add(box(0.3, 0.02, 0.05, 0.009), light, 0, 0.5, z);
        }
        break;
      }
      case "balancer": {
        // It turns, and gives every request to another machine.
        add(new CylinderGeometry(width / 2, width / 2, 0.42, 64), wall, 0, 0.32);
        add(new CylinderGeometry(width / 2 + 0.04, width / 2 + 0.04, 0.05, 64), pale, 0, 0.55);
        const top = new Group();
        top.position.y = 0.6;
        add(new CylinderGeometry(0.2, 0.3, 0.3, 32), metal, 0, 0.12, 0, top);
        for (let i = 0; i < 5; i++) {
          const arm = new Group();
          arm.rotation.y = (i / 5) * Math.PI * 2;
          add(box(0.62, 0.07, 0.12, 0.03), pale, 0.42, 0.1, 0, arm);
          add(box(0.44, 0.02, 0.04, 0.008), light, 0.42, 0.145, 0, arm);
          add(new SphereGeometry(0.075, 20, 14), light, 0.74, 0.12, 0, arm);
          top.add(arm);
        }
        add(new SphereGeometry(0.17, 28, 18), light, 0, 0.36, 0, top);
        building.add(top);
        moving.push((time) => {
          top.rotation.y = time * 0.9;
        });
        break;
      }
      case "web": {
        // Five cabinets, one for each copy of the program that runs.
        const slice = (depth - 0.4) / 5;
        for (let i = 0; i < 5; i++) {
          const z = -depth / 2 + slice / 2 + i * (slice + 0.1);
          add(box(width, height, slice, 0.03), wall, 0, height / 2 + 0.12, z);
          add(box(width + 0.03, 0.05, slice + 0.03, 0.02), pale, 0, height + 0.13, z);
          add(
            box(0.02, height - 0.24, 0.035, 0.008),
            light,
            -width / 2 - 0.006,
            height / 2 + 0.12,
            z + slice / 2 - 0.05,
          );
          for (const x of [-0.8, 0, 0.8]) {
            const fan = add(new CylinderGeometry(0.13, 0.15, 0.06, 20), metal, x, height + 0.18, z);
            fan.castShadow = false;
          }
        }
        // Cables between them.
        for (const x of [-0.9, -0.5, 0.5, 0.9]) add(box(0.04, 0.04, depth, 0.018), metal, x, height + 0.23);
        break;
      }
      case "catalog": {
        // Four shelves with screens on them, like posters for tonight.
        const slice = (depth - 0.3) / 4;
        for (let i = 0; i < 4; i++) {
          const z = -depth / 2 + slice / 2 + i * (slice + 0.1);
          add(box(width, height, slice, 0.03), wall, 0, height / 2 + 0.12, z);
          add(box(width + 0.03, 0.05, slice + 0.03, 0.02), pale, 0, height + 0.13, z);
          add(box(width * 0.7, 0.02, 0.05, 0.008), light, 0, height + 0.16, z);
        }
        break;
      }
      case "cache": {
        // Memory: blocks of glass with something bright in each of them.
        add(box(width, 0.2, depth), wall, 0, 0.2);
        for (const x of [-1, 0, 1])
          for (const z of [-1, 0, 1]) {
            add(box(0.54, 0.46, 0.54, 0.05), glass, x * 0.67, 0.55, z * 0.67).renderOrder = 2;
            const core = add(box(0.26, 0.22, 0.26, 0.04), light, x * 0.67, 0.53, z * 0.67);
            const luck = (x * 3 + z * 5 + 9) * 1.7;
            moving.push((time) => {
              core.scale.setScalar(0.72 + 0.4 * Math.max(0, Math.sin(time * 2.6 + luck)) ** 3);
              core.rotation.y = time * 0.5 + luck;
            });
          }
        break;
      }
      case "database": {
        const plate = (height - 0.34) / 3;
        for (let i = 0; i < 3; i++) {
          const y = 0.14 + plate / 2 + i * (plate + 0.1);
          add(new CylinderGeometry(width / 2, width / 2, plate, 64), wall, 0, y);
          for (const end of [-1, 1])
            add(new TorusGeometry(width / 2, 0.028, 8, 72).rotateX(Math.PI / 2), pale, 0, y + (end * plate) / 2);
          if (i < 2)
            add(new CylinderGeometry(width / 2 - 0.09, width / 2 - 0.09, 0.1, 64), light, 0, y + plate / 2 + 0.05);
        }
        const head = new Group();
        head.position.y = height + 0.02;
        add(new CylinderGeometry(width / 2 - 0.14, width / 2 - 0.14, 0.03, 64), metal, 0, 0, 0, head);
        for (let i = 0; i < 3; i++) {
          const ring = 0.32 + i * 0.22;
          add(
            new TorusGeometry(ring, 0.012, 6, 60, Math.PI * (1.1 + i * 0.2)).rotateX(Math.PI / 2),
            light,
            0,
            0.03,
            0,
            head,
          );
        }
        building.add(head);
        moving.push((time) => {
          head.rotation.y = -time * 0.7;
        });
        break;
      }
      case "checkout": {
        // A hall without a roof. A hundred workers sit in it.
        add(box(width, height - 0.12, depth, 0.05), wall, 0, height / 2 - 0.02);
        for (const side of [-1, 1]) {
          add(box(width + 0.08, 0.16, 0.07, 0.03), pale, 0, height, (side * depth) / 2);
          add(box(0.07, 0.16, depth + 0.08, 0.03), pale, (side * width) / 2, height);
        }
        // The counter where people wait.
        add(box(0.34, 0.5, depth * 0.86, 0.05), metal, -width / 2 - 0.2, 0.32);
        add(box(0.4, 0.05, depth * 0.88, 0.02), pale, -width / 2 - 0.2, 0.59);
        for (let i = 0; i < 5; i++) add(box(0.03, 0.22, 0.32, 0.012), light, -width / 2 - 0.22, 0.75, (i - 2) * 0.64);
        break;
      }
      case "queue": {
        // A belt that carries what can wait.
        add(box(width, 0.16, depth), wall, 0, 0.18);
        add(box(width + 0.06, 0.1, 0.09, 0.03), pale, 0, 0.36, depth / 2 - 0.12);
        add(box(width + 0.06, 0.1, 0.09, 0.03), pale, 0, 0.36, -depth / 2 + 0.12);
        for (let i = 0; i < 15; i++)
          add(
            new CylinderGeometry(0.05, 0.05, depth - 0.34, 12).rotateX(Math.PI / 2),
            metal,
            -width / 2 + 0.12 + i * 0.197,
            0.33,
          );
        const card = skin(new MeshStandardMaterial({ color: 0xb98a5a, roughness: 0.85 }), this.shared);
        for (let i = 0; i < 5; i++) {
          const parcel = new Group();
          add(box(0.36, 0.3, 0.5, 0.025), card, 0, 0, 0, parcel);
          add(box(0.37, 0.02, 0.07, 0.008), light, 0, 0.15, 0, parcel);
          parcel.position.y = 0.53;
          building.add(parcel);
          moving.push((time, { states }) => {
            const pace = states.checkout === "failing" ? 0.02 : 0.1;
            const at = ((parcel.userData.at ?? i / 5) + pace * (time - (parcel.userData.time ?? time))) % 1;
            parcel.userData = { at, time };
            parcel.position.x = -width / 2 + 0.2 + at * (width - 0.4);
            parcel.scale.setScalar(Math.max(0.01, Math.min(1, at * 9, (1 - at) * 9)));
          });
        }
        break;
      }
      case "worker": {
        // It takes parcels from the belt, one after the other.
        add(box(width, height * 0.5, depth), wall, 0, height * 0.25 + 0.12);
        add(box(width + 0.04, 0.05, depth + 0.04, 0.02), pale, 0, height * 0.5 + 0.13);
        for (const [z, luck] of [
          [-0.45, 0],
          [0.45, 1.9],
        ] as const) {
          const arm = new Group();
          arm.position.set(-0.1, height * 0.5 + 0.16, z);
          add(new CylinderGeometry(0.14, 0.17, 0.12, 24), metal, 0, 0.05, 0, arm);
          const upper = new Group();
          upper.position.y = 0.1;
          add(new CapsuleGeometry(0.055, 0.42, 4, 12), pale, 0, 0.25, 0, upper);
          const lower = new Group();
          lower.position.y = 0.5;
          add(new SphereGeometry(0.075, 18, 12), light, 0, 0, 0, lower);
          add(new CapsuleGeometry(0.042, 0.36, 4, 12).translate(0, 0.21, 0), pale, 0, 0, 0, lower);
          add(box(0.14, 0.05, 0.14, 0.02), metal, 0, 0.44, 0, lower);
          upper.add(lower);
          arm.add(upper);
          building.add(arm);
          moving.push((time) => {
            const t = time * 1.1 + luck;
            arm.rotation.y = Math.sin(t) * 1.1;
            upper.rotation.z = 0.35 + Math.sin(t * 2) * 0.16;
            lower.rotation.z = 1.5 + Math.cos(t * 2) * 0.28;
          });
        }
        break;
      }
      case "payments": {
        // The tallest one, and it belongs to somebody else.
        add(box(width, height, depth, 0.06), wall, 0, height / 2 + 0.1);
        for (const [x, z] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ] as const)
          add(box(0.14, height + 0.1, 0.14, 0.03), pale, (x * width) / 2, height / 2 + 0.12, (z * depth) / 2);
        for (let floor = 0; floor < 5; floor++)
          add(box(width + 0.04, 0.035, depth + 0.04, 0.012), light, 0, 0.72 + floor * 0.62);
        add(box(width + 0.24, 0.12, depth + 0.24, 0.04), pale, 0, height + 0.18);
        add(new CylinderGeometry(0.5, 0.62, 0.3, 6), metal, 0, height + 0.38);
        const crown = add(new TorusGeometry(0.42, 0.045, 10, 48), light, 0, height + 1.02);
        const coin = add(new CylinderGeometry(0.27, 0.27, 0.06, 40).rotateX(Math.PI / 2), light, 0, height + 1.02);
        moving.push((time) => {
          crown.rotation.y = time * 0.8;
          coin.rotation.y = -time * 1.3;
        });
        add(new BoxGeometry(0.03, 0.3, 0.03), pale, 0, height + 0.55);
        break;
      }
    }

    building.position.set(at[0], 0, at[1]);
    return building;
  }

  update(delta: number, health: Health) {
    this.time += delta;
    for (const move of this.moving) move(this.time, health);
    for (const [service, activity] of this.activity)
      activity.value = health.states[service] === "failing" ? 0.12 : health.states[service] === "strained" ? 2.2 : 1;
  }

  colorOf(health: Health, service: Service) {
    return this.palette[health.states[service]];
  }
}
