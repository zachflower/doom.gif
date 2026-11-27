// SPDX-License-Identifier: GPL-2.0-or-later
// Scales a 320x200 Doom frame (packed 0xRRGGBB) down to the 88x31 RGBA badge.
// 'hud-free' is what the badge ships with; the other modes exist for the
// comparison in docs/findings.md. Every mode reads the same real engine frame.

export const modes = ['nearest', 'filtered', 'letterbox', 'crop', 'hud-free'];
// source: Uint32Array of 320*200 pixels. output: Uint8ClampedArray of 88*31*4, filled in place.
export function render(source, output, mode = 'hud-free') {
  output.fill(0);
  let sx = 0, sy = 0, sw = 320, sh = mode === 'hud-free' ? 168 : 200;
  let dx = 0, dy = 0, dw = 88, dh = 31;
  if (mode === 'letterbox') { dw = 41; dx = 23; }
  if (mode === 'crop') { sh = 113; sy = 27; }
  for (let y = 0; y < 31; y++) {
    for (let x = 0; x < 88; x++) {
      const offset = (y * 88 + x) * 4;
      output[offset + 3] = 255;
      if (x < dx || x >= dx + dw || y < dy || y >= dy + dh) continue;
      const x0 = sx + (x - dx) * sw / dw;
      const y0 = sy + (y - dy) * sh / dh;
      // Nearest samples one pixel; every other mode averages the source pixels under this one, weighted by overlap.
      if (mode === 'nearest') {
        const pixel = source[Math.min(199, Math.floor(y0 + sh / dh / 2)) * 320 + Math.min(319, Math.floor(x0 + sw / dw / 2))];
        output[offset] = pixel >> 16 & 255;
        output[offset + 1] = pixel >> 8 & 255;
        output[offset + 2] = pixel & 255;
      } else {
        const x1 = x0 + sw / dw, y1 = y0 + sh / dh;
        let r = 0, g = 0, b = 0, weight = 0;
        for (let yy = Math.floor(y0); yy < Math.ceil(y1); yy++) {
          for (let xx = Math.floor(x0); xx < Math.ceil(x1); xx++) {
            const w = (Math.min(xx + 1, x1) - Math.max(xx, x0)) *
              (Math.min(yy + 1, y1) - Math.max(yy, y0));
            const pixel = source[Math.min(199, yy) * 320 + Math.min(319, xx)];
            r += (pixel >> 16 & 255) * w;
            g += (pixel >> 8 & 255) * w;
            b += (pixel & 255) * w;
            weight += w;
          }
        }
        output[offset] = r / weight;
        output[offset + 1] = g / weight;
        output[offset + 2] = b / weight;
      }
    }
  }
  return output;
}
