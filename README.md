<h1 align="center"><img src="docs/media/banner.png" alt="DOOM.gif" width="100%"></h1>

## Demo
DOOM.gif is an 88×31 website badge that runs real Doom. It looks like any other badge until you click it, then the same 2,728 pixels become the game.

<p align="center"><a href="docs/media/demo.webm"><img src="docs/media/demo.gif" alt="The native 88×31 badge running Doom, with a labeled 6× detail view, then returning to the original badge." width="640"></a></p>

There's no enlarged play area, no backend, no iframe, and nothing loaded from a CDN. It's static files on your own origin.

## How it works

A small script finds links marked `data-doom`. On click, it starts a worker running [DoomGeneric](https://github.com/ozkl/doomgeneric) compiled to WebAssembly, swaps the link's contents for an 88×31 canvas, and passes keyboard input through. The engine renders 320×200 internally, and a 320×168 crop of the world view (no status bar) is averaged down to the badge size. Nothing but the script and the image loads before the first click.

Without JavaScript, or if the game fails to start, it's an ordinary link.

## Try it

You need Docker, Git, curl, Python 3, and Node.js (Node is only for the tests).

```sh
npm ci
npm run build                      # compiles the engine into dist/
python3 scripts/get-shareware.py   # optional: fetches the shareware WAD for local play
python3 -m http.server 8731 --bind 127.0.0.1
```

Then open http://127.0.0.1:8731/demo/. To run the browser tests, add `npx playwright install --with-deps` and `npm test`.

## Add it to your site

Copy all of `dist/` to a same-origin directory, say `/doom.gif/`, and put a legally obtained shareware `doom1.wad` next to it (see [Licensing](#licensing)).

```html
<a href="https://example.com/" data-doom><img
  src="/doom.gif/doom.gif" width="88" height="31"
  alt="This badge runs Doom"></a>
<script src="/doom.gif/doom-gif.js" defer></script>
```

Load the script once. Badges added later work too. A few things to know:

- Serve `.wasm` as `application/wasm`. HTTPS is recommended. You don't need cross-origin isolation headers.
- Set `data-doom-wad="/path/to/doom1.wad"` on a link to load the WAD from somewhere else. The worker and engine files must stay same-origin, and a cross-origin WAD needs CORS.
- A strict CSP has to allow the script, the module worker, the WAD fetch, WebAssembly (usually `wasm-unsafe-eval`), and the canvas's inline styles.
- Keep the link's destination useful, since that's what people get when the game can't run.

## Controls

| Key | Action |
| --- | --- |
| W / S, ↑ / ↓ | Move forward / back |
| A / D | Strafe |
| ← / → | Turn |
| Space, Ctrl | Fire |
| E | Use / open |
| Shift | Run |
| 1–7 | Choose weapon |
| Esc | Exit and restore the badge |

Doom's letter cheat codes still work. Switching tabs or clicking away pauses the game and lets go of any held keys. Click the canvas to pick it back up. Only one badge runs at a time.

A desktop keyboard is required. There's no sound, touch input, saving, or public JavaScript API.

## Limits

This is a novelty, and a playable one only in a loose sense. At 88×31 you can tell walls from floors and see where the weapon is, but aiming, spotting enemies, and finding your way are hard. Nobody has finished E1M1 with it yet. The details, including what was tested and what wasn't, are in [docs/findings.md](docs/findings.md).

## Project layout

| Path | What's in it |
| --- | --- |
| `src/doom-gif.js` | The page script: click handling, canvas, input, lifecycle |
| `src/engine/` | Worker, frame scaler, and the C adapter for DoomGeneric |
| `scripts/` | Build, upstream patch, and shareware download |
| `tests/` | Playwright tests that run the real engine in Chromium, Firefox, and WebKit |
| `demo/` | Demo page |
| `docs/` | Findings and saved test evidence |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Bug reports and fixes are welcome.

## Licensing

The code here and the engine are GPL-2.0-or-later (see [LICENSE](LICENSE)). If you distribute the built files, ship the corresponding source and notices with them. `npm run build` puts both in `dist/`.

Two things aren't covered by that license:

- **Game data.** Doom's WAD files aren't GPL. This repo contains none. `scripts/get-shareware.py` downloads the original shareware archive and checks its hashes, for local testing only. Read its terms yourself before hosting a copy, and never ship a commercial WAD.
- **Badge artwork.** `assets/doom.gif` is a copy of a badge from a public collection, and its author hasn't given permission for reuse. Get permission or swap in your own 88×31 image before publishing.

Doom belongs to its rights holders, and this project isn't affiliated with them. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the rest.
