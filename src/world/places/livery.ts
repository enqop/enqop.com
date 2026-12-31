import {
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  Shape,
  SRGBColorSpace,
  Vector3,
} from "three";
import { livery as lines } from "@/content/lines";
import { type Air, skin } from "../air";
import { createGlow, Kit, type Materials, Sign } from "../kit";
import type { Glow } from "../lamps";
import { spots } from "../land";
import { type Look, readLook } from "../look";
import type { Host, Place, Thing } from "../thing";
import type { Solid } from "../walker";

const THEMES = ["onyx", "dusk", "folio", "enamel"] as const;
/** How far a button goes down before it throws somebody up, in seconds. */
const PRESS = 0.13;
const THROW = 18.4;

const name = (theme: string) => `${theme[0]?.toUpperCase()}${theme.slice(1)}`;

/** A block with the corners of a control. */
function rounded(wide: number, deep: number, tall: number, corner: number) {
  const [w, d] = [wide / 2, deep / 2];
  const r = Math.max(0.02, Math.min(corner, w, d));
  const shape = new Shape();
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d).absarc(w - r, -d + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(w, d - r).absarc(w - r, d - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-w + r, d).absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-w, -d + r).absarc(-w + r, -d + r, r, Math.PI, Math.PI * 1.5, false);
  const bevel = 0.05;
  return new ExtrudeGeometry(shape, {
    depth: tall - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 14,
  })
    .rotateX(-Math.PI / 2)
    .translate(0, bevel, 0);
}

/** Words on the top of a control, in the letters of its theme. */
class Words {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly canvas = document.createElement("canvas");

  constructor(shared: Air, wide: number, deep: number) {
    [this.canvas.width, this.canvas.height] = [512, Math.round((512 * deep) / wide)];
    const map = new CanvasTexture(this.canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    this.mesh = new Mesh(
      new PlaneGeometry(wide, deep).rotateX(-Math.PI / 2),
      skin(new MeshBasicMaterial({ map, color: 0xb4b4b4, transparent: true, depthWrite: false }), shared),
    );
  }

  write(text: string, color: string, family: string) {
    const { canvas, mesh } = this;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = color;
    context.font = `560 ${canvas.height * 0.44}px ${family}`;
    context.fillText(text, canvas.width / 2, canvas.height * 0.54, canvas.width * 0.94);
    if (mesh.material.map) mesh.material.map.needsUpdate = true;
  }
}

interface Block {
  group: Group;
  mesh: Mesh<ExtrudeGeometry, MeshStandardMaterial>;
  words: Words;
  solid: Solid;
  size: readonly [wide: number, deep: number, tall: number];
  at: Vector3;
}

const buttons = [
  { text: "Default", fill: "primary", ink: "onPrimary" },
  { text: "Secondary", fill: "secondary", ink: "foreground" },
  { text: "Outline", fill: "card", ink: "foreground" },
  { text: "Signal", fill: "signal", ink: "onSignal" },
] as const;

/** The design system as a place. Its buttons are so large that one can jump on them, and they give way like the small ones. */
export class Livery implements Place {
  readonly group = new Group();
  readonly solids: Solid[];
  readonly things: Thing[] = [];
  readonly glows: Glow[] = [];
  private readonly host: Host;
  private readonly page: Sign;
  private readonly label: Sign;
  private readonly pads: { theme: string; block: Block; look: Look }[];
  private readonly keys: (Block & { pressed: number })[];
  private readonly track: Block;
  private readonly knob: Block;
  private readonly ring: Mesh;
  private look: Look;
  /** The half of the day that everything here was painted for. */
  private light: boolean;
  private on: Solid | undefined;
  private slid = 0;
  private told = { theme: false, light: false, top: false };
  private readonly roof: Solid;

