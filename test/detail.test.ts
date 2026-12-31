import { describe, expect, it } from "vitest";
import { Detail } from "@/world/detail";

/** Shows so many frames. How long one takes depends on how many pixels it has. */
function show(detail: Detail, frames: number, time: (density: number) => number) {
  for (let i = 0; i < frames; i++) detail.watch(time(detail.quality.density));
}

describe("Detail", () => {
  it("begins sharp on a phone, and gets sharper when there is time", () => {
    const detail = new Detail(true);
    expect(detail.quality.density).toBe(2);
    show(detail, 300, () => 1 / 60);
    expect(detail.quality.density).toBe(2.5);
  });

  it("stays sharp on a phone that saves its battery with 30 pictures a second", () => {
    const detail = new Detail(true);
    show(detail, 2000, () => 1 / 30);
    expect(detail.quality.density).toBe(2);
  });

  it("gives up pixels when they are what takes long", () => {
    const detail = new Detail(true);
    show(detail, 2000, (density) => 0.025 * density);
    expect(detail.quality.density).toBeLessThanOrEqual(1.6);
    expect(detail.settled).toBe(true);
  });

  it("takes them back when it didn't help", () => {
    const detail = new Detail(false);
    show(detail, 2000, () => 1 / 30);
    expect(detail.quality.density).toBe(1.15);
  });

  it("tries again after it was only busy for a moment", () => {
    const detail = new Detail(true);
    show(detail, 60, () => 1 / 60);
    show(detail, 20, () => 0.12);
    expect(detail.quality.density).toBeLessThan(2);
    show(detail, 1500, () => 1 / 60);
    expect(detail.quality.density).toBe(2.5);
  });
});
