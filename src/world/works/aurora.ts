import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Mesh, type ShaderMaterial } from "three";
import { finish, noise, paint } from "../air";
import type { Host } from "../thing";
import type { Work } from "./work";

const STEPS = 160;

/** Curtains of light over the mountains. First a small one over the tower, and the real one only after a yes. */
export class Aurora implements Work {
  readonly group = new Group();
  private readonly host: Host;
  private readonly material: ShaderMaterial;
  private readonly preview: Group;
  private readonly sky: Group;
  private power = 0;
  private small = 0;
  private live = false;

  constructor(host: Host) {
    this.host = host;
    this.material = paint(host.shared, {
      uniforms: { power: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec2 place; // along it, and up
        varying vec2 spot;
        uniform float time;
        void main() {
          spot = place;
          vec3 at = position;
          float wave = sin(place.x * 9.0 + time * 0.22) * 16.0 + sin(place.x * 23.0 - time * 0.31) * 6.0;
          at.z += wave;
          at.x += cos(place.x * 14.0 + time * 0.17) * 9.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 spot;
        uniform float time;
        uniform float power;
        uniform float bright;
        ${noise}
        void main() {
          float rays = noise(vec2(spot.x * 90.0 + time * 0.5, time * 0.16)) * 0.6 + noise(vec2(spot.x * 260.0 - time, 3.0)) * 0.4;
          float slow = 0.35 + 0.65 * noise(vec2(spot.x * 7.0 - time * 0.09, 9.0));
          float tall = exp(-spot.y * (2.2 + 2.4 * rays)) * smoothstep(0.0, 0.07, spot.y) * smoothstep(1.0, 0.6, spot.y);
          float ends = smoothstep(0.0, 0.12, spot.x) * smoothstep(1.0, 0.88, spot.x);
          vec3 color = mix(vec3(0.10, 0.95, 0.52), vec3(0.42, 0.20, 0.95), smoothstep(0.12, 0.62, spot.y + rays * 0.2));
          color = mix(color, vec3(0.95, 0.22, 0.52), smoothstep(0.55, 0.95, spot.y) * 0.7);
          gl_FragColor = vec4(color * (0.35 + 0.9 * rays) * slow * tall * ends * power * (1.0 - bright * 0.72), 1.0);
          ${finish}
        }
      `,
      transparent: true,
      depthWrite: false,
      side: 2,
      blending: AdditiveBlending,
    });
    this.sky = new Group();
    for (const [x, y, z, wide, turn] of [
      [0, 92, -300, 620, 0],
      [-150, 120, -240, 480, 0.55],
      [190, 110, -230, 420, -0.6],
    ] as const) {
      const curtain = this.curtain(wide, 150);
      curtain.position.set(x, y, z);
      curtain.rotation.y = turn;
      this.sky.add(curtain);
    }
    this.preview = new Group();
    const small = this.curtain(620, 150);
    small.scale.setScalar(0.042);
    this.preview.add(small);
    this.preview.position.set(0, 45, 0);
    this.group.add(this.sky, this.preview);
    this.group.visible = false;
  }

  private curtain(wide: number, tall: number) {
    const [positions, places, index]: [number[], number[], number[]] = [[], [], []];
    for (let i = 0; i <= STEPS; i++)
      for (const up of [0, 1]) {
        positions.push((i / STEPS - 0.5) * wide, up * tall, 0);
        places.push(i / STEPS, up);
        if (up && i < STEPS) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("place", new Float32BufferAttribute(places, 2));
    geometry.setIndex(index);
    const mesh = new Mesh(geometry, this.material);
    mesh.frustumCulled = false;
    return mesh;
  }

  finish() {
    this.live = true;
  }

  update(delta: number, act: string) {
    if (act === "wait") return;
    this.group.visible = true;
    if (act === "release" && !this.live) {
      this.live = true;
      this.host.sound?.bloom();
    }
    this.small += ((act === "preview" ? 1 : 0) - this.small) * Math.min(1, delta * 1.5);
    this.power += ((this.live ? 1 : 0) - this.power) * Math.min(1, delta * 0.5);
    const { power } = this.material.uniforms;
    if (power) power.value = Math.max(this.small, this.power) * 1.15;
    this.sky.visible = this.live;
    this.preview.visible = this.small > 0.02;
  }
}
