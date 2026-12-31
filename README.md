# enqop.com

The portfolio of Enrique Jose Ortega, senior software engineer. It is a valley to walk around in, made with React,
Three.js and [Livery](https://github.com/enqop/livery).

```sh
bun install
bun run dev      # http://localhost:5173
bun run lint     # Biome, and Livery's own check
bun run test     # Vitest
bun run build    # types, then the finished site in dist/
```

AI agents built the valley overnight, and they want to release it. Whoever visits decides about that as Enrique. It stays
05:59 until five questions have an answer, and each question is a project:

| Question                                     | Project          | In the valley                                              |
| -------------------------------------------- | ---------------- | ---------------------------------------------------------- |
| Will anybody care?                           | zooid            | Take its arm, and it carries you over everything           |
| What do we believe that isn’t true?          | Misbelief        | Attack a small system, find the mistake, and repair it     |
| Does anybody still read before they say yes? | Feint            | Allow or refuse what agents ask for. One request is a fake |
| What is already broken?                      | Vulnt            | Scan a street of repositories from a lighthouse            |
| What may go live without me?                 | Software Factory | Order something, watch it being built, and take the lift   |

Around them are Livery, whose themes change the season of the whole valley, GeoScan with a made-up city, a page that Dot
makes while you watch, a record of nine areas of work on a real hash chain, and the games: a playable Free Kick Overload
and 1 New Follower, dominoes, and a bear that always lies. A yard has chess, basketball, Taekwondo and contest problems.
Twelve things are hidden, and the index only gives hints.

The light mode of the page is midday in the valley, and the dark mode is night.

Nobody has to walk. "Show me the work" lists every place, flies there and opens its page beside it. Each page has an
address, such as `#wakeful` or `#factory`.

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

- **Nothing is modelled.** Ground, trees, people, cloth and weather are worked out in the browser. The only picture in the valley is a photo.
- **A theme is a season.** `seasons.ts` turns each Livery theme into leaves, a sky, lamps, weather and music, and `outfits.ts` into clothes.
- **The music is composed while you walk.** `music.ts` picks the harmony of the season, and `sound.ts` plays it with short recordings of real instruments.
- **Moving comes first.** `walker.ts` does 120 steps a second whatever the screen does. It forgives a jump that comes a little early or late, slides on steep ground, swims, and glides while the jump is held.
- **What is drawn and what is walked on are the same numbers.** `land.ts` makes one grid of heights, and both the shader and the feet read it.
- **The places work.** zooid is drawn with the curves of its own repository. The shop queues requests as Wakeful does, the planet works out each wait from the distance as Antipode does, and the stones at the lake do real SHA-256.
- **Whoever walks there feels alive.** `figure.ts` works out every pose from the speed, the ground and the wind. The coat hangs on a string of points, and the monitor and its antennas are on springs.
- **Somebody lives there.** Three agents build a bench from a spec, and another one refuses parts that don't fit. A crew repairs lamps, and somebody else reviews each repair. Kick a lamp and watch. They follow a program in the browser. No AI model runs in the valley, and the page says so.
- **The agents tell the truth.** What they say about the valley is true of the code that draws it, and what they say about the visit was noted while it happened. It is stored in the visitor's browser and goes nowhere.
- **It gives up detail before it gets slow.** `lens.ts` measures the frames, and draws less grass and a simpler picture on a computer that needs it.
- **It can be read without 3D, and without a script.** The same pages are in the HTML of the build. Without WebGL they open over a picture of the valley.
- **Less motion, if that is what somebody asked their system for.** Then nobody flies, and nothing flickers.
- **What isn't finished says so.** Software Factory and Misbelief have no public repository. Their pages keep the aim apart from what exists, and say what in the valley is a simulation.
- **The measurements have a source.** `src/content/measured.ts` names the document that each of them was copied from.
- **Addresses are relative**, so `dist/` works on any host and in any folder.

|                                             |                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------- |
| `src/world/`                                | The valley. `world.ts` puts it together, and `places/` has one file for each |
| `src/scene/`                                | The models of Wakeful, Antipode and zooid, and how they look                 |
| `src/cards/`                                | The page of each place                                                       |
| `src/content/`                              | Every sentence that is said, where to stand, links and numbers               |
| `src/sections/world/`                       | What lies over the valley: the start, the words, the index and the pages     |
| `src/prerender.tsx`, `scripts/prerender.ts` | Write the HTML into the build                                                |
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
