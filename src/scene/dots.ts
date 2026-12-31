import { BufferGeometry, type Color, Float32BufferAttribute, Points, ShaderMaterial } from "three";
import type { Vector } from "./globe";

const vertex = /* glsl */ `
  uniform float size;
  uniform float pixels;
  varying float facing;
  void main() {
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    // On a ball the way out from the middle is also the way a dot looks.
    facing = dot(normalize(normalMatrix * position), normalize(-seen.xyz));
    gl_PointSize = size * length(modelMatrix[0].xyz) * pixels * projectionMatrix[1][1] / -seen.z;
    gl_Position = projectionMatrix * seen;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 color;
  uniform float opacity;
  uniform float ball;
  varying float facing;
  void main() {
    float edge = length(gl_PointCoord - 0.5);
    float shape = 1.0 - smoothstep(0.38, 0.5, edge);
    float light = mix(1.0, smoothstep(-0.05, 0.55, facing), ball);
    gl_FragColor = vec4(color, opacity * shape * light);
    if (gl_FragColor.a < 0.01) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface DotsOptions {
  color: Color;
  /** Across, in the units of the group they are in. */
  size: number;
  opacity?: number;
  /** The dots lie on a ball around the middle, and get darker towards its edge. */
  ball?: boolean;
}

/** Round dots that keep their size in the world, thousands of them in one draw. */
export function createDots(places: readonly Vector[], { color, size, opacity = 1, ball }: DotsOptions) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(places.flat(), 3));
  const material = new ShaderMaterial({
    uniforms: {
      color: { value: color },
      size: { value: size },
      opacity: { value: opacity },
      ball: { value: ball ? 1 : 0 },
      /** Half the height of the drawing, in pixels. */
      pixels: { value: 400 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
  });
  return new Points(geometry, material);
}
