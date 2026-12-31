import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  CatmullRomCurve3,
  type Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import type { Place } from "@/content/earth";
import type { Palette } from "./colors";
import { paintEarth } from "./earth-maps";
import { type Answer, answer, cities, dataCenters, observatory, toVector } from "./globe";

/** Requests on the way at the same time. */
const JOURNEYS = 14;
/** Seconds that the slowest one takes for one way. */
const FLIGHT = 1.7;
const REST = 0.9;
/** The next city asks after this many seconds. */
const PAUSE = 0.32;
/** How far the air reaches, with the ground at 1. */
const AIR = 1.16;

const finish = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

const ballVertex = /* glsl */ `
  varying vec2 spot;
  varying vec3 outward;
  varying vec3 east;
  varying vec3 world;
  void main() {
    // Three.js begins its ball at another longitude than a map does.
    spot = vec2(uv.x + 0.25, uv.y);
    outward = normalize(mat3(modelMatrix) * normal);
    east = mat3(modelMatrix) * vec3(normal.z, 0.0, -normal.x);
    vec4 place = modelMatrix * vec4(position, 1.0);
    world = place.xyz;
    gl_Position = projectionMatrix * viewMatrix * place;
  }
`;
const ballFragment = /* glsl */ `
  uniform sampler2D ground;
  uniform sampler2D more;
  uniform vec3 sunlight;
  uniform vec3 airColor;
  uniform float day;
  uniform float time;
  varying vec2 spot;
  varying vec3 outward;
  varying vec3 east;
  varying vec3 world;
  void main() {
    vec3 up = normalize(outward);
    vec3 look = normalize(cameraPosition - world);
    vec4 below = texture2D(ground, spot);
    vec4 over = texture2D(more, spot);
    vec3 color = below.rgb * below.rgb;
    float water = below.a;

    // Mountains turn away from the sun on one side.
    vec3 right = normalize(east + 1e-5);
    vec3 north = cross(up, right);
    float step_ = 0.0011;
    float slopeX = texture2D(more, spot + vec2(step_, 0.0)).r - texture2D(more, spot - vec2(step_, 0.0)).r;
    float slopeY = texture2D(more, spot + vec2(0.0, step_ * 2.0)).r - texture2D(more, spot - vec2(0.0, step_ * 2.0)).r;
    vec3 side = normalize(up - (right * slopeX + north * slopeY) * 1.5);

    float height = dot(up, sunlight);
    float lit = smoothstep(-0.06, 0.24, height);
    float shine = max(dot(side, sunlight), 0.0);
    // The clouds drift, and their shadows lie a little beside them.
    vec2 drift = vec2(time * 0.0011, 0.0);
    float cloud = texture2D(more, spot + drift).b;
    vec2 away = vec2(dot(sunlight, right), dot(sunlight, north)) * 0.0035;
    float shadow = texture2D(more, spot + drift + away).b;

    vec3 warm = mix(vec3(1.35, 0.62, 0.30), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.42, height));
    vec3 light = warm * (shine * 1.45 + 0.05) * lit * (1.0 - shadow * 0.62);
    vec3 result = color * light;
    // The sun on the water.
    float glance = pow(max(dot(up, normalize(sunlight + look)), 0.0), 320.0) + 0.09 * pow(max(dot(up, normalize(sunlight + look)), 0.0), 28.0);
    result += warm * glance * water * lit * 0.34 * (1.0 - cloud);

    // At night there are the towns.
    float dark = 1.0 - smoothstep(-0.12, 0.10, height);
    float towns = over.g * dark * (1.0 - cloud * 0.75);
    result += color * vec3(0.06, 0.09, 0.17) * (1.0 - lit);
    result += vec3(1.0, 0.56, 0.20) * towns * 1.5 + vec3(1.0, 0.86, 0.60) * towns * towns * 1.4;

    vec3 veil = vec3(0.74, 0.78, 0.84) * (warm * (max(height, 0.0) * 0.95 + 0.06) * lit) + vec3(0.010, 0.014, 0.026) * (1.0 - lit);
    result = mix(result, veil, cloud * 0.86);

    // Looking along the ground there is more air in between.
    float edge = 1.0 - max(dot(up, look), 0.0);
    float air = pow(edge, 3.2) * 0.9 + pow(edge, 1.4) * 0.10;
    vec3 sky = mix(vec3(1.0, 0.36, 0.14), airColor, smoothstep(-0.10, 0.22, height));
    result = mix(result, sky * 0.85, air * smoothstep(-0.28, 0.25, height));
    result += airColor * pow(edge, 4.0) * 0.07;
    gl_FragColor = vec4(result * (1.0 + day * 0.55), 1.0);
    ${finish}
  }
`;

