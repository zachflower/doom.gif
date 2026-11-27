# Contributing

Thanks for looking. Small, focused changes are the easiest to review.

## Setup

```sh
npm ci
npm run build
python3 scripts/get-shareware.py
npx playwright install --with-deps
npm test
```

The build needs Docker. The tests run the real engine in Chromium, Firefox, and WebKit on a local server at port 8731, so they need the shareware WAD from the helper script.

## Rules that keep the badge a badge

Changes that break these won't be merged:

- The production canvas stays exactly 88×31, in both its pixel buffer and its CSS size. Scaled canvases are for tests and evidence only.
- It runs the real Doom engine. No prerecorded footage, animation, or lookalike renderer.
- Without JavaScript the link behaves normally. On exit, the original nodes and listeners come back untouched.
- Keyboard capture stays on the focused canvas. The game pauses on blur or when hidden, and the worker is terminated on exit.
- Nothing loads before the first click, and hosting must stay plain static files: no npm at runtime, no server, no cross-origin isolation, no third-party services.
- The original badge file stays byte-for-byte as is.

## Don't commit

WAD files, `node_modules/`, `.cache/`, `dist/`, or raw `test-results/`. Never add commercial game data. If a change affects the evidence in `docs/evidence/`, copy the files you want to keep before the next test run clears `test-results/`.

## Pull requests

Describe what changed and why, and say which browsers you ran the tests in. If you add behavior, add a test for it. If you couldn't test something, say so in the PR. Please don't claim more than you checked: the synthetic visibility test, for example, isn't a real background-tab test.

By contributing, you agree your changes are licensed under GPL-2.0-or-later.
