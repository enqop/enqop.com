import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  type IUniform,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector3,
} from "three";
import { districts } from "@/content/geoscan";
import { type Air, air, finish, noise, paint, skin } from "../air";
import { createGlow, Kit } from "../kit";
import { luckOf } from "../luck";

/** The city is round, and this far from its middle to its edge. */
export const CITY = 3.9;
/** A road goes around the middle, and another one around everything. */
const ROADS = [1.42, 2.72] as const;
const ROAD = 0.07;
const MANY = districts.length;
const SLICE = (Math.PI * 2) / MANY;
const HARBOUR = 0;
const GARDENS = 5;

/** Which district lies in a direction from the middle of the city. */
export const districtAt = (x: number, z: number) => {
  const turn = (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1;
  return Math.floor(turn * MANY) % MANY;
};

/** The middle of a district, `out` meters from the middle of the city. */
export const middleOf = (district: number, out: number) => {
  const turn = (district + 0.5) * SLICE;
  return { x: Math.sin(turn) * out, z: Math.cos(turn) * out, turn };
};

/** Where the water of the harbour begins, in the sums of the shaders and in these. */
const shore = (turn: number) => 2.86 + 0.16 * Math.sin(turn * 9) + 0.1 * Math.sin(turn * 17 + 1);

const map = /* glsl */ `
  uniform vec3 center;
  uniform float odds[${MANY}];
  uniform float grown;
  uniform float chosen;
  #define SLICE ${SLICE.toFixed(6)}
  float turnOf(vec2 p) { return mod(atan(p.x, p.y) + 6.283185, 6.283185); }
  float shoreAt(float turn) { return 2.86 + 0.16 * sin(turn * 9.0) + 0.10 * sin(turn * 17.0 + 1.0); }
  float heatAt(vec2 p) {
    float sum = 0.0;
    for (int i = 0; i < ${MANY}; i++) {
      float turn = (float(i) + 0.5) * SLICE;
      vec2 off = p - vec2(sin(turn), cos(turn)) * 2.05;
      sum += odds[i] * exp(-dot(off, off) / 0.95);
      off = p - vec2(sin(turn + 0.22), cos(turn + 0.22)) * 2.95;
      sum += odds[i] * 0.45 * exp(-dot(off, off) / 0.22);
      off = p - vec2(sin(turn - 0.26), cos(turn - 0.26)) * 1.55;
      sum += odds[i] * 0.4 * exp(-dot(off, off) / 0.12);
    }
    return clamp(sum * 2.1, 0.0, 1.0) * grown;
  }
  vec3 heatColor(float heat) {
    vec3 color = mix(vec3(0.02, 0.16, 0.42), vec3(0.42, 0.09, 0.46), smoothstep(0.10, 0.38, heat));
    color = mix(color, vec3(1.05, 0.24, 0.10), smoothstep(0.34, 0.62, heat));
    return mix(color, vec3(1.30, 0.80, 0.24), smoothstep(0.62, 0.95, heat));
  }
`;

const groundFragment = /* glsl */ `
  uniform float time;
  varying vec2 at;
  varying vec3 world;
  ${air}
  ${noise}
  ${map}
  float line(float far, float wide) {
    float soft = fwidth(far) * 1.2 + 0.002;
    return 1.0 - smoothstep(wide - soft, wide + soft, abs(far));
  }
  void main() {
    float out_ = length(at);
    float turn = turnOf(at);
    float district = floor(turn / SLICE);
    float inside = turn - (district + 0.5) * SLICE;
    float water = (1.0 - step(0.5, district)) * smoothstep(-0.02, 0.02, out_ - shoreAt(turn));
    vec3 color = vec3(0.050, 0.057, 0.068) * (0.8 + 0.4 * noise(at * 9.0));
    // The gardens are green.
    float green = step(${(GARDENS - 0.5).toFixed(1)}, district) * smoothstep(0.38, 0.55, noise(at * 2.6 + 4.0) + 0.12);
    color = mix(color, vec3(0.026, 0.070, 0.032), green);
    // Roads between the districts, and two around the middle.
    float side = (SLICE * 0.5 - abs(inside)) * out_;
    float road = max(line(side, 0.075), max(line(out_ - ${ROADS[0]}, ${ROAD}), line(out_ - ${ROADS[1]}, ${ROAD})));
    float mark = max(line(side, 0.005), max(line(out_ - ${ROADS[0]}, 0.005), line(out_ - ${ROADS[1]}, 0.005)));
    road *= 1.0 - water;
    color = mix(color, vec3(0.020, 0.023, 0.029), road);
    color += vec3(1.0, 0.72, 0.36) * mark * (1.0 - water) * 0.35;
    // Waves, and the lights of the harbour on them.
    float wave_ = noise(at * vec2(14.0, 22.0) + vec2(time * 0.4, time * 0.25));
    vec3 sea = vec3(0.008, 0.036, 0.062) + vec3(0.10, 0.30, 0.42) * pow(wave_, 6.0) * 0.8;
    sea += vec3(0.8, 0.5, 0.2) * exp(-abs(out_ - shoreAt(turn)) * 14.0) * wave_ * 0.35;
    color = mix(color, sea, water);
    color *= 1.0 + day * 5.0;
    // The forecast lies on the ground, too, and the chosen district glows.
    float heat = heatAt(at);
    color += heatColor(heat) * grown * (0.10 + heat * 0.75) * (1.0 - road * 0.4);
    float mine = 1.0 - step(0.5, abs(district - chosen));
    float edge = exp(-side * 13.0) + exp(-abs(out_ - ${CITY.toFixed(2)}) * 11.0);
    color += vec3(0.30, 0.78, 1.0) * mine * (0.02 + edge * (0.42 + 0.2 * sin(time * 4.0)));
    gl_FragColor = vec4(inAir(color, world), 1.0);
    ${finish}
  }
`;
const groundVertex = /* glsl */ `
  varying vec2 at;
  varying vec3 world;
  void main() {
    at = position.xz;
    vec4 place = modelMatrix * vec4(position, 1.0);
    world = place.xyz;
    gl_Position = projectionMatrix * viewMatrix * place;
  }
`;

/** The forecast as a landscape of glass over the roofs, with a line for each step. */
const veilVertex = /* glsl */ `
  varying vec2 at;
  varying float heat;
  ${map}
  void main() {
    at = position.xz;
    heat = heatAt(at);
    vec3 place = position;
    place.y += 0.12 + heat * 1.15;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
  }
`;
const veilFragment = /* glsl */ `
  uniform float time;
  uniform float day;
  varying vec2 at;
  varying float heat;
  ${map}
  void main() {
    float steps = heat * 11.0;
    float soft = fwidth(steps) * 1.1;
    float line = 1.0 - smoothstep(0.0, soft + 0.02, abs(fract(steps - 0.5) - 0.5));
    float edge = smoothstep(${CITY.toFixed(2)}, ${(CITY - 0.5).toFixed(2)}, length(at));
    float sweep = exp(-pow((fract(time * 0.16) * 1.3 - heat) * 9.0, 2.0)) * 0.35;
    vec3 color = heatColor(heat) * (line * 0.95 + 0.16 + heat * 0.24 + sweep);
    gl_FragColor = vec4(color * 0.72 * edge * grown * smoothstep(0.03, 0.14, heat) * (1.0 + day * 0.6), 1.0);
    ${finish}
  }
`;

const windows = /* glsl */ `
  vec3 flat_ = normalize(cross(dFdx(inWorld), dFdy(inWorld)));
  vec3 inside = inWorld - center;
  float wall = 1.0 - smoothstep(0.35, 0.7, abs(flat_.y));
  vec2 pane = vec2(dot(inside.xz, normalize(vec2(-flat_.z, flat_.x) + 1e-4)) / 0.034, inside.y / 0.046);
  vec2 cell_ = floor(pane);
  vec2 in_ = fract(pane);
  float glass = step(0.24, in_.x) * step(in_.x, 0.80) * step(0.26, in_.y) * step(in_.y, 0.80);
  float home = luck(cell_ + floor(inside.xz * 3.0) * 7.3);
  float blur = smoothstep(0.35, 1.1, max(fwidth(pane.x), fwidth(pane.y)));
  float shining = mix(glass * step(0.56, home), 0.13, blur) * wall * smoothstep(0.02, 0.05, inside.y);
  vec3 tone = mix(vec3(1.0, 0.62, 0.26), vec3(0.62, 0.84, 1.0), step(0.86, home));
  totalEmissiveRadiance += tone * shining * mix(0.8, 0.10, day);
  float under = heatAt(inside.xz);
  totalEmissiveRadiance += heatColor(under) * under * (0.30 + 0.35 * (1.0 - wall)) * grown;
`;

/** A house with a roof. All of them stand on the ground, and are one unit wide, high and deep. */
const house = () => {
  const geometry = new BufferGeometry();
  const [a, b, h] = [0.5, 0.5, 0.62];
  const corners = {
    p: [-a, 0, -b],
    q: [a, 0, -b],
    r: [a, 0, b],
    s: [-a, 0, b],
    P: [-a, h, -b],
    Q: [a, h, -b],
    R: [a, h, b],
    S: [-a, h, b],
    m: [0, 1, -b],
    n: [0, 1, b],
  } as const;
  const faces = "srRsRS qpPqPQ rqQrQR psSpSP SRn QPm RQmRmn PSnPnm".replaceAll(" ", "");
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      [...faces].flatMap((key) => corners[key as keyof typeof corners]),
      3,
    ),
  );
  geometry.computeVertexNormals();
  return geometry;
};