const airVertex = /* glsl */ `
  varying vec3 world;
  void main() {
    vec4 place = modelMatrix * vec4(position, 1.0);
    world = place.xyz;
    gl_Position = projectionMatrix * viewMatrix * place;
  }
`;
/** The air beside the ball: the closer a look passes the ground, the brighter. */
const airFragment = /* glsl */ `
  uniform vec3 middle;
  uniform float radius;
  uniform vec3 sunlight;
  uniform vec3 airColor;
  uniform float day;
  varying vec3 world;
  void main() {
    vec3 way = normalize(world - cameraPosition);
    vec3 to = middle - cameraPosition;
    vec3 nearest = cameraPosition + way * dot(to, way) - middle;
    float far = length(nearest) / radius;
    float height = dot(normalize(nearest), sunlight);
    float rise = max(far - 0.985, 0.0) / ${(AIR - 1).toFixed(3)};
    float glow = exp(-rise * 5.2) * smoothstep(1.0, 0.55, rise);
    float lit = smoothstep(-0.45, 0.5, height);
    vec3 color = mix(vec3(0.9, 0.30, 0.14), airColor, smoothstep(-0.30, 0.18, height));
    gl_FragColor = vec4(color * glow * (0.05 + lit * 0.95) * mix(0.85, 0.5, day), 1.0);
    ${finish}
  }
`;

const trailVertex = /* glsl */ `
  varying float along;
  void main() {
    along = uv.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
/** Like a comet: a bright head, a long tail, and a faint line where it has been. */
const trailFragment = /* glsl */ `
  uniform vec3 color;
  uniform float head;
  uniform float back;
  uniform float fade;
  varying float along;
  void main() {
    float at = mix(along, 1.0 - along, back);
    float gone = head - at;
    float been = back > 0.5 ? 1.0 : step(0.0, gone);
    float tail = step(0.0, gone) * exp(-gone * 5.5);
    float tip = step(0.0, gone) * exp(-gone * 48.0);
    float shape = been * 0.24 + tail * 1.2 + tip * 1.4;
    gl_FragColor = vec4(mix(color, vec3(1.0), tip * 0.75) * shape * fade, 1.0);
    ${finish}
  }
