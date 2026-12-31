import { CanvasTexture, Group, type PerspectiveCamera, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from "three";
import { pages, questions } from "@/content/checks";
import { smooth } from "./land";

const [WIDE, TALL] = [1024, 224];
/** As large as this share of the height of the window. */
const SIZE = 0.088;

interface Title {
  id: string;
  sprite: Sprite;
  at: Vector3;
  write(day: boolean): void;
}

/** The names of the flagship projects, over the places where they are. They can be read from everywhere. */
export class Titles {
  readonly group = new Group();
  private readonly titles: Title[];
  private readonly spot = new Vector3();
  private day = false;

  constructor(places: Readonly<Record<string, Vector3>>) {
    this.titles = questions.map(({ id }) => {
      const page = pages.find((page) => page.id === id);
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [WIDE, TALL];
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      const write = (day: boolean) => {
        const context = canvas.getContext("2d");
        if (!context) return;
        context.clearRect(0, 0, WIDE, TALL);
        context.textAlign = "center";
        context.shadowColor = day ? "rgb(238 243 250 / 0.85)" : "rgb(4 6 10 / 0.9)";
        context.shadowBlur = 16;
        const family = '"Mona Sans Variable", system-ui, sans-serif';
        for (const [text, size, weight, y, color] of [
          [page?.name ?? "", 84, 640, 92, day ? "#10151d" : "#f2f4f8"],
          [page?.about ?? "", 45, 460, 164, day ? "#2b3442" : "#c9d2df"],
        ] as const) {
          context.font = `${weight} ${size}px ${family}`;
          context.fillStyle = color;
          // Twice, so that the shadow is dark enough on a bright sky.
          context.fillText(text, WIDE / 2, y);
          context.fillText(text, WIDE / 2, y);
        }
        texture.needsUpdate = true;
      };
      write(false);
      void document.fonts?.ready.then(() => write(this.day));
      const sprite = new Sprite(
        new SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false }),
      );
      sprite.renderOrder = 10;
      this.group.add(sprite);
      return { id, sprite, at: places[id] ?? new Vector3(), write };
    });
  }

  /** Dark letters on a bright sky. */
  set light(day: boolean) {
    if (day === this.day) return;
    this.day = day;
    for (const { write } of this.titles) write(day);
  }

  /** The same size wherever somebody is. It goes away when they arrive. */
  update(camera: PerspectiveCamera, passed: ReadonlySet<string>, show: number) {
    const tall = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const narrow = Math.min(1, camera.aspect / 0.9);
    for (const { id, sprite, at } of this.titles) {
      const far = this.spot.copy(at).distanceTo(camera.position);
      sprite.position.copy(at);
      const size = far * tall * SIZE * Math.max(0.72, narrow);
      sprite.scale.set((size * WIDE) / TALL, size, 1);
      sprite.material.opacity = smooth(30, 52, far) * (passed.has(id) ? 0.4 : 0.95) * show;
      sprite.visible = sprite.material.opacity > 0.02;
    }
  }

  dispose() {
    for (const { sprite } of this.titles) {
      sprite.material.map?.dispose();
      sprite.material.dispose();
    }
  }
}
