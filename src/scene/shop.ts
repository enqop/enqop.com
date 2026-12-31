import {
  BufferGeometry,
  Color,
  CurvePath,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineCurve3,
  LineSegments,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  QuadraticBezierCurve3,
  SphereGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Builder, buildings } from "./buildings";
import type { Palette } from "./colors";
import type { Vector } from "./globe";
import { type Health, ROOM, type Service, services } from "./system";

interface Pipe {
  from: Vector | Service;
  to: Service;
  /** Requests on the way at the same time, on a good day. */
  traffic: number;
}

const pipes: readonly Pipe[] = [
  { from: [-9.8, 0, 0], to: "edge", traffic: 8 },
  { from: "edge", to: "balancer", traffic: 10 },
  { from: "balancer", to: "web", traffic: 10 },
  { from: "web", to: "catalog", traffic: 12 },
  { from: "catalog", to: "cache", traffic: 9 },
  { from: "catalog", to: "database", traffic: 4 },
  { from: "web", to: "checkout", traffic: 9 },
  { from: "checkout", to: "database", traffic: 6 },
  { from: "checkout", to: "payments", traffic: 8 },
  { from: "checkout", to: "queue", traffic: 5 },
  { from: "queue", to: "worker", traffic: 4 },
];

const FLOOR = 0.16;
const SPEED = 4.2;
const DESKS = 10;

/** People side by side in the line. */
const ABREAST = 16;

/** A place in the line in front of the checkout. */
function seat(index: number): Vector {
  const [x, z] = buildings.checkout.at;
  return [x - 2.4 - Math.floor(index / ABREAST) * 0.27, 0.12, z + 0.5 + (index % ABREAST) * 0.27];
}

const spot = (end: Vector | Service) =>
  typeof end === "string"
    ? new Vector3(buildings[end].at[0], FLOOR, buildings[end].at[1])
    : new Vector3(...end).setY(FLOOR);

/** Along the floor with one step to the side, and round corners. */
function route(pipe: Pipe) {
  const [a, b] = [spot(pipe.from), spot(pipe.to)];
  const path = new CurvePath<Vector3>();
  if (Math.abs(a.z - b.z) < 0.1) {
    path.add(new LineCurve3(a, b));
    return path;
  }
  const middle = (a.x + b.x) / 2;
  const side = Math.sign(b.z - a.z) * 0.5;
  const corners = [new Vector3(middle, FLOOR, a.z), new Vector3(middle, FLOOR, b.z)] as const;
  const step = { x: new Vector3(0.5, 0, 0), z: new Vector3(0, 0, side) };
  const turnIn = corners[0].clone().sub(step.x);
  const turnOut = corners[0].clone().add(step.z);
  const backIn = corners[1].clone().sub(step.z);
  const backOut = corners[1].clone().add(step.x);
  path.add(new LineCurve3(a, turnIn));
  path.add(new QuadraticBezierCurve3(turnIn, corners[0], turnOut));
  path.add(new LineCurve3(turnOut, backIn));
  path.add(new QuadraticBezierCurve3(backIn, corners[1], backOut));
  path.add(new LineCurve3(backOut, b));
  return path;
}

/** Wakeful's ticket shop, with a building for each service and a dot for each request. */
export class Shop {
  readonly group = new Group();
  private readonly palette: Palette;
  private readonly builder: Builder;
  private readonly flows;
  private readonly requests;
  private readonly people;
  private readonly desks;
  private readonly pose = new Object3D();
  private readonly bright = new Color();
  private shown = 0;

  /** `person` is somebody who looks towards the checkout, in the size of the shop. */
  constructor(palette: Palette, person: BufferGeometry) {
    this.palette = palette;
    this.builder = new Builder(palette);
    for (const service of services) this.group.add(this.builder.build(service));

    this.flows = pipes.map((pipe) => {
      const path = route(pipe);
      return { ...pipe, path, length: path.getLength(), moved: Math.random() * 10 };
    });
    this.group.add(this.drawFloor());

    const total = pipes.reduce((sum, { traffic }) => sum + traffic, 0);
    this.requests = this.repeat(new SphereGeometry(0.045, 12, 8), new MeshBasicMaterial(), total);
    this.people = this.repeat(person, new MeshStandardMaterial({ roughness: 0.6 }), ROOM);
    this.desks = this.repeat(
      new RoundedBoxGeometry(0.24, 0.14, 0.24, 2, 0.04),
      new MeshStandardMaterial({ roughness: 0.5 }),
      DESKS * DESKS,
    );
    this.placeDesks();
    for (let i = 0; i < ROOM; i++) {
      this.pose.position.set(...seat(i)).setY(0.02);
      this.pose.updateMatrix();
      this.people.setMatrixAt(i, this.pose.matrix);
      this.people.setColorAt(i, this.crowd());
    }
  }

