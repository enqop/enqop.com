import {
  type BufferGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Palette } from "./colors";
import type { Service } from "./system";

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

const box = (width: number, height: number, depth: number, corner = 0.1) =>
  new RoundedBoxGeometry(width, height, depth, 4, corner);

/** Makes the buildings, and keeps the light at the foot of each one. */
export class Builder {
  readonly lights = new Map<Service, MeshBasicMaterial>();
  private readonly palette: Palette;
  private readonly wall: MeshStandardMaterial;
  private readonly trim: MeshStandardMaterial;

  constructor(palette: Palette) {
    this.palette = palette;
    this.wall = new MeshStandardMaterial({ roughness: 0.34, metalness: 0.55 });
    this.trim = new MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 });
    this.paint();
  }

  paint() {
    const { ground, ink } = this.palette;
    this.wall.color.copy(ground).lerp(ink, 0.045);
    this.trim.color.copy(ground).lerp(ink, 0.16);
  }

  build(service: Service) {
    const { at, size } = buildings[service];
    const [width, height, depth] = size;
    const building = new Group();
    const add = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = mesh.receiveShadow = true;
      building.add(mesh);
      return mesh;
    };

    const light = new MeshBasicMaterial({ color: this.palette.well });
    this.lights.set(service, light);
    const round = service === "database";
    const foot = round
      ? new CylinderGeometry(width / 2 + 0.09, width / 2 + 0.09, 0.08, 64)
      : box(width + 0.16, 0.08, depth + 0.16, 0.04);
    add(foot, light, 0, 0.05).castShadow = false;

    switch (service) {
      case "database": {
        const plate = (height - 0.24) / 3;
        for (let i = 0; i < 3; i++) {
          add(
            new CylinderGeometry(width / 2, width / 2, plate, 64),
            this.wall,
            0,
            0.1 + plate / 2 + i * (plate + 0.08),
          );
          if (i < 2)
            add(
              new CylinderGeometry(width / 2 - 0.1, width / 2 - 0.1, 0.08, 64),
              light,
              0,
              0.14 + (i + 1) * plate + i * 0.08,
            );
        }
        break;
      }
      case "edge": {
        // A gate: everybody walks through it.
        for (const z of [-1, 1]) add(box(width, height, 0.9), this.wall, 0, height / 2, (z * (depth - 0.9)) / 2);
        add(box(width, 0.5, depth), this.wall, 0, height - 0.25);
        add(box(width + 0.02, 0.05, depth - 0.4, 0.02), light, 0, height - 0.52);
        break;
      }
      case "web":
      case "catalog":
      case "worker": {
        // Slices, one for each copy of the program that runs.
        const slices = service === "web" ? 5 : service === "catalog" ? 4 : 3;
        const slice = (depth - (slices - 1) * 0.1) / slices;
        for (let i = 0; i < slices; i++) {
          const z = -depth / 2 + slice / 2 + i * (slice + 0.1);
          add(box(width, height, slice, 0.06), this.wall, 0, height / 2, z);
          add(box(width * 0.5, 0.03, slice * 0.24, 0.01), light, 0, height + 0.01, z);
        }
        break;
      }
      case "cache": {
        add(box(width, 0.22, depth), this.wall, 0, 0.18);
        for (const x of [-1, 0, 1])
          for (const z of [-1, 0, 1])
            add(box(0.52, height - 0.2, 0.52, 0.06), this.trim, x * 0.65, height / 2 + 0.06, z * 0.65);
        break;
      }
      case "queue": {
        add(box(width, 0.24, depth), this.wall, 0, 0.18);
        for (let i = 0; i < 5; i++) add(box(0.38, 0.34, depth * 0.62, 0.06), this.trim, -1.12 + i * 0.56, 0.44);
        break;
      }
      case "payments": {
        add(box(width, height, depth, 0.12), this.wall, 0, height / 2);
        for (let floor = 0; floor < 6; floor++)
          add(box(width + 0.03, 0.045, depth + 0.03, 0.02), this.trim, 0, 0.62 + floor * 0.5);
        add(box(width * 0.5, 0.04, depth * 0.5, 0.02), light, 0, height + 0.01);
        break;
      }
      default:
        add(box(width, height, depth), this.wall, 0, height / 2);
        if (service === "balancer") add(box(width * 0.55, 0.05, 0.12, 0.02), light, 0, height + 0.01);
    }

    building.position.set(at[0], 0, at[1]);
    return building;
  }
}
