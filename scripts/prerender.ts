// Puts the HTML of the page into dist/index.html, and writes a document for every project. Runs after both builds.
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SITE = "https://enqop.com";
const NAME = "Enrique Jose Ortega";
const path = (file: string) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const EMPTY = '<div id="root"></div>';
const safe = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

const { render, documents } = (await import(path("dist/server/prerender.js"))) as typeof import("../src/prerender");
const html = await readFile(path("dist/index.html"), "utf8");
if (!html.includes(EMPTY)) throw new Error(`dist/index.html has no ${EMPTY}`);
const styles = /<link rel="stylesheet"[^>]*>/.exec(html)?.[0].replace("./", "../");
if (!styles) throw new Error("dist/index.html has no styles");

// The valley and the letters are asked for at once, and not only after the script of the page has run. Whoever saves data
// is asked first, so for them there is only the page.
const assets = await readdir(path("dist/assets"));
const asset = (start: string, end: string) => {
  const found = assets.find((name) => name.startsWith(start) && name.endsWith(end));
  if (!found) throw new Error(`dist/assets has no ${start}…${end}`);
  return `./assets/${found}`;
};
const early = `<link rel="preload" href="${asset("mona-sans-latin-wdth", ".woff2")}" as="font" type="font/woff2" crossorigin />
    <script>
      if (!navigator.connection?.saveData) {
        const link = document.createElement("link");
        Object.assign(link, { rel: "modulepreload", href: "${asset("world-", ".js")}", crossOrigin: "" });
        document.head.append(link);
      }
    </script>
  </head>`;

await writeFile(
  path("dist/index.html"),
  html.replace("</head>", () => early).replace(EMPTY, () => `<div id="root">${render()}</div>`),
);

const page = (title: string, about: string, address: string | undefined, body: string) => `<!doctype html>
<html lang="en" data-mode="dark">
  <head>
    <meta charset="utf-8" />
    <title>${safe(title)}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    ${
      address
        ? `<meta name="description" content="${safe(about)}" />
    <link rel="canonical" href="${address}" />
    <meta property="og:title" content="${safe(title)}" />
    <meta property="og:description" content="${safe(about)}" />
    <meta property="og:url" content="${address}" />
    <meta property="og:type" content="article" />
    <meta property="og:image" content="${SITE}/share.jpg" />
    <meta name="twitter:card" content="summary_large_image" />`
        : '<meta name="robots" content="noindex" />'
    }
    <link rel="icon" href="../icon.png" type="image/png" />
    ${styles}
  </head>
  <body data-theme="onyx">${body}</body>
</html>
`;

await mkdir(path("dist/work"), { recursive: true });
const all = documents();
for (const { id, title, line, html: body } of all)
  await writeFile(
    path(`dist/work/${id}.html`),
    page(
      title === NAME ? title : `${title} · ${NAME}`,
      line,
      `${SITE}/work/${id}`,
      body.replaceAll('"./assets/', '"../assets/'),
    ),
  );

// Any address can end here, at any depth, so nothing on this page is relative.
await writeFile(
  path("dist/404.html"),
  page(
    `Page not found · ${NAME}`,
    "",
    undefined,
    `<div class="document"><main class="flex flex-col gap-5"><h1 class="type-display">Page not found</h1><p class="type-lead">This address doesn’t exist.</p><p><a href="/">Go to the portfolio</a></p></main></div>`,
  ).replaceAll('"../', '"/'),
);

const addresses = ["/", "/downside/", ...all.map(({ id }) => `/work/${id}`)];
await writeFile(
  path("dist/sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map((address) => `  <url><loc>${SITE}${address}</loc></url>`).join("\n")}
</urlset>
`,
);
await rm(path("dist/server"), { recursive: true });