  /** People who wait are not signs. They only have a little of that colour. */
  private crowd() {
    return this.palette.failing.clone().lerp(this.palette.ground, 0.62);
  }

  private repeat<M extends MeshBasicMaterial | MeshStandardMaterial>(
    geometry: BufferGeometry,
    material: M,
    count: number,
  ) {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private drawFloor() {
    const points = this.flows.flatMap(({ path }) => {
      const way = path.getSpacedPoints(80);
      return way.slice(1).flatMap((point, index) => [way[index] ?? point, point]);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(
        points.flatMap(({ x, z }) => [x, 0.03, z]),
        3,
      ),
    );
    return new LineSegments(
      geometry,
      new LineBasicMaterial({ color: this.palette.muted, transparent: true, opacity: 0.45 }),
    );
  }

  private placeDesks() {
    const { at, size } = buildings.checkout;
    const place = new Matrix4();
    for (let i = 0; i < DESKS * DESKS; i++) {
      const [column, row] = [i % DESKS, Math.floor(i / DESKS)];
      place.setPosition(at[0] + (column - 4.5) * 0.32, size[1] + 0.07, at[1] + (row - 4.5) * 0.32);
      this.desks.setMatrixAt(i, place);
    }
  }

  /** After the colours of the theme have changed. */
  paint() {
    this.builder.paint();
    for (let i = 0; i < ROOM; i++) this.people.setColorAt(i, this.crowd());
    if (this.people.instanceColor) this.people.instanceColor.needsUpdate = true;
  }

  private colorOf(state: Health["states"][Service]): Color {
    return this.palette[state];
  }

  update(delta: number, health: Health) {
    for (const [service, material] of this.builder.lights)
      material.color.lerp(
        this.bright.copy(this.colorOf(health.states[service])).multiplyScalar(0.62),
        Math.min(1, delta * 6),
      );

    let index = 0;
    for (const flow of this.flows) {
      const slow = health.states.payments === "failing";
      const stuck = flow.from === "checkout" || flow.to === "worker" || flow.from === "queue";
      flow.moved += delta * SPEED * (slow && stuck ? 0.12 : 1);
      const color = slow && flow.to === "payments" ? this.palette.failing : this.palette.flow;
      for (let i = 0; i < flow.traffic; i++, index++) {
        // Requests are not soldiers: a fixed offset for each keeps them from marching in step.
        const offset = ((i + 0.55 * Math.sin(i * 12.9898)) / flow.traffic + 1) * flow.length;
        const at = ((flow.moved + offset) % flow.length) / flow.length;
        this.pose.position.copy(flow.path.getPointAt(at));
        this.pose.scale.setScalar(Math.min(1, at * 6));
        this.pose.updateMatrix();
        this.requests.setMatrixAt(index, this.pose.matrix);
        this.requests.setColorAt(index, this.bright.copy(color).multiplyScalar(1.7));
      }
    }
    this.requests.instanceMatrix.needsUpdate = true;
    if (this.requests.instanceColor) this.requests.instanceColor.needsUpdate = true;

    this.shown += (health.waiting - this.shown) * Math.min(1, delta * 8);
    this.people.count = Math.round(this.shown);

    const busy = Math.round(health.busy * DESKS * DESKS);
    for (let i = 0; i < DESKS * DESKS; i++) {
      const full = this.colorOf(health.busy > 0.97 ? "failing" : "well");
      this.desks.setColorAt(i, i < busy ? full : this.palette.idle);
    }
    if (this.desks.instanceColor) this.desks.instanceColor.needsUpdate = true;
  }
}
