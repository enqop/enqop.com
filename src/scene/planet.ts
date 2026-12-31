import {
  BufferGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  type Raycaster,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { Place } from "@/content/earth";
import type { Palette } from "./colors";
import { createDots } from "./dots";
import {
  type Answer,
  answer,
  cities,
  dataCenters,
  landDots,
  observatory,
  toPlace,
  toVector,
  type Vector,
} from "./globe";

/** A little above the ground, so the ball never cuts into them. */
const MARKER_HEIGHT = 1.015;
const LAND_DOTS = 46_000;
/** Answers on the way at the same time. */
const JOURNEYS = 9;
const FLIGHT = 1.5;
const REST = 1.6;
/** Turns to the next city this often, in seconds. */
const PAUSE = 0.55;

const trailVertex = /* glsl */ `
  varying float along;
  void main() {
    along = uv.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const trailFragment = /* glsl */ `
  uniform vec3 color;
  uniform float head;
  uniform float fade;
  varying float along;
  void main() {
    if (along > head) discard;
    float tip = smoothstep(head - 0.12, head, along) * step(head, 0.999);
    gl_FragColor = vec4(mix(color, vec3(1.0), tip * 0.7), fade * (0.8 + 0.2 * tip));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const rimVertex = /* glsl */ `
  varying vec3 outward;
  varying vec3 seen;
  void main() {
    vec4 place = modelViewMatrix * vec4(position, 1.0);
    outward = normalize(normalMatrix * normal);
    seen = normalize(-place.xyz);
    gl_Position = projectionMatrix * place;
  }
`;
const rimFragment = /* glsl */ `
  uniform vec3 color;
  uniform vec3 body;
  uniform float day;
  varying vec3 outward;
  varying vec3 seen;
  void main() {
    float rim = pow(1.0 - max(dot(outward, seen), 0.0), 3.2);
    float sun = smoothstep(-0.5, 0.9, dot(outward, normalize(vec3(-0.6, 0.7, 0.5))));
    vec3 lit = mix(vec3(0.05, 0.06, 0.1), vec3(0.62, 0.42, 0.36), sun) * day;
    gl_FragColor = vec4(body + lit + color * (rim * 0.3 + 0.018) * sun, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const marker = (place: Place): Vector => {
  const [x, y, z] = toVector(place);
  return [x * MARKER_HEIGHT, y * MARKER_HEIGHT, z * MARKER_HEIGHT];
};

interface Journey {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  answer?: Answer;
  age: number;
}

/** Antipode's planet. People ask from their cities, and each answer has to travel. */
export class Planet {
  readonly group = new Group();
  /** How much of the day is on it, from 0 to 1. */
  readonly day = { value: 0 };
  nearby = false;
  onAnswer: ((answer: Answer) => void) | undefined;
  private readonly ball: Mesh;
  private readonly servers;
  private readonly origin;
  private readonly journeys: Journey[];
  private readonly palette: Palette;
  private readonly dots;
  private wait = 0;
  private turn = 0;

  constructor(palette: Palette, radius: number) {
    this.palette = palette;
    this.ball = new Mesh(
      new SphereGeometry(0.992, 96, 64),
      new ShaderMaterial({
        uniforms: { color: { value: palette.ink }, body: { value: palette.ground }, day: this.day },
        vertexShader: rimVertex,
        fragmentShader: rimFragment,
      }),
    );
    this.servers = createDots(dataCenters.map(marker), { color: palette.near, size: 0.03, ball: true });
    this.origin = createDots([marker(observatory)], { color: palette.far, size: 0.05, ball: true });
    this.dots = [
      createDots(landDots(LAND_DOTS), { color: palette.ink, size: 0.0105, opacity: 0.72, ball: true }),
      this.servers,
      this.origin,
    ];
    this.journeys = Array.from({ length: JOURNEYS }, () => ({ mesh: this.createTrail(), age: 0 }));
    this.group.add(this.ball, ...this.dots, ...this.journeys.map(({ mesh }) => mesh));
    this.group.scale.setScalar(radius);
  }

  private createTrail() {
    const material = new ShaderMaterial({
      uniforms: { color: { value: this.palette.far.clone() }, head: { value: 0 }, fade: { value: 0 } },
      vertexShader: trailVertex,
      fragmentShader: trailFragment,
      transparent: true,
      depthWrite: false,
    });
    const mesh = new Mesh(new BufferGeometry(), material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Somebody asks for the site. */
  ask(from: Place) {
    const journey = this.journeys[this.turn++ % JOURNEYS];
    if (!journey) return;
    const found = answer(from, this.nearby);
    const [a, b] = [new Vector3(...toVector(found.from)), new Vector3(...toVector(found.to))];
    const angle = a.angleTo(b);
    const way = Array.from({ length: 33 }, (_, step) => {
      const t = step / 32;
      const height = 1.004 + Math.sin(t * Math.PI) * Math.min(0.42, angle * 0.2);
      // Both ends turned towards each other, on the great circle between them.
      const place =
        angle < 0.001
          ? a.clone()
          : a
              .clone()
              .multiplyScalar(Math.sin((1 - t) * angle))
              .addScaledVector(b, Math.sin(t * angle));
      return place.normalize().multiplyScalar(height);
    });
    journey.mesh.geometry.dispose();
    journey.mesh.geometry = new TubeGeometry(new CatmullRomCurve3(way), 72, 0.0024, 6);
    journey.mesh.material.uniforms.color?.value.copy(this.nearby ? this.palette.near : this.palette.far);
    journey.mesh.visible = true;
    journey.answer = found;
    journey.age = 0;
    this.onAnswer?.(found);
  }

  /** Forgets every journey, after the way to the answer has changed. */
  clear() {
    for (const journey of this.journeys) {
      journey.answer = undefined;
      journey.mesh.visible = false;
    }
    this.wait = 0;
  }

  /** The place under a pointer. */
  placeAt(ray: Raycaster) {
    const [hit] = ray.intersectObject(this.ball);
    if (!hit) return;
    const { x, y, z } = this.ball.worldToLocal(hit.point).normalize();
    return toPlace("the place you pressed", [x, y, z]);
  }

  /** `height` of the drawing in pixels, and how much of the journeys to show, from 0 to 1. */
  update(delta: number, height: number, visible = 1) {
    this.wait -= delta;
    if (this.wait <= 0) {
      const city = cities[Math.floor(Math.random() * cities.length)];
      if (city) this.ask(city);
      this.wait = PAUSE;
    }
    for (const { mesh, answer: found, ...journey } of this.journeys) {
      if (!found) continue;
      const { head, fade } = mesh.material.uniforms;
      if (head) head.value = Math.min(1, journey.age / (FLIGHT * Math.min(1, 0.25 + found.ms / 700)));
      if (fade) fade.value = visible * Math.min(1, Math.max(0, (FLIGHT + REST - journey.age) / 0.6));
    }
    for (const journey of this.journeys) journey.age += delta;
    this.servers.visible = this.nearby;
    for (const { material } of this.dots) if (material.uniforms.pixels) material.uniforms.pixels.value = height / 2;
  }
}
