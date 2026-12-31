# enqop.com

The portfolio of Enrique Jose Ortega, senior software engineer. An interactive 3D site built with React,
Three.js and [Livery](https://github.com/enqop/livery).

```sh
bun install
bun run dev      # http://localhost:5173
bun run lint     # Biome, and Livery's own check
bun run test     # Vitest
bun run build    # types, then the finished site in dist/
```

## What’s in it

Each project has a place in the valley with a small working demo, and a page with the details. Five flagship projects also
form a short progression: four demos unlock the final release approval in the Software Factory.

| Project          | Demo                                                           |
| ---------------- | -------------------------------------------------------------- |
| zooid            | A flight over the valley                                       |
| Misbelief        | Exploit an access control flaw, find it in the code, fix it    |
| Feint            | Review agents’ permission requests. One of them is a test      |
| Vulnt            | Scan a street of repositories and merge the fixes              |
| Software Factory | Follow an order from specification to release, then approve it |

The other places cover Livery, GeoScan, Dot, Wakeful, Antipode, rundiff, Downside, smaller games, open-source tools, and
nine areas of experience on a SHA-256 hash chain. Twelve hidden items are listed as hints in the index.

[Downside](https://github.com/enqop/downside) is also served from this site, at https://enqop.com/downside/. Its build is
in `public/downside`. To update it, build that repository and replace the folder with its `dist`.

"Show me the work" lists every page without walking. Each one can be linked in the valley (`/#wakeful`), and also exists as
a static document (`/work/wakeful`).

## Moving around

|              | Keys and mouse                                      | Touch                  |
| ------------ | --------------------------------------------------- | ---------------------- |
| Run          | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Left thumb             |
| Sprint       | <kbd>Shift</kbd>                                    | Push the thumb further |
| Look         | Click, then move the mouse                          | Right thumb            |
| Jump         | <kbd>Space</kbd>, and again in the air              | The arrow, twice       |
| Glide        | Hold <kbd>Space</kbd> in the air                    | Hold the arrow         |
| Do something | <kbd>E</kbd>, or <kbd>Q</kbd> to refuse             | Tap the button         |
| Places       | <kbd>M</kbd>                                        | "Places"               |
| Day or night | <kbd>L</kbd>                                        | The sun or the moon    |
| Sound        | <kbd>N</kbd>                                        | The speaker            |

## How it is made

- **Procedural.** Terrain, trees, characters, cloth and weather are generated in the browser, without model files.
- **Themes.** `seasons.ts` maps each Livery theme to foliage, sky, lamps, weather and music, and `outfits.ts` to clothing. Light mode is midday, and dark mode is night.
- **Movement.** `walker.ts` runs at a fixed 120 Hz, independent of the frame rate, with input buffering, slopes, swimming and gliding.
- **One height field.** `land.ts` creates the grid that both the shader and the physics read.
- **Animation.** `figure.ts` calculates poses from speed, terrain and wind. The coat and antennas are simulated.
- **Audio.** `music.ts` selects harmonies, and `sound.ts` plays them with sampled instruments.
- **Real logic in the demos.** zooid uses the curves from its repository, the shop simulates a queue as Wakeful does, Antipode calculates latency from distance, and the chain computes SHA-256.
- **Scripted agents.** No AI model runs on the page. Progress is stored in the visitor’s browser.
- **Adaptive quality.** `lens.ts` measures frame time, and lowers the resolution, grass and shadows when needed.
- **Fallbacks.** Every page works without WebGL and without JavaScript. Reduced motion is respected.
- **Project status.** Software Factory and Misbelief have no public repository, and their pages separate what exists from what is planned.
- **Sources.** `src/content/measured.ts` names the document behind each measurement.
- **Relative addresses.** `dist/` works on any host and in any folder, apart from the canonical links and the sitemap.

|                                             |                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/world/`                                | The valley. `world.ts` puts it together, and `places/` has one file for each |
| `src/scene/`                                | The models of Wakeful, Antipode and zooid, and how they look                 |
| `src/cards/`                                | The page of each project                                                     |
| `src/content/`                              | Text, viewpoints, links and data                                             |
| `src/sections/world/`                       | What lies over the valley: the start, the words, the index and the pages     |
| `src/prerender.tsx`, `scripts/prerender.ts` | Write the HTML, the project documents and the sitemap into the build         |
| `src/components/`, `scripts/livery/`        | Livery, copied in with shadcn. Change it there, not here                     |

## Sounds

The recordings in `src/assets/sounds/` are cut from two collections, both in the public domain (CC0):
[Versilian Community Sample Library](https://github.com/sgossner/VCSL) and [Kenney](https://kenney.nl/assets).

## Changing it

A new page needs a line in `src/content/checks.ts`, a place to stand in `views.ts` and its text in `src/cards/`.
The types say what is missing.

When a project looks different, start it and run `bun run capture antipode http://localhost:4173`. It takes the pictures
again. `bun run capture valley <address>` does the same for the picture behind the start.

When a project becomes public, swap its badge for a `Repository` on its page.

To get another Livery component, or a newer one, run `npx shadcn@latest add enqop/livery/<name>`. Add `--diff` to see
what would change.

## Putting it online

Cloudflare Workers serves the files of the build, and `wrangler.jsonc` says how. Connect the repository in Cloudflare with
`bun run build` as the build command and `npx wrangler deploy` as the deploy command. After that, every push to `main`
goes to https://enqop.com.