  constructor(host: Host, { iron, dark }: Materials) {
    this.host = host;
    const { shared } = host;
    const { x, y, z } = spots.livery;
    this.light = host.light;
    this.look = readLook("onyx", this.light);
    const kit = new Kit();

    // The page stands behind everything, and looks towards the road.
    const yaw = Math.atan2(-x, -z);
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    /** `u` to the right for whoever comes from the road, and `v` towards them. */
    const local = (u: number, up: number, v: number) => new Vector3(x + u * c + v * s, y + up, z - u * s + v * c);
    const back = local(0, 0, -11.5);
    this.page = new Sign(shared, 16, 8.6, (pen) => this.draw(pen), { clear: false, density: 122 });
    this.page.at(back.x, y + 5.1, back.z, yaw);
    const floor = local(0, 0, -2);
    kit.box([20.5, 0.16, 19.5], dark, floor.x, y - 0.12, floor.z, yaw, 0.05);
    kit.block([16.6, 9.2, 0.4], dark, back.x - s * 0.24, y + 0.5, back.z - c * 0.24, yaw, 0.1);
    for (const side of [-1, 1]) {
      const foot = local(side * 6.4, 0, -11.9);
      kit.block([0.5, 1.2, 1.6], iron, foot.x, y - 0.4, foot.z, yaw);
    }

    const block = (size: Block["size"], at: Vector3): Block => {
      const [wide, deep, tall] = size;
      const mesh = new Mesh(
        rounded(wide, deep, tall, 0.3),
        skin(new MeshStandardMaterial({ roughness: 0.55, emissive: 0xffffff }), shared),
      );
      mesh.castShadow = mesh.receiveShadow = true;
      const words = new Words(shared, Math.min(wide, deep * 3.6), deep * 0.8);
      words.mesh.position.y = tall + 0.012;
      const group = new Group();
      group.position.copy(at);
      group.rotation.y = yaw;
      group.add(mesh, words.mesh);
      this.group.add(group);
      const solid = { x: at.x, z: at.z, wide: wide / 2, deep: deep / 2, yaw, bottom: at.y - 0.1, top: at.y + tall };
      return { group, mesh, words, solid, size, at };
    };

    // One plate for each theme, in the clothes of that theme.
    this.pads = THEMES.map((theme, index) => ({
      theme,
      look: readLook(theme, this.light),
      block: block([3.5, 2.5, 0.34], local(-6.3 + index * 4.2, 0.02, 5.4)),
    }));
    this.ring = new Mesh(new RingGeometry(0.3, 0.42, 32).rotateX(-Math.PI / 2), createGlow(shared, 0xffffff, 1.6));
    this.group.add(this.ring);

    // The buttons go up like stairs, and the last one throws somebody onto the page.
    const stairs = [
      [10.9, 0.7, 1.6],
      [14, 3.3, -1.6],
      [11, 5.9, -5],
      [10.4, 8.5, -9.2],
    ] as const;
    this.keys = stairs.map(([u, up, v]) => {
      const at = local(u, up, v);
      const post = new Kit();
      kit.add(new CylinderGeometry(0.1, 0.14, up + 0.4, 12), iron, at.x, y + up / 2 - 0.2, at.z);
      post.build(this.group);
      return { ...block([4.4, 1.8, 0.5], at), pressed: 0 };
    });
    const top = local(0, 9.68, -11.7);
    this.roof = { x: top.x, z: top.z, wide: 8.3, deep: 0.8, yaw, bottom: y + 9.2, top: y + 9.72 };
    kit.box([16.6, 0.16, 1.6], iron, top.x, y + 9.56, top.z, yaw, 0.04);

    // A switch that somebody can stand on.
    const at = local(-8.4, 0.02, -2.6);
    this.track = block([4.6, 2.5, 0.3], at);
    this.knob = block([1.96, 1.96, 0.34], at.clone().setY(at.y + 0.22));
    this.label = new Sign(
      shared,
      4.4,
      0.9,
      ({ context, width, write }) => {
        context.textAlign = "center";
        write(this.light ? "Light mode" : "Dark mode", width / 2, 0.02, 0.36, { bold: true, wide: 5 });
        write("Step on it to switch", width / 2, 0.5, 0.22, { wide: 5, color: "#aab2c0" });
      },
      { sky: true },
    );
    const over = local(-8.4, 1.7, -4.4);
    this.label.at(over.x, over.y, over.z, yaw);
    const guide = new Sign(
      shared,
      13,
      0.9,
      ({ context, width, write }) => {
        context.textAlign = "center";
        write("Step on a theme. The whole valley wears it.", width / 2, 0.12, 0.44, { bold: true, wide: 13 });
      },
      { sky: true },
    );
    const front = local(0, 0.03, 7.6);
    guide.at(front.x, front.y, front.z, yaw, -Math.PI / 2);
    // What a developer writes for each of the large buttons.
    const codes = stairs.map(([u, up, v], index) => {
      const code = new Sign(
        shared,
        4.4,
        0.4,
        ({ context, width, write }) => {
          const variant = buttons[index]?.text.toLowerCase();
          context.textAlign = "center";
          write(`<Button variant="${variant}">`, width / 2, 0.04, 0.24, { mono: true, wide: 5 });
        },
        { sky: true },
      );
      const at = local(u, up - 0.42, v + 0.98);
      return code.at(at.x, at.y, at.z, yaw).mesh;
    });

    kit.build(this.group);
    this.group.add(this.page.mesh, this.label.mesh, guide.mesh, ...codes);
    this.solids = [
      ...kit.solids,
      this.roof,
      this.track.solid,
      ...this.pads.map(({ block: { solid } }) => solid),
      ...this.keys.map(({ solid }) => solid),
    ];
    for (const [u, up, v, strength] of [
      [-5, 4.2, -5, 0.8],
      [5, 4.4, -1, 0.8],
      [0, 3.4, 9, 0.7],
    ] as const)
      this.glows.push({ at: local(u, up, v), strength, bare: true });
    this.dress();
    // The letters of a theme are only loaded when somebody needs them.
    void document.fonts?.ready.then(() => this.dress());
  }

