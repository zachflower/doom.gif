// SPDX-License-Identifier: GPL-2.0-or-later
// Runs Doom off the main thread. Protocol, from the page:
//   init {wad}   fetch the WAD, boot the engine, reply 'ready'
//   resume/pause start or stop the 35 Hz loop (pause also releases held keys)
//   key {key,down}
// and back: 'frame' {pixels}, 'ready', 'error' {message}.
// 'inspect' and 'compare' are test-only; the badge never sends them.
import createDoom from './doom.js';
import { render, modes } from './render.js';
let engine, timer, running = false, started = false, deadline;
const held = new Set();
const output = new Uint8ClampedArray(88 * 31 * 4);
function fail(error) {
  clearTimeout(timer);
  running = false;
  postMessage({ type: 'error', message: String(error.message || error) });
}
function frame() {
  const source = engine.HEAPU32.subarray(engine._badge_pixels() >>> 2, (engine._badge_pixels() >>> 2) + 320 * 200);
  render(source, output);
  const pixels = output.slice().buffer;
  postMessage({ type: 'frame', pixels }, [pixels]);
}
function tick() {
  if (!running) return;
  try {
    // Fixed 35 Hz simulation, bounded catch-up; never catch up time spent paused.
    const now = performance.now();
    let count = 0;
    while (deadline <= now && count++ < 4) {
      engine._badge_tick();
      deadline += 1000 / 35;
    }
    if (deadline < now) deadline = now + 1000 / 35;
    if (count > 0) frame();
    timer = setTimeout(tick, Math.max(0, deadline - performance.now()));
  } catch (error) { fail(error); }
}
function release() {
  for (const key of held) engine?._badge_key(key, 0);
  held.clear();
}
onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      if (started) return;
      started = true;
      const response = await fetch(data.wad);
      if (!response.ok) throw new Error(`WAD request failed (${response.status})`);
      const wad = new Uint8Array(await response.arrayBuffer());
      if (wad.length < 12 || String.fromCharCode(...wad.subarray(0, 4)) !== 'IWAD')
        throw new Error('A compatible Doom IWAD is required');
      engine = await createDoom({ locateFile: name => new URL(name, import.meta.url).href,
        print: () => {}, printErr: message => console.warn(message),
        onAbort: message => fail(new Error(message)) });
      engine.FS.writeFile('/doom1.wad', wad);
      engine.FS.writeFile('/badge.cfg', 'screenblocks 10\n');
      engine._badge_start();
      frame();
      postMessage({ type: 'ready' });
    } else if (data.type === 'resume' && engine && !running) {
      running = true;
      deadline = performance.now();
      tick();
    } else if (data.type === 'pause') {
      running = false;
      clearTimeout(timer);
      release();
    } else if (data.type === 'key' && engine) {
      if (data.down && !running) return;
      engine._badge_key(data.key, +data.down);
      if (data.down) held.add(data.key); else held.delete(data.key);
    } else if (data.type === 'inspect' && engine) {
      // Development evidence only: never used by the badge's public API.
      const state = Array.from({ length: 10 }, (_, i) => engine._badge_state(i));
      const source = engine.HEAPU32.slice(engine._badge_pixels() >>> 2, (engine._badge_pixels() >>> 2) + 320 * 200);
      postMessage({ type: 'inspection', state, source }, [source.buffer]);
    } else if (data.type === 'compare' && engine) {
      const source = engine.HEAPU32.subarray(engine._badge_pixels() >>> 2, (engine._badge_pixels() >>> 2) + 320 * 200);
      for (const mode of modes) {
        const pixels = render(source, output, mode).slice().buffer;
        postMessage({ type: 'comparison', mode, pixels }, [pixels]);
      }
    }
  } catch (error) { fail(error); }
};
