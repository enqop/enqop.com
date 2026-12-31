import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  type Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type Air, skin } from "./air";
import { createLuck } from "./luck";
import { Outfits } from "./outfits";

/** Lengths of the body, in meters. It is a small person with a large head. */
export const BODY = { hip: 0.47, thigh: 0.2, shin: 0.2, arm: 0.145, neck: 0.345, skull: 0.2 };

/** Cloth, skin and hair that never get lost in the dark: the sky draws a thin line around them. */
function lit<M extends MeshStandardMaterial>(material: M, shared: Air, rim = 1) {
  skin(material, shared);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_fragment_end>",
      `#include <lights_fragment_end>
      float edge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * mix(0.10, 0.05, dawn)
        + edge * ${rim.toFixed(2)} * (0.25 + diffuseColor.rgb) * mix(vec3(0.16, 0.24, 0.36), vec3(0.55, 0.32, 0.16), dawn);`,
    );
  };
  material.customProgramCacheKey = () => `lit-${rim}`;
  return material;
}

/** The skull, as a push on a ball: round cheeks, a small chin, and a face that is a little flat. */
function skull(way: Vector3) {
  const { x, y, z } = way;
  const cheek = Math.exp(-(((y + 0.34) / 0.3) ** 2)) * 0.075;
  const chin = Math.max(0, -y - 0.45) * 0.42;
  const wide = 1 + cheek - chin;
  const front = Math.max(0, -z);
  return new Vector3(x * wide * 0.985, y * (y < 0 ? 0.98 : 1.03), z * (1 - 0.1 * front + cheek * 0.5 - chin * 0.4));
}

const around = (turn: number, up: number) =>
  new Vector3(Math.sin(turn) * Math.cos(up), Math.sin(up), -Math.cos(turn) * Math.cos(up));

/** A point on the face, seen from the front. */
function onFace(x: number, y: number, out = 0) {
  const way = new Vector3(x, y, -Math.sqrt(Math.max(0, 1 - x * x - y * y)));
  return skull(way).multiplyScalar(BODY.skull * (1 + out));
}