  /** Puts everything into the theme that the page wears now. */
  repaint(theme: string) {
    if (theme === this.look.theme) return;
    this.look = readLook(theme, this.light);
    this.dress();
    for (const family of [this.look.display, this.look.body])
      void document.fonts
        ?.load(`500 20px ${family.split(",")[0]}`)
        .then(() => this.dress())
        .catch(() => undefined);
  }

  private paint({ mesh, words, size }: Block, look: Look, fill: keyof Look["color"], ink?: string, text = "") {
    const [wide, deep, tall] = size;
    mesh.geometry.dispose();
    mesh.geometry = rounded(wide, deep, tall, look.round * deep);
    // A white this large would drown everything around it.
    mesh.material.color.copy(look.color[fill]).multiplyScalar(0.62);
    mesh.material.emissive.copy(look.color[fill]).multiplyScalar(0.13);
    words.mesh.visible = text !== "";
    if (ink) words.write(text, ink, look.body);
  }

  private dress() {
    const { look } = this;
    this.page.write();
    buttons.forEach(({ text, fill, ink }, index) => {
      const key = this.keys[index];
      if (key) this.paint(key, look, fill, look.css[ink], text);
    });
    for (const { theme, look: own, block } of this.pads) {
      this.paint(block, own, "card", own.css.foreground, name(theme));
      if (theme !== look.theme) continue;
      this.ring.position.set(block.at.x, block.at.y + 0.9, block.at.z);
    }
    (this.ring.material as MeshBasicMaterial).color.copy(look.color.signal).multiplyScalar(1.6);
    this.paint(this.track, look, this.light ? "signal" : "input");
    this.paint(this.knob, look, this.light ? "card" : "foreground");
  }

