import {
  type BufferGeometry,
  CanvasTexture,
  type Group,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Air, noise, skin, snow, snowColor } from "./air";
import type { Solid } from "./walker";

const grain = (dark: number) => ({
  before: `${noise}\n${snow}`,
  color: /* glsl */ `
    float worn = clouds(inWorld.xz * 1.3 + inWorld.y * 1.7) * 0.7 + noise(inWorld.xz * 9.0 + inWorld.y * 7.0) * 0.3;
    // What is built stays dark at noon, so that the writing on it can be read.
    diffuseColor.rgb *= (0.62 + 0.76 * worn) * mix(1.0, dark_, day);
    diffuseColor.rgb = mix(diffuseColor.rgb, ${snowColor}, snowOn(inWorld) * 0.85 * smoothstep(0.12, 0.42, worn));
  `.replace("dark_", dark.toFixed(2)),
});

/** The materials that everything built in the valley is made of. */
export const createMaterials = (shared: Air) => ({
  stone: skin(new MeshStandardMaterial({ color: 0x4d5058, roughness: 0.86 }), shared, grain(0.42)),
  dark: skin(new MeshStandardMaterial({ color: 0x202329, roughness: 0.7 }), shared, grain(0.6)),
  wood: skin(new MeshStandardMaterial({ color: 0x5a3f2c, roughness: 0.8 }), shared, grain(1.05)),
  pale: skin(new MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.7 }), shared, grain(0.95)),
  iron: skin(new MeshStandardMaterial({ color: 0x24262b, roughness: 0.5, metalness: 0.6 }), shared),
  brass: skin(new MeshStandardMaterial({ color: 0xa07a42, roughness: 0.38, metalness: 0.75 }), shared),
});
export type Materials = ReturnType<typeof createMaterials>;

/** Without an index, so that shapes of every kind fit together. */
export const loose = (geometry: BufferGeometry) => (geometry.index ? geometry.toNonIndexed() : geometry.clone());

/** Collects parts, and makes one mesh for each material of them. */
export class Kit {
  readonly solids: Solid[] = [];
  private readonly parts = new Map<Material, BufferGeometry[]>();
  private readonly pose = new Object3D();

  add(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0) {
    this.pose.position.set(x, y, z);
    this.pose.rotation.set(pitch, yaw, roll, "YXZ");
    this.pose.updateMatrix();
    const list = this.parts.get(material) ?? [];
    list.push(loose(geometry).applyMatrix4(this.pose.matrix));
    this.parts.set(material, list);
    return this;
  }

  /** A box that stands on `y`. */
  box(
    size: readonly [number, number, number],
    material: Material,
    x: number,
    y: number,
    z: number,
    yaw = 0,
    round = 0.03,
  ) {
    const [w, h, d] = size;
    const corner = Math.min(round, w / 2.1, h / 2.1, d / 2.1);
    return this.add(new RoundedBoxGeometry(w, h, d, 2, corner), material, x, y + h / 2, z, yaw);
  }

  /** The same, and nobody walks through it. */
  block(
    size: readonly [number, number, number],
    material: Material,
    x: number,
    y: number,
    z: number,
    yaw = 0,
    round = 0.03,
  ) {
    const [w, h, d] = size;
    this.solids.push({ x, z, wide: w / 2, deep: d / 2, yaw, bottom: y, top: y + h });
    return this.box(size, material, x, y, z, yaw, round);
  }

  build(group: Group) {
    for (const [material, parts] of this.parts) {
      for (const part of parts)
        for (const name of Object.keys(part.attributes))
          if (name !== "position" && name !== "normal") part.deleteAttribute(name);
      const mesh = new Mesh(mergeGeometries(parts), material);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.parts.clear();
  }
}

export interface Pen {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Writes a line, and returns where the next one begins. Sizes are in meters. */
  write(
    text: string,
    x: number,
    y: number,
    size: number,
    look?: { color?: string; mono?: boolean; bold?: boolean; wide?: number; family?: string },
  ): number;
}

const DENSITY = 200;
const inked = /* glsl */ `
  float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
  float least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  diffuseColor.rgb *= mix(1.0, 0.045, day * smoothstep(0.55, 0.2, (most - least) / max(most, 0.001)));
`;

/** A flat thing with writing on it. It shines a little, so it can be read at night. */
export class Sign {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: CanvasTexture;
  private readonly draw: (pen: Pen) => void;
  private readonly density: number;

  constructor(
    shared: Air,
    width: number,
    height: number,
    draw: (pen: Pen) => void,
    { clear = true, density = DENSITY, sky = false } = {},
  ) {
    this.density = Math.min(density, 2048 / Math.max(width, height));
    this.canvas.width = Math.round(width * this.density);
    this.canvas.height = Math.round(height * this.density);
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.draw = draw;
    // White would shine like a lamp.
    const material = skin(
      new MeshBasicMaterial({ map: this.texture, color: 0xc4c4c4, transparent: clear, depthWrite: !clear }),
      shared,
      // White letters in front of a bright sky become ink. What has a colour keeps it.
      sky ? { color: inked } : {},
    );
    this.mesh = new Mesh(new PlaneGeometry(width, height), material);
    this.write();
    // The letters of the page may arrive later than the world.
    void document.fonts?.ready.then(() => this.write());
  }

  at(x: number, y: number, z: number, yaw = 0, pitch = 0) {
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.set(pitch, yaw, 0, "YXZ");
    return this;
  }

  write() {
    const context = this.canvas.getContext("2d");
    if (!context) return;
    const { density } = this;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.scale(density, density);
    const [width, height] = [this.canvas.width / density, this.canvas.height / density];
    this.draw({
      context,
      width,
      height,
      write: (
        text,
        x,
        y,
        size,
        {
          color = "#e9ecf2",
          mono = false,
          bold = false,
          wide = context.textAlign === "center" ? width : context.textAlign === "right" ? x : width - x,
          family: own,
        } = {},
      ) => {
        context.fillStyle = color;
        context.textBaseline = "alphabetic";
        // Letters smaller than a pixel confuse some browsers, so they are drawn large and made small.
        context.save();
        context.scale(0.01, 0.01);
        const family =
          own ?? (mono ? '"Commit Mono Variable", monospace' : '"Mona Sans Variable", system-ui, sans-serif');
        context.font = `${bold ? 600 : 450} ${size * 100}px ${family}`;
        let [line, down] = ["", y + size];
        for (const word of text.split(" ")) {
          const longer = line ? `${line} ${word}` : word;
          if (line && context.measureText(longer).width > wide * 100) {
            context.fillText(line, x * 100, down * 100);
            down += size * 1.28;
            line = word;
          } else line = longer;
        }
        context.fillText(line, x * 100, down * 100);
        context.restore();
        return down + size * 0.42;
      },
    });
    this.texture.needsUpdate = true;
  }
}

/** A light with a colour of its own. Brighter than white, so it bleeds. */
export const createGlow = (shared: Air, color: number, strength = 1) => {
  const material = skin(new MeshBasicMaterial({ color }), shared);
  material.color.multiplyScalar(strength);
  return material;
};

export const translate = (x: number, y: number, z: number) => new Matrix4().makeTranslation(x, y, z);