function createSkull() {
  const geometry = new SphereGeometry(1, 48, 36);
  const places = geometry.getAttribute("position");
  const way = new Vector3();
  for (let i = 0; i < places.count; i++) {
    const at = skull(way.fromBufferAttribute(places, i)).multiplyScalar(BODY.skull);
    places.setXYZ(i, at.x, at.y, at.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Straight black hair, cut around a bowl, with a parting where it starts to turn. */
function createHair() {
  const [turns, rows] = [168, 22];
  const luck = createLuck(27);
  const strands = Array.from({ length: 42 }, () => [luck(), luck(), luck()] as const);
  const places: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= turns; i++) {
      const turn = ((i % turns) / turns) * Math.PI * 2 - Math.PI;
      const share = Math.min(1, j / (rows - 2));
      const lane = ((i % turns) / turns) * strands.length;
      const [long = 0, thick = 0, bend = 0] = strands[Math.floor(lane)] ?? [];
      const inLane = lane - Math.floor(lane);
      const tip = 1 - Math.abs(inLane * 2 - 1);
      const front = Math.max(0, Math.cos(turn)) ** 0.7;
      const side = Math.max(0, 1 - Math.abs(Math.abs(turn) - 1.45) / 0.42);
      const back = Math.max(0, -Math.cos(turn));
      // How low it hangs: over the forehead, in front of the ears, and down to the neck.
      const edge = 0.3 * front - 0.12 * (1 - front) - 0.06 * side - 0.36 * back ** 1.4;
      const low = edge - (0.05 + 0.11 * long) * tip * (0.35 + 0.65 * front) + 0.05 * front;
      const up = Math.PI / 2 - share * (Math.PI / 2 - Math.asin(Math.max(-0.9, Math.min(0.9, low))));
      const swirl = (1 - share) ** 2 * 1.3 + (bend - 0.5) * 0.05 * share;
      const way = around(turn + swirl, up);
      const ridge = tip ** 0.6 * (0.02 + 0.022 * thick) * Math.min(1, share * 2.2);
      const full = 1.075 + 0.035 * Math.sin(share * Math.PI) + ridge + 0.02 * front * share;
      // The last rows turn in, so that it has an end and not an edge.
      const inside = j > rows - 2 ? (j - rows + 2) * 0.055 : 0;
      const at = skull(way).multiplyScalar(BODY.skull * (full - inside));
      places.push(at.x, at.y, at.z);
      if (j < rows && i < turns) {
        const a = j * (turns + 1) + i;
        index.push(a, a + 1, a + turns + 1, a + 1, a + turns + 2, a + turns + 1);
      }
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(places, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const lathe = (points: readonly (readonly [number, number])[], turns = 40, from = 0, long = Math.PI * 2) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    turns,
    from,
    long,
  );

export interface Limb {
  upper: Object3D;
  lower: Object3D;
  end: Object3D;
}

/** Everything that somebody is made of, with the joints that move it. */
export function createPerson(shared: Air, coat: Color, lining: Color) {
  const make = (color: number, roughness: number, rim = 1) =>
    lit(new MeshStandardMaterial({ color, roughness }), shared, rim);
  const cloth = make(0xffffff, 0.86, 1.1);
  cloth.color = coat;
  const inner = make(0xffffff, 0.8);
  inner.color = lining;
  inner.emissive = lining;
  inner.emissiveIntensity = 0.22;
  const skinned = make(0xe0a583, 0.62, 0.7);
  const hair = make(0x17130f, 0.42, 0.9);
  const dark = make(0x22252c, 0.75);
  const leather = make(0x2c2521, 0.5);
  const glossy = lit(new MeshStandardMaterial({ color: 0x0c0908, roughness: 0.12 }), shared, 0.2);
  const shine = skin(new MeshBasicMaterial({ color: 0xffffff }), shared);
  const blush = make(0xdf9478, 0.7, 0.5);
  const lips = make(0xa85f4e, 0.6, 0.3);

  const body = new Object3D();
  const chest = new Object3D();
  const head = new Object3D();

  // A coat for somebody who is going to grow.
  const torso = new Mesh(
    lathe([
      [0.001, -0.03],
      [0.17, -0.03],
      [0.174, 0.03],
      [0.172, 0.12],
      [0.164, 0.2],
      [0.144, 0.265],
      [0.108, 0.315],
      [0.07, 0.335],
      [0.001, 0.335],
    ]),
    cloth,
  );
  torso.scale.z = 0.84;
  const collar = new Group();
  for (const [out, material] of [
    [0, cloth],
    [-0.007, inner],
  ] as const) {
    const part = new Mesh(
      lathe(
        [
          [0.098 + out, 0.295],
          [0.116 + out, 0.335],
          [0.145 + out, 0.385],
          [0.152 + out, 0.398],
        ],
        36,
        Math.PI + 0.42,
        Math.PI * 2 - 0.84,
      ),
      material,
    );
    part.scale.z = 0.94;
    collar.add(part);
  }
  for (const side of [cloth, inner]) side.side = DoubleSide;
  // The edge where it closes, two pockets, and buttons.
  const seam = new Mesh(new RoundedBoxGeometry(0.03, 0.27, 0.012, 2, 0.005), cloth);
  seam.position.set(0.018, 0.115, -0.146);
  chest.add(torso, collar, seam);
  for (const y of [0.03, 0.11, 0.19]) {
    const button = new Mesh(new CylinderGeometry(0.011, 0.011, 0.008, 14).rotateX(Math.PI / 2), leather);
    button.position.set(0.018, y, -0.155);
    chest.add(button);
  }
  for (const side of [-1, 1]) {
    const pocket = new Mesh(new RoundedBoxGeometry(0.085, 0.03, 0.014, 2, 0.006), cloth);
    pocket.position.set(side * 0.1, 0.045, -0.122);
    pocket.rotation.y = side * -0.62;
    chest.add(pocket);
    const strap = new CatmullRomCurve3(
      [
        [0.088, 0.03, -0.128],
        [0.088, 0.16, -0.136],
        [0.086, 0.27, -0.092],
        [0.086, 0.318, 0],
        [0.088, 0.28, 0.1],
        [0.09, 0.2, 0.16],
      ].map(([x = 0, y = 0, z = 0]) => new Vector3(side * x, y, z)),
    );
    const band = new Mesh(new TubeGeometry(strap, 28, 0.013, 6), leather);
    chest.add(band);
  }

  // The head.
  const face = new Mesh(createSkull(), skinned);
  const mop = new Mesh(createHair(), hair);
  const features = new Group();
  const eyes: Object3D[] = [];
  const brows: Object3D[] = [];
  for (const side of [-1, 1]) {
    const eye = new Object3D();
    const at = onFace(side * 0.36, -0.13);
    eye.position.copy(at);
    eye.rotation.set(-0.06, side * -0.34, 0);
    const ball = new Mesh(new SphereGeometry(1, 24, 18).scale(0.0235, 0.0305, 0.0095), glossy);
    const light = new Mesh(new SphereGeometry(0.0068, 10, 8), shine);
    light.position.set(-0.0085, 0.0115, -0.0085);
    const small = new Mesh(new SphereGeometry(0.0034, 8, 6), shine);
    small.position.set(0.0075, -0.0105, -0.0092);
    eye.add(ball, light, small);
    eyes.push(eye);
    const brow = new Mesh(new CapsuleGeometry(0.0062, 0.036, 4, 8).rotateZ(Math.PI / 2), hair);
    brow.position.copy(onFace(side * 0.37, 0.1, 0.012));
    brow.rotation.set(0, side * -0.36, side * 0.1);
    brows.push(brow);
    const cheek = new Mesh(new SphereGeometry(1, 18, 12).scale(0.03, 0.02, 0.004), blush);
    cheek.position.copy(onFace(side * 0.52, -0.38, -0.014));
    cheek.rotation.y = side * -0.6;
    const ear = new Group();
    const shell = new Mesh(new SphereGeometry(1, 20, 16).scale(0.017, 0.043, 0.03), skinned);
    const rim = new Mesh(new TorusGeometry(0.024, 0.0068, 8, 22).scale(0.86, 1.3, 1), skinned);
    rim.rotation.y = Math.PI / 2;
    rim.position.x = side * 0.012;
    ear.add(shell, rim);
    ear.position.set(side * 0.201, -0.03, 0.012);
    ear.rotation.set(-0.12, side * 0.5, side * -0.12);
    features.add(eye, brow, cheek, ear);
  }
  const nose = new Mesh(new SphereGeometry(1, 18, 14).scale(0.019, 0.0145, 0.014), skinned);
  nose.position.copy(onFace(0, -0.31, 0.012));
  const mouth = new Mesh(new CapsuleGeometry(0.0052, 0.024, 4, 10).rotateZ(Math.PI / 2), lips);
  mouth.position.copy(onFace(0, -0.53, -0.004));
  features.add(nose, mouth);
  // Three hairs that never lie down.
  const tuft = new Object3D();
  for (const [lean, long] of [
    [-0.4, 0.075],
    [0.05, 0.1],
    [0.5, 0.07],
  ] as const) {
    const lock = new Mesh(new CylinderGeometry(0.001, 0.0085, long, 7).translate(0, long / 2, 0), hair);
    lock.rotation.set(0.5, 0, lean);
    tuft.add(lock);
  }
  tuft.position.set(0.045, 0.212, 0.055);
  const skullAt = new Object3D();
  skullAt.position.y = 0.215;
  skullAt.add(face, mop, features, tuft);
  const neck = new Mesh(new CylinderGeometry(0.052, 0.06, 0.1, 16), skinned);
  neck.position.y = 0.01;
  head.add(neck, skullAt);
  head.position.y = BODY.neck;

  const capsule = (length: number, from: number, to: number, material: Material) => {
    const joint = new Object3D();
    const mesh = new Mesh(
      lathe(
        [
          [0.001, from * 0.8],
          [from * 0.75, from * 0.55],
          [from, 0],
          [(from + to) / 2, -length / 2],
          [to, -length],
          [to * 0.7, -length - to * 0.5],
          [0.001, -length - to * 0.6],
        ],
        18,
      ),
      material,
    );
    joint.add(mesh);
    return joint;
  };
  const arm = (side: number): Limb => {
    const upper = capsule(BODY.arm, 0.066, 0.062, cloth);
    const lower = capsule(BODY.arm * 0.72, 0.062, 0.062, cloth);
    const end = new Object3D();
    // The sleeves are too long, so they are rolled up. The lining shows.
    const cuff = new Mesh(new TorusGeometry(0.056, 0.0185, 10, 26).rotateX(Math.PI / 2).scale(1, 1.5, 1), inner);
    cuff.position.y = 0.006;
    const palm = new Mesh(new SphereGeometry(1, 16, 12).scale(0.029, 0.037, 0.034), skinned);
    palm.position.y = -0.038;
    const thumb = new Mesh(new CapsuleGeometry(0.0105, 0.018, 4, 8), skinned);
    thumb.position.set(side * -0.014, -0.038, -0.034);
    thumb.rotation.x = 0.5;
    end.add(cuff, palm, thumb);
    end.position.y = -BODY.arm * 0.78;
    lower.position.y = -BODY.arm;
    upper.position.set(side * 0.145, 0.245, 0);
    lower.add(end);
    upper.add(lower);
    return { upper, lower, end };
  };
  const leg = (side: number): Limb => {
    const upper = capsule(BODY.thigh, 0.064, 0.056, dark);
    const lower = capsule(BODY.shin - 0.05, 0.054, 0.052, dark);
    const end = new Object3D();
    const shaft = new Mesh(new CylinderGeometry(0.064, 0.058, 0.1, 18), leather);
    shaft.position.y = 0.03;
    const boot = new Mesh(new RoundedBoxGeometry(0.108, 0.088, 0.19, 4, 0.042), leather);
    boot.position.set(0, -0.016, -0.036);
    const sole = new Mesh(new RoundedBoxGeometry(0.114, 0.026, 0.198, 3, 0.012), inner);
    sole.position.set(0, -0.056, -0.036);
    end.add(shaft, boot, sole);
    end.position.y = -BODY.shin;
    lower.position.y = -BODY.thigh;
    upper.position.set(side * 0.076, 0, 0);
    lower.add(end);
    upper.add(lower);
    return { upper, lower, end };
  };
  const limbs = { armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1) };
  chest.add(head, limbs.armL.upper, limbs.armR.upper);
  body.add(chest, limbs.legL.upper, limbs.legR.upper);
  const outfits = new Outfits(head, chest, make, inner);
  return { body, chest, head, limbs, eyes, brows, mouth, tuft, cloth, inner, dark, outfits };
}