`;

const beaconVertex = /* glsl */ `
  attribute vec2 state; // luck, how lately something arrived
  varying vec2 spot;
  varying vec2 now;
  void main() {
    spot = uv * 2.0 - 1.0;
    now = state;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const beaconFragment = /* glsl */ `
  uniform vec3 color;
  uniform float time;
  uniform float awake;
  varying vec2 spot;
  varying vec2 now;
  void main() {
    float far = length(spot);
    float core = smoothstep(0.17, 0.10, far);
    float beat = fract(time * 0.45 + now.x);
    float wave = smoothstep(0.07, 0.0, abs(far - beat)) * (1.0 - beat) * 0.55;
    float hit = 1.0 - now.y;
    float burst = smoothstep(0.13, 0.0, abs(far - hit)) * now.y * 1.6;
    float shape = core * (0.9 + now.y * 1.5) + (wave + burst) * step(far, 1.0) + exp(-far * 5.0) * 0.25 * step(far, 1.0);
    gl_FragColor = vec4(color * shape * awake, 1.0);
    ${finish}
  }
`;
const beamFragment = /* glsl */ `
  uniform vec3 color;
  uniform float awake;
  varying vec2 spot;
  varying vec2 now;
  void main() {
    float up = spot.y * 0.5 + 0.5;
    float thin = pow(max(1.0 - abs(spot.x), 0.0), 2.0);
    gl_FragColor = vec4(color * thin * pow(1.0 - up, 1.6) * (0.35 + now.y * 1.4) * awake, 1.0);
    ${finish}
  }
`;

const additive = { transparent: true, depthWrite: false, blending: AdditiveBlending } as const;

/** Places on the ground that shine: a ring that spreads, and light that goes straight up. */
class Beacons {
  readonly group = new Group();
  readonly awake = { value: 1 };
  private readonly state: InstancedBufferAttribute;
  private readonly places: readonly Place[];

  constructor(places: readonly Place[], color: Color, time: { value: number }, size: number) {
    this.places = places;
    this.state = new InstancedBufferAttribute(new Float32Array(places.length * 2), 2);
    places.forEach((_, index) => {
      this.state.setXY(index, (index * 0.618) % 1, 0);
    });
    const uniforms = { color: { value: color }, time, awake: this.awake };
    const flat = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const upright = new PlaneGeometry(0.16, 1.5).translate(0, 0.75, 0);
    const [up, turn, all] = [new Vector3(0, 1, 0), new Quaternion(), new Matrix4()];
    const parts = [
      { shape: flat, fragmentShader: beaconFragment, turns: [0] },
      { shape: upright, fragmentShader: beamFragment, turns: [0] },
      { shape: upright.clone().rotateY(Math.PI / 2), fragmentShader: beamFragment, turns: [0] },
    ];
    for (const { shape, fragmentShader } of parts) {
      shape.setAttribute("state", this.state);
      const material = new ShaderMaterial({
        uniforms,
        vertexShader: beaconVertex,
        fragmentShader,
        side: DoubleSide,
        ...additive,
      });
      const mesh = new InstancedMesh(shape, material, places.length);
      places.forEach((place, index) => {
        const out = new Vector3(...toVector(place));
        turn.setFromUnitVectors(up, out);
        mesh.setMatrixAt(index, all.compose(out.multiplyScalar(1.006), turn, new Vector3(size, size, size)));
      });
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);
    }
  }

  /** Something has arrived at one of them. */
  hit({ lat, lon }: Place) {
    const index = this.places.findIndex((place) => place.lat === lat && place.lon === lon);
    if (index >= 0) this.state.setY(index, 1);
  }

  update(delta: number) {
    for (let i = 0; i < this.state.count; i++) this.state.setY(i, Math.max(0, this.state.getY(i) - delta * 1.1));
    this.state.needsUpdate = true;
  }
}

interface Journey {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  answer?: Answer | undefined;
  age: number;
  /** Seconds for one way. */
  long: number;
  arrived: boolean;
}

/** Antipode's planet. People ask from their cities, and each answer has to travel. */
export class Planet {
  readonly group = new Group();
  /** How much of the day is on it, from 0 to 1. */
  readonly day = { value: 0 };
  /** Towards its sun. */
  readonly sunlight = new Vector3();
  nearby = false;
  onAnswer: ((answer: Answer) => void) | undefined;
  private readonly time = { value: 0 };
  private readonly ball: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly air: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly servers: Beacons;
  private readonly origin: Beacons;
  private readonly people: Beacons;
  private readonly journeys: Journey[];
  private readonly palette: Palette;
  private maps: WebGLRenderTarget | undefined;
  private wait = 0;
  private turn = 0;

  constructor(palette: Palette, radius: number) {
    this.palette = palette;
    const shared = {
      sunlight: { value: this.sunlight },
      airColor: { value: new Vector3(0.2, 0.48, 1.0) },
      day: this.day,
      time: this.time,
    };
    this.ball = new Mesh(
      new SphereGeometry(1, 128, 80),
      new ShaderMaterial({
        uniforms: { ...shared, ground: { value: null }, more: { value: null } },
        vertexShader: ballVertex,
        fragmentShader: ballFragment,
      }),
    );
    this.air = new Mesh(
      new SphereGeometry(AIR, 64, 40),
      new ShaderMaterial({
        uniforms: { ...shared, middle: { value: new Vector3() }, radius: { value: radius } },
        vertexShader: airVertex,
        fragmentShader: airFragment,
        side: BackSide,
        ...additive,
      }),
    );
    this.servers = new Beacons(dataCenters, palette.near, this.time, 0.11);
    this.origin = new Beacons([observatory], palette.far, this.time, 0.3);
    this.people = new Beacons(cities, palette.ink, this.time, 0.06);
    this.people.awake.value = 0.4;
    this.journeys = Array.from({ length: JOURNEYS }, () => ({
      mesh: this.createTrail(),
      age: 0,
      long: 1,
      arrived: false,
    }));
    this.group.add(
      this.ball,
      this.air,
      this.servers.group,
      this.origin.group,
      this.people.group,
      ...this.journeys.map(({ mesh }) => mesh),
    );
    this.group.scale.setScalar(radius);
  }

