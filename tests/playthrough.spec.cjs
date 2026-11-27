const { test, expect } = require('@playwright/test');
const fs = require('node:fs');

test('bounded native-size E1M1 navigation attempt', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'Evidence run; controls are covered in every browser.');
  await page.addInitScript(() => {
    const Original = Worker;
    window.frameTimes = [];
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args); window.engineWorker = this;
        this.addEventListener('message', ({ data }) => {
          if (data.type === 'frame') window.frameTimes.push(performance.now());
        });
      }
    };
  });
  await page.goto('/demo/');
  await page.locator('[data-doom]').click();
  await expect.poll(() => page.evaluate(() => window.frameTimes.length)).toBeGreaterThan(3);
  async function state() {
    return page.evaluate(() => new Promise(resolve => {
      const receive = ({ data }) => {
        if (data.type !== 'inspection') return;
        window.engineWorker.removeEventListener('message', receive);
        resolve(data.state);
      };
      window.engineWorker.addEventListener('message', receive);
      window.engineWorker.postMessage({ type: 'inspect' });
    }));
  }
  const route = [{ label: 'start', state: await state() }];
  async function hold(key, ms, label) {
    await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key);
    route.push({ label, state: await state() });
  }
  // A bounded keyboard-only route toward the eastern door, not a completion claim.
  await hold('w', 3400, 'north across starting room');
  await hold('ArrowRight', 750, 'turn toward eastern door');
  await hold('w', 1800, 'approach door');
  await page.keyboard.press('e');
  await hold('w', 1400, 'try crossing door');
  await hold('Space', 900, 'fire toward corridor');
  await page.locator('canvas').screenshot({ path: info.outputPath('attempt-1x.png') });
  const timing = await page.evaluate(async () => {
    const delays = [];
    for (let i = 0; i < 30; i++) {
      const start = performance.now();
      await new Promise(resolve => setTimeout(resolve, 16));
      delays.push(performance.now() - start - 16);
    }
    const t = window.frameTimes;
    return { frames: t.length, seconds: (t.at(-1) - t[0]) / 1000,
      frameRate: (t.length - 1) * 1000 / (t.at(-1) - t[0]),
      mainThreadTimerDelayMs: delays.reduce((a, b) => a + b, 0) / delays.length };
  });
  expect(route.at(-1).state[0]).toBeGreaterThan(route[0].state[0]);
  expect(route[1].state.slice(2, 4)).not.toEqual(route[0].state.slice(2, 4));
  fs.writeFileSync(info.outputPath('attempt.json'), JSON.stringify({ route, timing, completed: route.at(-1).state[9] === 1 }, null, 2));
  await page.keyboard.press('Escape');
});
