# Implementation findings

## Engine choice and reproducibility

Selected [ozkl/doomgeneric](https://github.com/ozkl/doomgeneric/tree/e257a09527062bfb986b6e5e0780839b6cbd5b71), revision `e257a09527062bfb986b6e5e0780839b6cbd5b71`: small platform API, actual Doom game logic, GPL source, and a clean separation from independently supplied game data.

Compared [grubbyplaya/doomgenericjs](https://github.com/grubbyplaya/doomgenericjs/tree/99d7a55651b5f774e9b8911ef96e91a3652ef85f) and [jacobenget/doom.wasm](https://github.com/jacobenget/doom.wasm/tree/31cc1af9656a8184830090c4e9f268383f5d7e15). Their prebuilt/game-data packaging was less suitable for an auditable WAD-free static distribution. This project builds its own adapter instead of adopting their bundled binaries/data.

Emscripten 4.0.20 is pinned to `emscripten/emsdk@sha256:460fff8f8ac87e11b16447fbd66538a686eafa0e4fb977aa0989ed19fe2079f7`. The emitted source archive was extracted into a separate directory and rebuilt successfully without the upstream Git checkout; its engine JS and WASM were byte-identical to the primary build. Archive metadata/timestamps are not normalized, so the source tarball itself is not promised byte-reproducible. Linux CI is configured but has not been observed running remotely. Upstream emits an unsigned `abs` compiler warning in `r_segs.c`.

The C adapter uses single-tic mode, a 35 Hz worker scheduler with bounded catch-up, virtual milliseconds, and a bounded keyboard queue. Fast taps retain one simulation tic. Blocking screen wipes are skipped; gameplay remains upstream. One upstream patch prevents non-ASCII movement events from resetting the original cheat matcher. Sound/music are disabled. The worker owns the filesystem, WAD, engine memory, and framebuffer; termination discards them all. No SharedArrayBuffer, OffscreenCanvas, or isolation headers are required.

## Rendering experiment

All five comparisons use the **same genuine paused E1M1 frame**, not a mock scene or simulated Doom artwork. Each is saved at 1×, 4×, and 8×. Larger images are inspection evidence only; the production play surface never enlarges.

| Mode | Method | Observed compromise |
| --- | --- | --- |
| nearest | Point sample full 320×200 | Sharp pixels, aliasing and lost thin detail; illegible HUD. |
| filtered | Area average full 320×200 | Less aliasing, softer geometry; squashed world and unreadable HUD. |
| letterbox | Area average to 41×31 inside 88×31 | Preserves framebuffer ratio, wastes most badge width. This is not Doom's aspect-corrected 4:3 display. |
| crop | Center 320×113 cropped to fill | Larger detail, but loses vertical context and HUD. |
| **hud-free** | Area average 320×168 world view | Chosen default: more useful world pixels, no unreadable status strip; strong geometric distortion remains. |

![All modes at three scales](evidence/comparison.png)

Native default: ![88×31 real frame](evidence/hud-free-1x.png)

[4× inspection](evidence/hud-free-4x.png) · [8× inspection](evidence/hud-free-8x.png) · [native controls capture](evidence/gameplay-1x.png)

Walls, floors, weapon silhouettes, and contrast boundaries are recognizable. Reliable enemy identification, aiming, and navigation at native size are not established. The badge is an authentic interactive novelty, not a demonstrated comfortable Doom client. Rendering directly at 88×31 and a native ultrawide renderer were **not implemented or evaluated**; changing Doom projection/renderer behavior would need a separate experiment. No replacement miniature HUD was added.

## Actual gameplay attempt

[Recorded native-size keyboard route](evidence/navigation.webm), [final native frame](evidence/attempt-1x.png), and [raw route/state/timing](evidence/attempt.json).

A bounded keyboard-only attempt advanced north from the E1M1 start, turned toward the eastern door, moved forward, pressed E, tried crossing, and fired. It moved from approximately `(1056, -3616)` to `(1126, -2896)` map units, then stalled against geometry. Ammo fell from 50 to 48. It **did not complete E1M1**, establish that a door opened, or identify/kill an enemy. No teleport, noclip, automap, enlarged production canvas, or completion shortcut was used. Timing-driven automated navigation and state diagnostics are not a human native-size playability study. Further manual navigation and a successful ordinary exit remain outstanding.

## Browser validation

Local macOS Playwright 1.65.1, Chromium/Firefox/WebKit: **19 passed, 2 intentionally skipped, 0 failures/flaky**, approximately 50.4 seconds. Six shared cases per engine plus one Chromium navigation evidence case; navigation is explicitly skipped on the other two engines. [Machine-readable summary](evidence/test-summary.json).

Verified using real WASM/IWAD, not a mock worker:

- Lazy engine/WAD loading; exact 88×31 backing and layout dimensions; stable original/active/restored geometry.
- Actual movement, turning, strafing, firing/ammo, original cheats, weapon selection including fast taps.
- Canvas blur freezes game state; refocus resumes; released movement settles after authentic Doom momentum.
- Escape restores the same original image; Enter reactivates; no unexpected page errors in the controls case.
- Multiple badges, rapid startup clicks without duplicate workers, preserved image listener/node identity, hostile direct canvas CSS, DPR 2.
- Visibility handler freezes state and releases input; this test overrides `visibilityState` and dispatches the event, **not** real OS/tab backgrounding.
- WAD network failure restores fallback and announces status; modified clicks are not intercepted; JavaScript-disabled fallback remains an ordinary image/link.
- Five real same-state renderer comparisons in all three engines.

[Controls recording](evidence/controls.webm). Full per-browser screenshots/videos are generated in ignored `test-results/` and uploaded by CI. Native OS focus switching, real background tabs, blocked CSP, unsupported browsers, touch, successful doors/exits, long-running memory/leak profiling, and an accessibility screen-reader audit remain unverified. No fabricated completion or performance claims.

## Measurements

Uncompressed final files; [all file sizes and SHA-256 hashes](evidence/distribution.json):

- Initial library: 10,129 bytes; original badge: 7,767 bytes. Initial total 17,896 bytes, excluding HTML/HTTP overhead.
- Engine JS: 58,705 bytes; WASM: 398,017 bytes. Worker/render code adds approximately 5.2 KB.
- Shareware IWAD: 4,196,020 bytes; not part of the WAD-free distribution. SHA-256 `1d7d43be501e67d927e415e0b8f3e29c3bf33075e859721816f652a526cac771`.
- WAD-free distribution including source/notices: 3,670,640 bytes. Source archive alone: 3,165,699 bytes.
- Local activation to more than three presented frames: Chromium 423 ms, Firefox 135 ms, WebKit 150 ms. These include automation, initialization and localhost requests; **not cold internet download measurements**. See per-browser metrics JSON.
- Chromium navigation: 35.09 presented frames/second over 9.15 seconds; mean additional 16 ms main-thread timer delay 1.04 ms over 30 samples. This is a coarse responsiveness observation, not CPU attribution, sustained benchmark, memory measurement, or input-to-photon latency.
- WASM starts with 32 MiB linear memory and can grow; actual total browser/worker memory was not profiled. Each RGBA frame is 10,912 bytes; transferring a copied frame at 35 Hz is about 382 KB/s before messaging overhead. One small per-frame allocation is retained rather than adding a buffer-pool protocol.

## Licensing and publication boundaries

Engine and project source: GPL-2.0-or-later. Corresponding patched upstream source, platform adapter, scripts, assets and notices accompany binaries in `engine-source.tar.gz`; keep it accessible when distributing binaries. Toolchain runtime license is included. Game data and historical artwork are not relicensed by GPL.

The unmodified shareware archive is retrieved from `https://archive.org/download/DoomsharewareEpisode/DoomV1.9sw1995idSoftwareInc.action.zip`; archive SHA-1 `b8d52ae8aa1318aa996cc348de5a4ebe2a6eddde`, IWAD SHA-1 `5b2e249b9c5133ec987b3ea77596381dc0d6bc1d`. The helper checks both before writing the WAD and preserves README.TXT/HELPME.TXT locally. Shareware terms permit limited free copying, prohibit modification, and reference additional vendor requirements; this is not a blanket web redistribution license. Review the complete original terms before hosting the IWAD. No WAD is committed or included in CI distribution artifacts. Screenshots/videos are limited technical evidence, not game-data substitutes.

Original requested badge SHA-256 is `324dfdc1c082ca24f61e24cf10f217208c78fc0585538ec1b4e2744316659443`: PNG bytes despite `.gif`, unchanged 88×31. Its collection does not establish original-author permission. Artwork reuse clearance remains an explicit publication blocker. See [third-party notices](../THIRD_PARTY_NOTICES.md). No release, hosting, repository-visibility change, or deployment was performed.