  /** Paints the maps. Without them it's a dark ball. */
  prepare(renderer: WebGLRenderer, wide = 2048) {
    this.maps = paintEarth(renderer, wide);
    const { ground, more } = this.ball.material.uniforms;
    if (ground) ground.value = this.maps.textures[0];
    if (more) more.value = this.maps.textures[1];
  }

  dispose() {
    this.maps?.dispose();
  }

  private createTrail() {
    const material = new ShaderMaterial({
      uniforms: {
        color: { value: this.palette.far.clone() },
        head: { value: 0 },
        back: { value: 0 },
        fade: { value: 0 },
      },
      vertexShader: trailVertex,
      fragmentShader: trailFragment,
      ...additive,
    });
    const mesh = new Mesh(new BufferGeometry(), material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return mesh;
  }

  /** Somebody asks for the site. What a visitor asks for is easier to see. */
  ask(from: Place, thick = 0.0042) {
    const journey = this.journeys[this.turn++ % JOURNEYS];
    if (!journey) return;
    const found = answer(from, this.nearby);
    const [a, b] = [new Vector3(...toVector(found.from)), new Vector3(...toVector(found.to))];
    const angle = a.angleTo(b);
    const way = Array.from({ length: 41 }, (_, step) => {
      const t = step / 40;
      const height = 1.006 + Math.sin(t * Math.PI) * Math.min(0.36, 0.02 + angle * 0.17);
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
    journey.mesh.geometry = new TubeGeometry(new CatmullRomCurve3(way), 80, thick, 6);
    journey.mesh.material.uniforms.color?.value.copy(this.nearby ? this.palette.near : this.palette.far);
    journey.mesh.visible = true;
    journey.answer = found;
    journey.age = 0;
    journey.arrived = false;
    journey.long = FLIGHT * Math.min(1, 0.22 + found.ms / 900);
    this.people.hit(from);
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

  /** `visible` is how much of the journeys to show, from 0 to 1. */
  update(delta: number, visible = 1) {
    this.time.value += delta;
    this.wait -= delta;
    if (this.wait <= 0) {
      const city = cities[Math.floor(Math.random() * cities.length)];
      if (city) this.ask(city);
      this.wait = PAUSE;
    }
    for (const journey of this.journeys) {
      const { mesh, answer: found, long } = journey;
      if (!found) continue;
      journey.age += delta;
      const way = journey.age / long;
      if (way >= 1 && !journey.arrived) {
        journey.arrived = true;
        (this.nearby ? this.servers : this.origin).hit(found.to);
      }
      const { head, back, fade } = mesh.material.uniforms;
      // There, and back again with the page.
      if (back) back.value = way > 1 ? 1 : 0;
      if (head) head.value = way > 1 ? way - 1 : way;
      if (fade) fade.value = visible * Math.min(1, Math.max(0, (long * 2 + REST - journey.age) / REST));
      if (journey.age > long * 2 + REST) mesh.visible = false;
    }
    const { servers, origin, people } = this;
    // The copies are asleep until they may answer.
    servers.awake.value += ((this.nearby ? 1 : 0.22) * visible - servers.awake.value) * Math.min(1, delta * 3);
    origin.awake.value += ((this.nearby ? 0.35 : 1) * visible - origin.awake.value) * Math.min(1, delta * 3);
    for (const beacons of [servers, origin, people]) beacons.update(delta);
    const { middle } = this.air.material.uniforms;
    if (middle) this.group.getWorldPosition(middle.value);
  }
}
