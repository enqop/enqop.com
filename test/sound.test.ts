import { afterEach, describe, expect, it, vi } from "vitest";
import { Sound } from "@/world/sound";

vi.mock("@/world/samples", () => ({ readSamples: async () => new Map() }));

/** Something that can be connected, started and set, and does nothing. */
const node = (): unknown =>
  new Proxy(() => undefined, {
    get: (target, key) => (key in target ? Reflect.get(target, key) : node()),
    set: () => true,
    apply: () => node(),
  });

function pretendContext() {
  const getChannelData = vi.fn();
  const pressed: Float32Array[] = [];
  const createBuffer = () => ({ getChannelData, copyToChannel: (data: Float32Array) => pressed.push(data) });
  const context = new Proxy(
    {},
    {
      get: (_, key) => (key === "createBuffer" ? createBuffer : key === "sampleRate" ? 8000 : node()),
    },
  ) as AudioContext;
  return { context, getChannelData, pressed };
}

afterEach(() => vi.unstubAllGlobals());

describe("Sound", () => {
  // Brave goes through a whole recording for each `getChannelData`. One call for each sample stopped the page for minutes.
  it("works everything out without asking a recording for its samples", async () => {
    vi.stubGlobal("AudioContext", class {});
    const { context, getChannelData, pressed } = pretendContext();
    new Sound(context);
    // Nothing of it happens in the click that turns the sound on.
    expect(pressed).toHaveLength(0);
    await vi.waitFor(() => expect(pressed).toHaveLength(12), 8000);
    expect(getChannelData).not.toHaveBeenCalled();
    for (const data of pressed) {
      expect(data.every(Number.isFinite)).toBe(true);
      expect(data.some((sample) => sample !== 0)).toBe(true);
    }
  }, 10_000);
});
