import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app";
import { cards } from "@/cards";
import { Night, verdict } from "@/cards/night";
import { type CardId, pages, questions } from "@/content/checks";
import { finds } from "@/content/finds";
import { night } from "@/content/night";
import { render as prerender } from "@/prerender";
import type { View } from "@/world/world";

/** What the page says to the valley, and hears from it. There is no WebGL in a test. */
const { made } = vi.hoisted(() => ({ made: [] as PretendWorld[] }));
const view: View = {
  walking: true,
  prompt: undefined,
  line: undefined,
  place: undefined,
  passed: [],
  change: undefined,
  stage: "closed",
  morning: false,
  moved: false,
  found: [],
  find: undefined,
};
class PretendWorld {
  onView: ((view: View) => void) | undefined;
  onCard: ((card: CardId | undefined) => void) | undefined;
  onReady: (() => void) | undefined;
  onKey: ((code: string) => void) | undefined;
  onWear: ((theme: string) => void) | undefined;
  onLight: ((light: boolean) => void) | undefined;
  light = false;
  muted = false;
  controls = { free: vi.fn(), pressed: { jump: false } };
  enter = vi.fn(() => this.onView?.(view));
  visit = vi.fn();
  use = vi.fn();
  refuse = vi.fn();
  close = vi.fn();
  lean = vi.fn();
  run = vi.fn();
  resize = vi.fn();
  repaint = vi.fn();
  wearTheme = vi.fn();
  onThumb = vi.fn();
  dispose = vi.fn();
  build = vi.fn(async (report: (share: number) => void) => report(1));
  walking = true;
  walker = { x: 12, z: 34 };
  constructor(readonly options: { gentle: boolean; light: boolean }) {
    made.push(this);
  }
}
vi.mock("@/world/world", () => ({ World: PretendWorld, readCoats: () => [] }));