type Shape = "block" | "house" | "tower" | "tree";
interface Building {
  shape: Shape;
  x: number;
  z: number;
  turn: number;
  wide: number;
  deep: number;
  tall: number;
}

/** What stands where. Every district is built in its own way, along its own roads. */
function plan() {
  const list: Building[] = [];
  let index = 0;
  districts.forEach((_, district) => {
    const { turn } = middleOf(district, 1);
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    const old = district === 1;
    const step = old ? 0.17 : 0.235;
    for (let out = 0.36; out < CITY - 0.12; out += step)
      for (let side = -2.1; side < 2.1; side += step) {
        index++;
        const [x, z] = [s * out + c * side, c * out - s * side];
        const far = Math.hypot(x, z);
        if (far > CITY - 0.16 || far < 0.3 || districtAt(x, z) !== district) continue;
        const angle = Math.atan2(side, out);
        // Nothing is built on a road, on the water, or where something else will stand.
        if ((SLICE / 2 - Math.abs(angle)) * far < 0.17) continue;
        if (ROADS.some((road) => Math.abs(far - road) < 0.17)) continue;
        if (district === HARBOUR && far > shore((turn + angle + Math.PI * 2) % (Math.PI * 2)) - 0.14) continue;
        const mark = middleOf(district, 2.07);
        if (Math.hypot(x - mark.x, z - mark.z) < (district === 1 || district === GARDENS ? 0.24 : 0.42)) continue;
        const luck = luckOf(index, 4);
        const more = luckOf(index, 9);
        const base = { x, z, turn };
        if (district === GARDENS && far > 1.5) {
          if (luck < 0.62) list.push({ ...base, shape: "tree", wide: 0.14, deep: 0.14, tall: 0.14 + more * 0.15 });
          else if (luck > 0.86) list.push({ ...base, shape: "house", wide: 0.13, deep: 0.17, tall: 0.13 });
          continue;
        }
        const high = Math.exp(-(far * far) / 1.1);
        if (high > 0.22) {
          list.push({
            ...base,
            shape: more > 0.55 ? "tower" : "block",
            wide: step * 0.74,
            deep: step * 0.74,
            tall: 0.24 + high * (0.2 + luck * 1.0),
          });
        } else if (old) {
          list.push({
            ...base,
            turn: turn + (more > 0.5 ? Math.PI / 2 : 0),
            shape: "house",
            wide: 0.125,
            deep: 0.15,
            tall: 0.12 + luck * 0.12,
          });
        } else if (luck < 0.1) list.push({ ...base, shape: "tree", wide: 0.13, deep: 0.13, tall: 0.18 });
        else
          list.push({
            ...base,
            shape: luck > 0.93 && district !== 3 ? "tower" : "block",
            wide: step * (0.6 + more * 0.22),
            deep: step * (0.62 + luckOf(index, 12) * 0.2),
            tall:
              (district === 3 ? 0.11 : 0.12) + luck ** 2 * (district === 3 ? 0.14 : 0.42) + (luck > 0.93 ? 0.35 : 0),
          });
      }
  });
  return list;
}

