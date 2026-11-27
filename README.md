# DOOM.gif

An ordinary 88×31 website badge. Click it to run real Doom inside the same 2,728 pixels. No enlarged play surface, backend, iframe, or runtime CDN.

## Build and test

Requires Docker, Git, curl, Python 3, and Node.js for tests only.

```sh
npm ci
npm run build
python3 scripts/get-shareware.py
npx playwright install --with-deps
npm test
python3 -m http.server 8731 --bind 127.0.0.1
```

Open http://127.0.0.1:8731/demo/. `npm run build` pins DoomGeneric and Emscripten by revision/digest. It emits `dist/`, including corresponding source and licenses. The optional shareware helper verifies the original archive and IWAD hashes, installs the unmodified IWAD locally, and preserves its accompanying notices in `.cache/shareware-notices/`. Neither WAD nor generated binaries are committed. CI packages a **WAD-free** distribution.

## Embed on flower.codes

Copy **all** of `dist/` to the same-origin `/doom.gif/` directory on flower.codes. Supply a legally obtained compatible shareware `doom1.wad` there separately. Keep the source archive and licenses available beside the binaries. Serve JavaScript as JavaScript and `.wasm` as `application/wasm`; HTTPS is recommended. No cross-origin isolation headers are needed. Keep the existing `/doom.gif/` fallback page meaningful when JavaScript is disabled.

```html
<a href="https://flower.codes/doom.gif/" data-doom><img
  src="/doom.gif/doom.gif" width="88" height="31"
  alt="This badge runs Doom"></a>
<script src="/doom.gif/doom-gif.js" defer></script>
```

Load the script once. Dynamically inserted badges also work. Optional `data-doom-wad="/private-assets/doom1.wad"` selects a separately hosted compatible IWAD; CORS must allow it if cross-origin. The worker and its JS/WASM dependencies must remain same-origin. Restrictive CSP must permit the local script/module worker, WAD fetch, WebAssembly compilation (typically `wasm-unsafe-eval`), and the canvas's inline styles. No inline application script is required.

Before activation, only the library and ordinary image load. Unsupported browsers and modified clicks follow the original link. Loading failures restore the original nodes, announce an accessible status, and leave subsequent clicks as ordinary navigation. Startup times out after 30 seconds.

## Controls and lifecycle

- W/S or up/down: forward/back; A/D: strafe; left/right: turn.
- Space or Control: fire; E: use/open; Shift: run; 1–7: weapon.
- Original letter cheat sequences remain available.
- Escape restores the original badge. Tab, focus loss, or page hiding pauses simulation and releases held input. Refocus the canvas to resume.
- Only one badge runs at a time. Activating another restores and terminates the previous instance.

The final canvas has **88×31 backing pixels and 88×31 CSS pixels**, including at DPR 2. Keyboard input is captured only on the focused game canvas. Ancestor transforms, browser zoom, and hostile host changes to the original image remain host responsibilities. A desktop keyboard is required; no touch controls, audio, saves, persistence, or public controller API are provided.

## Architecture and honest limits

A dedicated module worker runs authentic DoomGeneric at 35 simulation tics/second. The engine renders 320×200 internally; a weighted-area HUD-free 320×168 crop is reduced to the final 88×31 framebuffer. No engine or WAD loads until activation. Terminating the worker discards engine state. The deliberately tiny presentation is recognizable but severely compromises aiming, navigation, enemy identification, and HUD readability; it is not a claim of comfortable playability or proven E1M1 completion.

See [findings and browser evidence](docs/findings.md), [original and scaled comparisons](docs/evidence/comparison.png), and [third-party notices](THIRD_PARTY_NOTICES.md).

## Licensing and publication

Project/engine source is GPL-2.0-or-later; retain source, notices, and the license when redistributing binaries. Emscripten runtime notices ship in `dist/licenses/`. Doom game data is **not GPL**. The helper's shareware is for local testing; redistribution needs separate review of the original archive terms and referenced vendor requirements. Never ship commercial WADs.

The requested historical badge is byte-identical to its source, but its original artwork reuse permission is **unresolved**. Collection availability does not grant a license. Obtain permission or replace the artwork with an authorized asset before publication. This repository has not been deployed or released. Doom belongs to its respective rights holders; this project is unaffiliated.
