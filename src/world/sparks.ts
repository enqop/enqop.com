import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, type ShaderMaterial } from "three";
import { type Air, finish, noise, paint } from "./air";

const COUNT = 46;

/** Somebody works with metal, or something has just been hit. Each spark is thrown, falls, and begins again. */
export class Sparks {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private left = 0;

  constructor(shared: Air) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
    geometry.setAttribute(
      "luckOf",
      new Float32BufferAttribute(
        Float32Array.from({ length: COUNT }, (_, i) => i),
        1,
      ),
    );
    this.points = new Points(
      geometry,
      paint(shared, {
        uniforms: { power: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float luckOf;
          uniform float time;
          uniform float power;
          varying float heat;
          ${noise}
          void main() {
            float life = 0.35 + 0.4 * luck(vec2(luckOf, 2.0));
            float turn = time / life + luckOf * 0.37;
            float lap = floor(turn);
            float age = fract(turn) * life;
            float way = luck(vec2(luckOf, lap)) * 6.283;
            float out_ = 0.6 + 2.6 * luck(vec2(lap, luckOf + 3.0));
            vec3 at = vec3(cos(way) * out_, 1.2 + 2.6 * luck(vec2(luckOf + 7.0, lap)), sin(way) * out_) * age;
            at.y -= 6.5 * age * age;
            heat = power * (1.0 - age / life) * step(luck(vec2(luckOf + 1.0, floor(time * 6.0))), 0.72);
            vec4 seen = modelViewMatrix * vec4(at, 1.0);
            gl_PointSize = clamp(64.0 / -seen.z, 1.2, 14.0);
            gl_Position = heat < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * seen;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float heat;
          void main() {
            float far = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.93, 0.8), heat) * heat * 2.4 * max(1.0 - far, 0.0), 1.0);
            ${finish}
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
  }

  /** For this many seconds, here. */
  at(x: number, y: number, z: number, seconds: number) {
    this.points.position.set(x, y, z);
    this.left = seconds;
  }

  get busy() {
    return this.left > 0;
  }

  update(delta: number) {
    this.left -= delta;
    const { power } = this.points.material.uniforms;
    if (power) power.value = Math.max(0, Math.min(1, this.left * 5));
    this.points.visible = this.left > 0;
  }
}