/** Something that drives: on one of the rings, or in and out between two districts. */
interface Car {
  road: number;
  at: number;
  speed: number;
}
const CARS = 96;

/** A small city that doesn't exist, with everything that moves in it. */
export class City {
  readonly group = new Group();
  readonly uniforms: {
    center: IUniform<Vector3>;
    odds: IUniform<number[]>;
    grown: IUniform<number>;
    chosen: IUniform<number>;
  };
  private readonly cars: Car[];
  private readonly lights: InstancedMesh;
  private readonly train: Mesh[];
  private readonly veil: Mesh;
  private readonly boats: Mesh[];
  private time = 0;

  constructor(shared: Air, center: Vector3) {
    this.uniforms = {
      center: { value: center },
      odds: { value: districts.map(() => 0) },
      grown: { value: 0 },
      chosen: { value: -1 },
    };
    const { uniforms, group } = this;
    group.position.copy(center);
    const ground = new Mesh(
      new CircleGeometry(CITY, 128).rotateX(-Math.PI / 2),
      paint(shared, { uniforms, vertexShader: groundVertex, fragmentShader: groundFragment }),
    );
    group.add(ground);
    this.veil = new Mesh(
      new RingGeometry(0.01, CITY, 132, 44).rotateX(-Math.PI / 2),
      paint(shared, {
        uniforms,
        vertexShader: veilVertex,
        fragmentShader: veilFragment,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      }),
    );
    this.veil.frustumCulled = false;
    this.veil.renderOrder = 4;
    group.add(this.veil);

    const built = this.material(shared, 0x5d6878);
    const list = plan();
    const tower = new Kit();
    tower.add(new BoxGeometry(1, 0.62, 1).translate(0, 0.31, 0), built);
    tower.add(new BoxGeometry(0.72, 0.24, 0.72).translate(0, 0.74, 0), built);
    tower.add(new BoxGeometry(0.4, 0.1, 0.4).translate(0, 0.91, 0), built);
    tower.add(new CylinderGeometry(0.02, 0.04, 0.3, 5).translate(0, 1.1, 0), built);
    const holder = new Group();
    tower.build(holder);
    const leaves = skin(new MeshStandardMaterial({ color: 0x2c5a35, roughness: 0.9 }), shared);
    const shapes: Record<Shape, { geometry: BufferGeometry; material: MeshStandardMaterial }> = {
      block: { geometry: new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material: built },
      house: { geometry: house(), material: this.material(shared, 0xa58c78) },
      tower: { geometry: (holder.children[0] as Mesh).geometry, material: built },
      tree: { geometry: new ConeGeometry(0.5, 1, 7).translate(0, 0.55, 0), material: leaves },
    };
    const [all, turn, up] = [new Matrix4(), new Quaternion(), new Vector3(0, 1, 0)];
    for (const [shape, { geometry, material }] of Object.entries(shapes)) {
      const some = list.filter((building) => building.shape === shape);
      const mesh = new InstancedMesh(geometry, material, some.length);
      some.forEach(({ x, z, turn: yaw, wide, deep, tall }, index) => {
        turn.setFromAxisAngle(up, yaw);
        mesh.setMatrixAt(index, all.compose(new Vector3(x, 0, z), turn, new Vector3(wide, tall, deep)));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    this.landmarks(shared, built);

    this.cars = Array.from({ length: CARS }, (_, index) => ({
      road: index % (2 + MANY),
      at: luckOf(index, 21) * Math.PI * 2,
      speed: (index % 2 ? 1 : -1) * (0.16 + luckOf(index, 22) * 0.14),
    }));
    this.lights = new InstancedMesh(new BoxGeometry(0.014, 0.014, 0.042), skin(new MeshBasicMaterial(), shared), CARS);
    const [front, back] = [new Color(1.1, 0.92, 0.62), new Color(1.2, 0.16, 0.08)];
    this.cars.forEach((_, index) => {
      this.lights.setColorAt(index, index % 2 ? front : back);
    });
    this.lights.frustumCulled = false;
    group.add(this.lights);

    const coach = skin(new MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.35, metalness: 0.3 }), shared);
    this.train = Array.from({ length: 6 }, () => {
      const mesh = new Mesh(new BoxGeometry(0.075, 0.07, 0.2), coach);
      group.add(mesh);
      return mesh;
    });
    const hull = skin(new MeshStandardMaterial({ color: 0xc94f35, roughness: 0.6 }), shared);
    const deck = skin(new MeshStandardMaterial({ color: 0xe6e9ee, roughness: 0.6 }), shared);
    this.boats = [0.3, 0.72].map((share) => {
      const boat = new Mesh(new BoxGeometry(0.11, 0.06, 0.38), hull);
      const cabin = new Mesh(new BoxGeometry(0.09, 0.09, 0.08), deck);
      cabin.position.set(0, 0.07, -0.12);
      const load = new Mesh(new BoxGeometry(0.085, 0.05, 0.18), built);
      load.position.set(0, 0.05, 0.05);
      boat.add(cabin, load);
      boat.userData.share = share;
      group.add(boat);
      return boat;
    });
  }

  private material(shared: Air, color: number) {
    const material = skin(new MeshStandardMaterial({ color, roughness: 0.72 }), shared, { before: `${noise}\n${map}` });
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n${windows}`,
      );
    };
    material.customProgramCacheKey = () => "city";
    return material;
  }

  /** One thing in each district that nobody could mistake for another one. */
  private landmarks(shared: Air, built: MeshStandardMaterial) {
    const kit = new Kit();
    const { group } = this;
    const red = skin(new MeshStandardMaterial({ color: 0xc4492f, roughness: 0.6 }), shared);
    const pale = skin(new MeshStandardMaterial({ color: 0xc9cdd3, roughness: 0.6 }), shared);
    const glass = skin(
      new MeshStandardMaterial({ color: 0x4d7f95, roughness: 0.2, metalness: 0.4, emissive: 0x23607c }),
      shared,
    );
    const place = (district: number, out: number, side = 0) => {
      const { turn } = middleOf(district, 1);
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      return [s * out + c * side, c * out - s * side, turn] as const;
    };
    // Cranes at the water.
    for (const side of [-0.95, -0.35, 0.3, 0.9]) {
      const [x, z, turn] = place(HARBOUR, 2.62, side);
      for (const leg of [-0.07, 0.07]) kit.add(new BoxGeometry(0.016, 0.36, 0.016), red, x + leg, 0.18, z, turn);
      kit.add(new BoxGeometry(0.03, 0.03, 0.62), red, x, 0.37, z, turn);
      kit.add(new BoxGeometry(0.05, 0.05, 0.05), pale, x, 0.33, z, turn);
    }
    // A church in the old town.
    {
      const [x, z, turn] = place(1, 2.07);
      kit
        .add(house().scale(0.17, 0.26, 0.34), pale, x, 0, z, turn)
        .add(new BoxGeometry(0.09, 0.42, 0.09), pale, x + Math.sin(turn) * 0.19, 0.21, z + Math.cos(turn) * 0.19, turn);
      kit.add(
        new ConeGeometry(0.075, 0.3, 4).rotateY(Math.PI / 4),
        red,
        x + Math.sin(turn) * 0.19,
        0.57,
        z + Math.cos(turn) * 0.19,
        turn,
      );
    }
    // The hall of the station, with its tracks.
    {
      const [x, z, turn] = place(2, 2.07);
      const hall = new CylinderGeometry(0.21, 0.21, 0.74, 24, 1, false, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateX(-Math.PI / 2);
      kit.add(hall, glass, x, 0.02, z, turn);
      for (const end of [-0.37, 0, 0.37]) {
        const [ex, ez] = place(2, 2.07, end);
        kit.add(
          new CylinderGeometry(0.225, 0.225, 0.02, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2),
          pale,
          ex,
          0.02,
          ez,
          turn,
        );
      }
    }
    // The campus has a dome and wings around a yard.
    {
      const [x, z, turn] = place(3, 2.07);
      kit.add(new CylinderGeometry(0.15, 0.15, 0.16, 28), pale, x, 0.08, z);
      kit.add(new SphereGeometry(0.15, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), glass, x, 0.16, z);
      for (const side of [-0.29, 0.29]) {
        const [wx, wz] = place(3, 2.07, side);
        kit.add(new BoxGeometry(0.1, 0.13, 0.5), built, wx, 0.065, wz, turn);
      }
    }
    // Stalls on the market, each with a roof of another colour.
    const cloths = [0xd9583a, 0xe0a83e, 0x3f8f7b, 0xd8d2c4].map((color) =>
      skin(new MeshStandardMaterial({ color, roughness: 0.8, emissive: color, emissiveIntensity: 0.16 }), shared),
    );
    for (let i = 0; i < 16; i++) {
      const [x, z, turn] = place(4, 1.87 + Math.floor(i / 4) * 0.135, ((i % 4) - 1.5) * 0.15);
      const cloth = cloths[(i * 7 + Math.floor(i / 4)) % 4];
      if (cloth) kit.add(new ConeGeometry(0.075, 0.06, 4).rotateY(Math.PI / 4), cloth, x, 0.1, z, turn);
      kit.add(new BoxGeometry(0.07, 0.07, 0.07), pale, x, 0.035, z, turn);
    }
    // A pond in the gardens, and a wheel.
    {
      const [x, z] = place(GARDENS, 2.07);
      const pond = new Mesh(new CircleGeometry(0.2, 32).rotateX(-Math.PI / 2), glass);
      pond.position.set(x, 0.006, z);
      group.add(pond);
    }
    // What is highest gets a light, so that nobody flies into it.
    const [x, z] = [0, 0];
    kit.add(new CylinderGeometry(0.07, 0.17, 1.5, 6), built, x, 0.75, z);
    kit.add(new CylinderGeometry(0.008, 0.016, 0.42, 5), pale, x, 1.7, z);
    const top = new Mesh(new SphereGeometry(0.028, 10, 8), createGlow(shared, 0xff4030, 1.5));
    top.position.set(x, 1.93, z);
    group.add(top);
    kit.build(group);
  }

  update(delta: number) {
    this.time += delta;
    const [all, turn, size, at, up] = [
      new Matrix4(),
      new Quaternion(),
      new Vector3(1, 1, 1),
      new Vector3(),
      new Vector3(0, 1, 0),
    ];
    this.cars.forEach((car, index) => {
      const { road, speed } = car;
      const lane = Math.sign(speed) * 0.03;
      const ring = ROADS[road];
      if (ring !== undefined) {
        car.at += (speed * delta) / ring;
        const out = ring + lane;
        at.set(Math.sin(car.at) * out, 0.02, Math.cos(car.at) * out);
        turn.setFromAxisAngle(up, car.at + Math.PI / 2);
      } else {
        car.at = (car.at + Math.abs(speed) * delta) % 3.2;
        const angle = (road - ROADS.length) * SLICE;
        const out = 0.45 + (speed > 0 ? car.at : 3.2 - car.at);
        at.set(Math.sin(angle) * out + Math.cos(angle) * lane, 0.02, Math.cos(angle) * out - Math.sin(angle) * lane);
        turn.setFromAxisAngle(up, angle);
      }
      this.lights.setMatrixAt(index, all.compose(at, turn, size));
    });
    this.lights.instanceMatrix.needsUpdate = true;

    const { turn: way } = middleOf(2, 1);
    const [s, c] = [Math.sin(way), Math.cos(way)];
    // It slows down in the hall, and then it leaves again.
    const beat = (this.time * 0.11) % 1;
    const head = (beat < 0.5 ? -1 + (1 - (1 - beat * 2) ** 3) : (beat * 2 - 1) ** 3) * 1.15 + 0.5;
    this.train.forEach((coach, index) => {
      const side = head - index * 0.215;
      const out = 2.07;
      coach.position.set(s * out + c * side, 0.055, c * out - s * side);
      coach.rotation.y = way + Math.PI / 2;
      coach.visible = Math.abs(side) < 1.05;
    });
    this.boats.forEach((boat, index) => {
      const share = boat.userData.share + Math.sin(this.time * 0.07 + index * 2) * 0.12;
      const angle = share * SLICE;
      const out = 3.42 + index * 0.16;
      boat.position.set(
        Math.sin(angle) * out,
        0.025 + Math.sin(this.time * 1.3 + index) * 0.004,
        Math.cos(angle) * out,
      );
      boat.rotation.y = angle + Math.PI / 2;
    });
    this.veil.visible = this.uniforms.grown.value > 0.01;
  }
}
