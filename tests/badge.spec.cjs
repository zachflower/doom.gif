const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

async function observe(page) {
  await page.addInitScript(() => {
    const Original = Worker;
    window.workers = [];
    window.frames = 0;
    window.inspections = [];
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args);
        window.workers.push(this);
        this.addEventListener('message', ({ data }) => {
          if (data.type === 'frame') window.frames++;
          if (data.type === 'inspection') window.inspections.push(data.state);
        });
      }
    };
  });
}
async function state(page) {
  return page.evaluate(() => new Promise(resolve => {
    const worker = window.workers.at(-1);
    const receive = ({ data }) => {
      if (data.type !== 'inspection') return;
      worker.removeEventListener('message', receive);
      resolve(data.state);
    };
    worker.addEventListener('message', receive);
    worker.postMessage({ type: 'inspect' });
  }));
}

test('real engine: lifecycle, controls, pause, dimensions, and native evidence', async ({ page }, info) => {
  const requests = [], errors = [];
  page.on('request', req => requests.push(req.url()));
  page.on('pageerror', error => errors.push(error.message));
  await observe(page);
  await page.goto('/demo/');
  await page.evaluate(() => { window.original = document.querySelector('[data-doom] img'); window.original.setAttribute('data-preserved', 'yes'); });
  const badge = page.locator('[data-doom]');
  const initial = await page.locator('[data-doom] img').boundingBox();
  expect([initial.width, initial.height]).toEqual([88, 31]);
  expect(requests.some(url => /\.wasm|\.wad|worker\.js|engine\//.test(url))).toBe(false);
  await badge.screenshot({ path: info.outputPath('original.png') });
  const start = Date.now();
  await badge.click();
  await expect.poll(() => page.evaluate(() => window.frames)).toBeGreaterThan(3);
  const latency = Date.now() - start;
  const canvas = badge.locator('canvas');
  expect(await canvas.evaluate(c => [c.width, c.height])).toEqual([88, 31]);
  const rect = await canvas.boundingBox();
  expect([rect.x, rect.y, rect.width, rect.height]).toEqual([initial.x, initial.y, 88, 31]);
  expect(await page.evaluate(() => window.workers.length)).toBe(1);
  const begin = await state(page);
  expect(begin[1]).toBe(1);
  expect(begin[9]).toBe(0);
  await page.keyboard.down('w');
  await page.waitForTimeout(1000);
  await page.keyboard.up('w');
  const moved = await state(page);
  expect(moved.slice(2, 4)).not.toEqual(begin.slice(2, 4));
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowRight');
  expect((await state(page))[4]).not.toBe(moved[4]);
  const beforeStrafe = await state(page);
  await page.keyboard.down('a'); await page.waitForTimeout(350); await page.keyboard.up('a');
  expect((await state(page)).slice(2, 4)).not.toEqual(beforeStrafe.slice(2, 4));
  const ammo = (await state(page))[6];
  await page.keyboard.down('Space'); await page.waitForTimeout(800); await page.keyboard.up('Space');
  expect((await state(page))[6]).toBeLessThan(ammo);
  await page.keyboard.type('iddqd', { delay: 110 });
  expect((await state(page))[8] & 2).toBe(2);
  await page.keyboard.type('idkfa', { delay: 110 });
  await page.keyboard.press('3'); await page.waitForTimeout(1200);
  expect((await state(page))[7]).toBe(2);
  await page.keyboard.press('e');
  await canvas.screenshot({ path: info.outputPath('gameplay.png') });
  await page.keyboard.down('w');
  await page.locator('a[href^="https://github.com"]').focus();
  await page.keyboard.up('w');
  await page.waitForTimeout(100);
  const paused = await state(page);
  await page.waitForTimeout(400);
  expect(await state(page)).toEqual(paused);
  await canvas.click();
  await expect.poll(async () => (await state(page))[0]).toBeGreaterThan(paused[0]);
  await page.waitForTimeout(400);
  const resumed = await state(page);
  // Doom retains physical momentum briefly after key release.
  await page.waitForTimeout(1200);
  const settled = await state(page);
  await page.waitForTimeout(400);
  expect((await state(page)).slice(2, 4)).toEqual(settled.slice(2, 4));
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('[data-doom] img') === window.original)).toBe(true);
  expect(await page.locator('[data-doom] img').boundingBox()).toEqual(initial);
  await badge.press('Enter');
  await expect(badge.locator('canvas')).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => window.frames)).toBeGreaterThan(10);
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
  fs.writeFileSync(info.outputPath('metrics.json'), JSON.stringify({ browser: info.project.name, latencyMs: latency, begin, moved, paused, resumed, requests, errors }, null, 2));
});

