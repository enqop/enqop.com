// Takes the pictures of Wakeful, Antipode and the valley again, after they have changed.
//
//   bun run capture valley http://localhost:4173       everything
//   bun run capture valley http://localhost:4173 tall  only this one
//
// Time on the page is mostly moved by hand, so the same moment is shown again on any computer. Needs ffmpeg, and once `bunx playwright install chromium`.
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";

interface Scene {
  /** The part of the address after `#`. */
  hash: string;
  viewport: { width: number; height: number };
  /** Time isn't moved by hand: the valley waits for the graphics card, which has its own. */
  live?: boolean;
  /** Width of the finished picture. */
  width: number;
  /** Brings the page to the moment worth showing. */
  prepare?(page: Page): Promise<void>;
  /** What to show of the page, by default all that is in view. */
  clip?(page: Page): Promise<{ x: number; y: number; width: number; height: number } | null>;
}

/** Lets time pass on the page. `real` leaves the page's workers the time that they need for it. */
async function pass(page: Page, seconds: number, real = 0) {
  for (let step = 0; step < seconds * 4; step++) {
    await page.clock.runFor(250);
    await page.waitForTimeout(real);
  }
}

const press = (page: Page, text: string) => page.locator("button", { hasText: text }).first().dispatchEvent("click");

/** Leaves only the valley, for the picture that is there before it and instead of it. */
async function onlyValley(page: Page) {
  await page.addStyleTag({ content: ".valley-start, .valley-picture { visibility: hidden }" });
  await page.waitForSelector("[data-presence=here]", { timeout: 90_000 });
  await page.waitForTimeout(600);
}

const scenes: Record<string, Record<string, Scene>> = {
  wakeful: {
    incident: {
      hash: "incident-nobody-can-buy",
      viewport: { width: 1360, height: 850 },
      width: 2560,
      prepare: async (page) => {
        await pass(page, 2);
        await press(page, "Take the page");
        await pass(page, 22);
        const terminal = page.locator("main input").first();
        for (const command of ["alerts", "git log | head -4", "kubectl logs deploy/checkout --tail=4"]) {
          await terminal.fill(command);
          await terminal.press("Enter");
          await pass(page, 0.5);
        }
        await pass(page, 3);
      },
    },
  },
  antipode: {
    planet: {
      hash: "cache/1",
      viewport: { width: 1000, height: 1300 },
      width: 1600,
      prepare: (page) => pass(page, 7, 150),
      clip: (page) =>
        page
          .locator("main div")
          .filter({ hasText: "Journey", has: page.locator("canvas") })
          .last()
          .boundingBox(),
    },
  },
  valley: {
    wide: { hash: "", viewport: { width: 1600, height: 900 }, width: 2000, live: true, prepare: onlyValley },
    tall: { hash: "", viewport: { width: 390, height: 844 }, width: 780, live: true, prepare: onlyValley },
  },
};

function ffmpeg(...args: string[]) {
  const { status, error } = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
  if (error || status !== 0) throw error ?? new Error(`ffmpeg ended with ${status}`);
}

async function capture(browser: Browser, url: string, name: string, scene: Scene) {
  const { hash, viewport, width, live, prepare, clip } = scene;
  const target = fileURLToPath(new URL(`../src/assets/${name}`, import.meta.url));
  const folder = await mkdtemp(join(tmpdir(), "capture-"));
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  try {
    // The same luck every time, so that a second film shows the same as the first.
    await page.addInitScript(() => {
      let seed = 7;
      Math.random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
    });
    if (!live) await page.clock.install({ time: new Date("2027-01-01T21:00:00Z") });
    await page.goto(`${url}#${hash}`);
    await page.waitForTimeout(1000);
    await prepare?.(page);
    // Without a ring around what was used last.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

    const path = join(folder, "still.png");
    await page.screenshot({ path, clip: (await clip?.(page)) ?? undefined });
    ffmpeg("-i", path, "-vf", `scale=${width}:-1:flags=lanczos`, "-quality", "84", `${target}.webp`);
  } finally {
    await page.close();
    await rm(folder, { recursive: true });
  }
}

const [product = "", url, ...only] = process.argv.slice(2);
const chosen = Object.entries(scenes[product] ?? {}).filter(([name]) => !only.length || only.includes(name));
if (!url || !chosen.length) {
  console.error(`Usage: bun run capture <${Object.keys(scenes).join(" | ")}> <address> [scene …]`);
  process.exit(1);
}

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  for (const [name, scene] of chosen) {
    await capture(browser, url, `${product}-${name}`, scene);
    console.log(`${product}-${name}`);
  }
} finally {
  await browser.close();
}