const mistakes = async (container: Element) => {
  // Colours need a real browser. They are part of the design system, which measures them.
  const { violations } = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`);
};

beforeEach(() => {
  made.length = 0;
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The page, with the valley behind it. */
async function arrive() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
  const page = render(<App />);
  await vi.waitFor(() => expect(made[0]?.onReady).toBeTruthy());
  const world = made[0] as PretendWorld;
  act(() => world.onReady?.());
  return { ...page, world };
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

/** A place is on the map and in the list below it. */
const choose = (name: RegExp) => {
  const [first] = screen.getAllByRole("button", { name }).slice(-1);
  if (first) fireEvent.click(first);
};

describe("the valley", () => {
  it("is entered with one button", async () => {
    const { world, container } = await arrive();
    expect(await mistakes(container)).toEqual([]);
    press("Walk in");
    expect(world.enter).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Walk in" })).toBeNull();
    expect(screen.getByText("05:59")).toBeTruthy();
    expect(await mistakes(container)).toEqual([]);
  });

  it("keeps in mind what somebody pressed before it was there", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
    render(<App />);
    press("Walk in");
    await vi.waitFor(() => expect(made[0]?.onReady).toBeTruthy());
    expect(made[0]?.enter).not.toHaveBeenCalled();
    act(() => made[0]?.onReady?.());
    expect(made[0]?.enter).toHaveBeenCalledOnce();
  });

  it("flies to a place from the index, and opens its page there", async () => {
    const { world, container } = await arrive();
    press("Show me the work");
    choose(/^Antipode/);
    expect(world.visit).toHaveBeenCalledWith("antipode");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Antipode" }));
    expect(location.hash).toBe("#antipode");
    expect(await mistakes(container)).toEqual([]);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("heading", { name: "Antipode" })).toBeNull();
    expect(world.close).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(location.hash).toBe(""));
  });

  it("begins again with less detail when the graphics card gives up, and stops after the second time", async () => {
    const { container } = await arrive();
    press("Walk in");
    const lose = () => {
      const canvas = container.querySelector(".valley-canvas") as HTMLElement;
      fireEvent(canvas, new Event("webglcontextlost", { cancelable: true }));
    };
    lose();
    await vi.waitFor(() => expect(made[1]?.onReady).toBeTruthy());
    expect(made[1]?.options.gentle).toBe(true);
    act(() => made[1]?.onReady?.());
    expect(made[1]?.enter).toHaveBeenCalledWith(true, { x: 12, z: 34 });
    lose();
    expect(await screen.findByText(/stopped twice/)).toBeTruthy();
    press("Try 3D again");
    await vi.waitFor(() => expect(made).toHaveLength(3));
  });

  it("shows how much is loaded, until the valley is there", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
    render(<App />);
    expect(screen.getByRole("progressbar", { name: "Loading the 3D scene" })).toBeTruthy();
    await vi.waitFor(() => expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100"));
    act(() => made[0]?.onReady?.());
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("doesn't need its letters to begin", async () => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { load: () => Promise.reject(new DOMException("A network error occurred.", "NetworkError")) },
    });
    try {
      await arrive();
      expect(screen.getByRole("button", { name: "Walk in" })).toBeTruthy();
    } finally {
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it("goes straight to a page that the address names", async () => {
    history.replaceState(null, "", "/#factory");
    const { world } = await arrive();
    expect(world.visit).toHaveBeenCalledWith("factory");
  });

  it("closes a page with the Back button, and doesn't open it again", async () => {
    const { world } = await arrive();
    press("Show me the work");
    choose(/^Antipode/);
    act(() => history.back());
    await vi.waitFor(() => expect(screen.queryByRole("heading", { name: "Antipode" })).toBeNull());
    expect(location.hash).toBe("");
    act(() => world.onReady?.());
    expect(screen.queryByRole("heading", { name: "Antipode" })).toBeNull();
  });

  it("survives an address that isn't one", async () => {
    history.replaceState(null, "", "/#%");
    await arrive();
    expect(screen.getByRole("button", { name: "Walk in" })).toBeTruthy();
  });

  it("goes through every page with one button, and comes back to the first", async () => {
    await arrive();
    press("Show me the work");
    choose(new RegExp(`^${pages[0].name}`));
    for (const [index, { id }] of pages.entries()) {
      expect(screen.getByRole("heading", { level: 2, name: cards[id].title })).toBeTruthy();
      press(`Next: ${(pages[index + 1] ?? pages[0]).name}`);
    }
    expect(screen.getByRole("heading", { level: 2, name: cards[pages[0].id].title })).toBeTruthy();
  });

  it("closes a page when somebody walks away from it", async () => {
    const { world } = await arrive();
    press("Walk in");
    act(() => world.onCard?.("wakeful"));
    expect(screen.getByRole("heading", { name: "Wakeful" })).toBeTruthy();
    act(() => world.onCard?.(undefined));
    expect(screen.queryByRole("heading", { name: "Wakeful" })).toBeNull();
  });

  it("shows what can be done, what is said, and how many questions are answered", async () => {
    const { world } = await arrive();
    press("Walk in");
    act(() =>
      world.onView?.({
        ...view,
        prompt: { id: "approve", label: "Approve the release" },
        line: "So we waited for you.",
        passed: ["zooid", "misbelief", "feint"],
      }),
    );
    expect(screen.getByText("So we waited for you.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "3 of 5 demos are completed" })).toBeTruthy();
    press(/^Approve the release/);
    expect(world.use).toHaveBeenCalledOnce();
  });

  it("shows what an agent asks for, and takes both answers", async () => {
    const { world, container } = await arrive();
    press("Walk in");
    const detail = "npm test && kubectl delete namespace payments-4417";
    act(() => world.onView?.({ ...view, prompt: { id: "gate", label: "Allow", detail, other: "Refuse" } }));
    expect(screen.getByText(detail)).toBeTruthy();
    expect(await mistakes(container)).toEqual([]);
    press(/^Allow/);
    expect(world.use).toHaveBeenCalledOnce();
    press(/^Refuse/);
    expect(world.refuse).toHaveBeenCalledOnce();
  });

  it("says what somebody has found, and only hints at the rest", async () => {
    const { world } = await arrive();
    press("Walk in");
    act(() => world.onView?.({ ...view, found: ["bench"], find: "bench" }));
    expect(screen.getByText(`Found, 1 of ${finds.length}`)).toBeTruthy();
    press("Places");
    const [bench, other] = finds;
    expect(screen.getByText(bench.told)).toBeTruthy();
    expect(screen.getByText(other.hint)).toBeTruthy();
    expect(screen.queryByText(other.told)).toBeNull();
  });

  it("has a flagship project for each of the five questions", () => {
    const flagships = pages.filter(({ group }) => group === "Flagship projects").map(({ id }) => id);
    expect([...flagships].sort()).toEqual(questions.map(({ id }) => id).sort());
  });

  it("has one drawer, so whatever opens takes the place of what was open", async () => {
    const { container } = await arrive();
    press("Walk in");
    const open = () =>
      [...container.querySelectorAll("[data-page]")].map((page) => page.querySelector("h2")?.textContent);
    press("Places");
    expect(open()).toEqual(["Places"]);
    press("Contact");
    expect(open()).toEqual(["Contact"]);
    press("Places");
    expect(open()).toEqual(["Places"]);
    press("Places");
    expect(open()).toEqual([]);
  });

  it("goes from night to day with a button and with a key, and remembers it", async () => {
    const { world } = await arrive();
    press(/light mode/i);
    expect(document.documentElement.dataset.mode).toBe("light");
    expect(world.light).toBe(true);
    cleanup();
    made.length = 0;
    const { world: later } = await arrive();
    expect(later.options.light).toBe(true);
    act(() => later.onKey?.("KeyL"));
    expect(document.documentElement.dataset.mode).toBe("dark");
    expect(later.light).toBe(false);
  });
});

describe("the night at the gate", () => {
  const right = night.map(({ good }) => good);

  it("notices a mistake that went live, and a person who has to do everything", () => {
    expect(verdict(right.map(() => true)).title).toMatch(/faulty changes were released/);
    expect(verdict(right.map(() => false)).title).toMatch(/still queued/);
    expect(verdict(right).title).toMatch(/Correct release decisions/);
  });

  it("asks one change after the other, and then tells how it went", () => {
    render(<Night />);
    for (const { what, good } of night) {
      expect(screen.getByRole("heading").textContent).toBe(what);
      press(good ? "Release" : "Wait for a person");
    }
    expect(screen.getByRole("heading").textContent).toBe(verdict(right).title);
    press("Another night");
    expect(screen.getByRole("heading").textContent).toBe(night[0]?.what);
  });
});

describe("without 3D", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("still has all of the work", async () => {
    const { container } = render(<App />);
    expect(await screen.findByText(/3D isn’t available here/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Walk in" })).toBeNull();
    press("Show me the work");
    choose(/^Wakeful/);
    const page = screen.getByRole("region", { name: "Wakeful" });
    expect(within(page).queryByText(/at the lever/)).toBeNull();
    expect(await mistakes(container)).toEqual([]);
  });
});

describe("every page", () => {
  const nothing = () => {};

  it.each(pages)("$name has no accessibility mistakes, and only good links and pictures", async ({ id }) => {
    const { Body } = cards[id];
    const { container } = render(
      <article>
        <h2>{cards[id].title}</h2>
        <Body onVisit={nothing} found={[]} theme="onyx" onTheme={nothing} />
      </article>,
    );
    expect(await mistakes(container)).toEqual([]);
    for (const link of container.querySelectorAll("a[href]"))
      expect(link.getAttribute("href")).toMatch(/^(https:\/\/|#$)/);
    for (const picture of container.querySelectorAll("img")) {
      expect(Number(picture.getAttribute("width"))).toBeGreaterThan(0);
      expect(Number(picture.getAttribute("height"))).toBeGreaterThan(0);
    }
  });

  it("can be read without a script", () => {
    const html = prerender();
    for (const { id } of pages) expect(html).toContain(`id="${id}"`);
    expect(html).toContain("the repository will follow");
  });

  it("says that what isn’t finished isn’t finished", () => {
    for (const id of ["factory", "misbelief"] as const) {
      const { Body } = cards[id];
      const { unmount } = render(<Body onVisit={nothing} found={[]} theme="onyx" onTheme={nothing} />);
      expect(screen.getByRole("heading", { name: "Status" })).toBeTruthy();
      expect(screen.queryByRole("link", { name: /on GitHub/ })).toBeNull();
      unmount();
    }
  });
});
