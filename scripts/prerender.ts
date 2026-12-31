// Puts the HTML of the page into dist/index.html. Runs after both builds.
import { readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const path = (file: string) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const EMPTY = '<div id="root"></div>';

const { render } = (await import(path("dist/server/prerender.js"))) as typeof import("../src/prerender");
const html = await readFile(path("dist/index.html"), "utf8");
if (!html.includes(EMPTY)) throw new Error(`dist/index.html has no ${EMPTY}`);

await writeFile(
  path("dist/index.html"),
  html.replace(EMPTY, () => `<div id="root">${render()}</div>`),
);
await rm(path("dist/server"), { recursive: true });