  /** The system on one page: what it is made of on the left, and what comes out of it on the right. */
  private draw({ context, width, height, write }: Parameters<ConstructorParameters<typeof Sign>[3]>[0]) {
    const { css, round, corner, display, body, theme } = this.look;
    const line = theme === "enamel" ? 0.045 : 0.025;
    const box = (x: number, y: number, w: number, h: number, r: number, fill: string, edge?: string) => {
      context.beginPath();
      context.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
      context.fillStyle = fill;
      context.fill();
      if (!edge) return;
      context.strokeStyle = edge;
      context.lineWidth = line;
      context.stroke();
    };
    const quiet = (text: string, x: number, y: number, size = 0.24) =>
      write(text, x, y, size, { family: body, color: css.quiet, wide: 9 });
    context.fillStyle = css.background;
    context.fillRect(0, 0, width, height);
    write("Livery", 0.8, 0.32, 1.35, { bold: true, family: display, color: css.foreground });
    write("Design system for React", 0.85, 2.02, 0.46, { bold: true, family: body, color: css.foreground });
    write("One set of components, in any look.", 0.85, 2.68, 0.3, {
      family: body,
      color: css.quiet,
      wide: 7,
    });

    // Tokens, by the names that they have in the stylesheet.
    const chips = [
      ["background", css.background],
      ["card", css.card],
      ["foreground", css.foreground],
      ["primary", css.primary],
      ["secondary", css.secondary],
      ["signal", css.signal],
    ] as const;
    quiet("Color tokens", 0.85, 3.42);
    for (const [index, [label, fill]] of chips.entries()) {
      const x = 0.85 + index * 1.05;
      box(x, 3.85, 0.9, 0.62, corner * 0.4, fill, css.edge);
      quiet(label, x, 4.5, 0.155);
    }
    quiet("Type", 0.85, 5);
    write("Aa", 0.85, 5.2, 0.86, { bold: true, family: display, color: css.foreground });
    write("Aa", 2.2, 5.2, 0.86, { family: body, color: css.foreground });
    quiet("Controls", 3.75, 5);
    const control = 0.62;
    const button = (text: string, x: number, y: number, w: number, fill: string, ink: string, edge?: string) => {
      box(x, y, w, control, round * control, fill, edge);
      context.textAlign = "center";
      write(text, x + w / 2, y + 0.155, 0.25, { bold: true, family: body, color: ink, wide: 9 });
      context.textAlign = "left";
    };
    button("Save", 3.75, 5.42, 1.35, css.primary, css.onPrimary);
    button("Cancel", 5.25, 5.42, 1.6, css.card, css.foreground, css.edge);
    box(0.85, 6.6, 6, 0.74, round * 0.74, css.muted);
    box(0.92, 6.67, 1.95, 0.6, round * 0.6, css.signal);
    for (const [index, text] of ["Day", "Week", "Month"].entries()) {
      context.textAlign = "center";
      const color = index ? css.quiet : css.onSignal;
      write(text, 1.9 + index * 1.98, 6.8, 0.25, { bold: !index, family: body, color, wide: 9 });
    }
    context.textAlign = "left";
    write(`<html data-theme="${theme}" data-mode="${this.light ? "light" : "dark"}">`, 0.87, 7.68, 0.23, {
      mono: true,
      color: css.quiet,
      wide: 9,
    });

    box(7.8, 0.8, 7.4, 7, corner * control, css.card, css.edge);
    write("Deployments", 8.3, 1.12, 0.54, { bold: true, family: display, color: css.foreground });
    quiet("The same parts, put together for a product", 8.3, 1.92, 0.28);
    for (const [index, [who, what, state]] of (
      [
        ["web", "Faster checkout", "Live"],
        ["api", "Rename a column", "Live"],
        ["search", "New ranking", "In review"],
        ["storage", "Delete old backups", "Needs approval"],
      ] as const
    ).entries()) {
      const y = 2.6 + index * 0.9;
      context.fillStyle = css.edge;
      context.fillRect(8.3, y, 6.4, 0.02);
      write(who, 8.3, y + 0.27, 0.27, { mono: true, color: css.quiet, wide: 3 });
      write(what, 9.75, y + 0.26, 0.29, { bold: true, family: body, color: css.foreground, wide: 6 });
      const tone = [css.success, css.success, css.warning, css.signal][index] ?? css.quiet;
      context.beginPath();
      context.arc(12.68, y + 0.45, 0.075, 0, 7);
      context.fillStyle = tone;
      context.fill();
      write(state, 12.88, y + 0.27, 0.26, { family: body, color: css.foreground, wide: 4 });
    }
    button("Approve", 8.3, 6.55, 1.75, css.signal, css.onSignal);
    button("Details", 10.2, 6.55, 1.6, css.secondary, css.foreground);
    box(12.2, 6.8, 2.5, 0.14, 0.07, css.muted);
    box(12.2, 6.8, 1.8, 0.14, 0.07, css.foreground);
  }