test('multiple badges, rapid clicks, hostile CSS, DPR 2, and preserved listeners', async ({ browser }) => {
  const context = await browser.newContext({ deviceScaleFactor: 2 });
  const page = await context.newPage();
  await observe(page);
  await page.goto('http://127.0.0.1:8731/demo/');
  await page.addStyleTag({ content: 'canvas { width: 500px !important; height: 300px !important; padding: 20px !important; transform: scale(3) !important; }' });
  await page.evaluate(() => {
    const first = document.querySelector('[data-doom]');
    window.original = first.querySelector('img');
    window.original.addEventListener('preserved', () => window.preserved = true);
    first.after(first.cloneNode(true));
    first.click(); first.click(); first.click();
  });
  await expect.poll(() => page.evaluate(() => window.frames)).toBeGreaterThan(3);
  expect(await page.evaluate(() => window.workers.length)).toBe(1);
  const canvas = page.locator('canvas');
  expect(await canvas.evaluate(c => [c.width, c.height, c.getBoundingClientRect().width, c.getBoundingClientRect().height])).toEqual([88, 31, 88, 31]);
  await page.locator('[data-doom]').nth(1).click();
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await page.evaluate(() => document.querySelector('[data-doom] img') === window.original)).toBe(true);
  await page.evaluate(() => window.original.dispatchEvent(new Event('preserved')));
  expect(await page.evaluate(() => window.preserved)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.workers.length)).toBe(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('canvas')).toHaveCount(0);
  await context.close();
});

test('visibility handler pauses and releases held input', async ({ page }) => {
  await observe(page);
  await page.goto('/demo/');
  await page.locator('[data-doom]').click();
  await expect.poll(() => page.evaluate(() => window.frames)).toBeGreaterThan(3);
  await page.keyboard.down('w');
  await page.waitForTimeout(200);
  // Exercise the handler deterministically; this is not OS tab-background emulation.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.keyboard.up('w');
  const paused = await state(page);
  await page.waitForTimeout(300);
  expect(await state(page)).toEqual(paused);
  await page.evaluate(() => {
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async () => (await state(page))[0]).toBeGreaterThan(paused[0]);
  await page.keyboard.press('Escape');
});

test('failure restores same fallback nodes and stops interception', async ({ page }) => {
  await page.route('**/doom1.wad', route => route.abort());
  await page.goto('/demo/');
  await page.evaluate(() => window.original = document.querySelector('[data-doom] img'));
  await page.locator('[data-doom]').click();
  await expect(page.locator('[role=status]')).toContainText('could not start');
  expect(await page.evaluate(() => document.querySelector('[data-doom] img') === window.original)).toBe(true);
  expect(await page.locator('[data-doom]').evaluate(a => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    a.dispatchEvent(event); return event.defaultPrevented;
  })).toBe(false);
});

test('without JavaScript remains an ordinary badge link', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:8731/demo/');
  expect(await page.locator('[data-doom]').getAttribute('href')).toBe('https://flower.codes/doom.gif/');
  expect(await page.locator('img').evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([88, 31]);
  await context.close();
});
