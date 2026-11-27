# Project constraints

- Keep the production canvas backing buffer and CSS size exactly 88×31. Scaled canvases belong only in evidence/tests.
- Run authentic Doom; do not substitute animation, prerecorded footage, or a toy raycaster.
- Keep the original badge bytes unchanged. Artwork permission remains unresolved; do not imply a reuse license.
- Preserve ordinary anchor behavior without JavaScript, original DOM nodes/listeners on exit, scoped keyboard capture, lazy loading, focus/visibility pause, and worker teardown.
- Consumers must need only static same-origin hosting, not npm, a runtime server, cross-origin isolation, or third-party services.
- Do not commit WADs, node_modules, cache, dist, or raw test-results. Never redistribute commercial game data.
- Keep GPL corresponding source and toolchain notices with binary packages. Do not deploy, publish releases, or change visibility without authorization.

## Commands

`npm ci`; `npm run build` (Docker required); `python3 scripts/get-shareware.py` (optional verified shareware for local tests); `npx playwright install --with-deps`; `npm test`.

Playwright owns its temporary localhost server on port 8731. Tests run real WASM in Chromium, Firefox, and WebKit. Preserve selected evidence under docs/evidence before another run clears test-results. Record omissions honestly; synthetic visibility handling is not an OS background-tab test, and state inspection is not proof of human playability.