  private stand() {
    const { walker } = this.host;
    if (!walker.grounded) return;
    return this.solids.find((solid) => {
      if (Math.abs(walker.y - solid.top) > 0.12) return false;
      const [dx, dz] = [walker.x - solid.x, walker.z - solid.z];
      const [c, s] = [Math.cos(solid.yaw ?? 0), Math.sin(solid.yaw ?? 0)];
      return Math.abs(dx * c - dz * s) < solid.wide + 0.1 && Math.abs(dx * s + dz * c) < solid.deep + 0.1;
    });
  }

  /** The page is in its other mode now. Everything here follows. */
  private follow() {
    this.light = this.host.light;
    this.look = readLook(this.look.theme, this.light);
    for (const pad of this.pads) pad.look = readLook(pad.theme, this.light);
    this.dress();
    this.label.write();
  }

  private flip() {
    const { host } = this;
    host.sound?.tick(!host.light);
    host.shine(!host.light);
    if (this.told.light) return;
    this.told.light = true;
    host.say(lines.light);
  }

  update(delta: number, near: boolean) {
    if (this.host.light !== this.light) this.follow();
    if (!near) return;
    const { host } = this;
    const { walker } = host;
    const on = this.stand();
    const arrived = on && on !== this.on ? on : undefined;
    if (arrived === this.track.solid) this.flip();
    const pad = arrived && this.pads.find(({ block }) => block.solid === arrived);
    if (pad && pad.theme !== this.look.theme) {
      host.wear(pad.theme, pad.block.at);
      if (!this.told.theme) host.say(...lines.theme);
      this.told.theme = true;
    }
    if (arrived === this.roof && !this.told.top) {
      this.told.top = true;
      host.say(...lines.top);
    }
    this.on = walker.grounded ? on : undefined;
    this.keys.forEach((key, index) => {
      if (on === key.solid && key.pressed <= 0) {
        key.pressed = PRESS;
        host.sound?.note([392, 493.88, 587.33, 783.99][index] ?? 440, 0.09, 1.2);
      } else if (key.pressed > 0) {
        key.pressed -= delta;
        if (key.pressed <= 0 && on === key.solid) walker.launch(THROW);
      }
      const goal = key.pressed > 0 ? -0.2 : 0;
      const { position } = key.group;
      position.y += (key.at.y + goal - position.y) * Math.min(1, delta * 26);
      const flat = key.pressed > 0 ? 0.955 : 1;
      key.group.scale.x += (flat - key.group.scale.x) * Math.min(1, delta * 22);
      key.group.scale.z = key.group.scale.x;
      key.solid.top = position.y + key.size[2];
    });
    // The side in front leaves first, and the other one follows. So the key stretches like a drop.
    this.slid += ((this.light ? 1 : 0) - this.slid) * Math.min(1, delta * 11);
    const across = (this.slid - 0.5) * 2.1;
    const { yaw = 0 } = this.track.solid;
    const { group, at } = this.knob;
    group.position.set(at.x + Math.cos(yaw) * across, at.y, at.z - Math.sin(yaw) * across);
    group.scale.x = 1 + Math.sin(this.slid * Math.PI) * 0.35;
    this.ring.rotation.y += delta;
    this.ring.position.y += Math.sin(host.shared.time.value * 2.4) * delta * 0.16;
  }
}
