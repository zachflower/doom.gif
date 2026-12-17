const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

test('same-state genuine rendering comparisons', async ({ page }, info) => {
  await page.goto('/demo/');
  await page.locator('[data-doom]').click();
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.waitForTimeout(1000);
  await page.keyboard.down('w'); await page.waitForTimeout(650); await page.keyboard.up('w');
  await page.locator('a[href^="https://github.com"]').focus();
  const samples = await page.evaluate(async () => {
    const worker = new Worker('../dist/engine/worker.js', { type: 'module' });
    return await new Promise((resolve, reject) => {
      const result = {};
      worker.onerror = e => reject(new Error(e.message));
      worker.onmessage = ({ data }) => {
        if (data.type === 'error') { worker.terminate(); reject(new Error(data.message)); }
        if (data.type === 'ready') worker.postMessage({ type: 'compare' });
        if (data.type === 'comparison') {
          result[data.mode] = Array.from(new Uint8ClampedArray(data.pixels));
          if (Object.keys(result).length === 5) { worker.terminate(); resolve(result); }
        }
      };
      worker.postMessage({ type: 'init', wad: new URL('../dist/doom1.wad', location.href).href });
    });
  });
  expect(Object.keys(samples)).toHaveLength(5);
  await page.evaluate(samples => {
    document.body.replaceChildren();
    for (const [mode, pixels] of Object.entries(samples)) {
      const row = document.createElement('section');
      const label = document.createElement('p'); label.textContent = mode; row.append(label);
      for (const scale of [1, 4, 8]) {
        const canvas = document.createElement('canvas');
        canvas.width = 88; canvas.height = 31;
        canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels), 88, 31), 0, 0);
        canvas.style.cssText = `width:${88 * scale}px;height:${31 * scale}px;image-rendering:pixelated;display:block`;
        canvas.dataset.name = `${mode}-${scale}x`;
        row.append(canvas);
      }
      document.body.append(row);
    }
  }, samples);
  for (const mode of Object.keys(samples)) {
    for (const scale of [1, 4, 8]) {
      await page.locator(`[data-name="${mode}-${scale}x"]`).screenshot({ path: info.outputPath(`${mode}-${scale}x.png`) });
    }
  }
  await page.screenshot({ path: info.outputPath('comparison.png'), fullPage: true });
});
