#!/usr/bin/env node
/**
 * The expansion chunk after a failed load (src/app/expansion.ts). A browser keeps a module that
 * failed as failed for the life of the page, so importing the same URL again never reaches the
 * server. This boots the game in headless Chromium, fails the chunk's first request, and checks:
 *   - the premise: importing the failed URL again rejects at once, with no new request;
 *   - the real flow: Play, the first load fails, and the session's retry (src/app/expansionJoin.ts)
 *     fetches the chunk again and the expansion joins the running world.
 * `--built <dir>` runs the second against `vite preview` of a QA build in <dir>
 * (`VITE_QA=1 npx vite build --mode qa --outDir <dir>`): the hashed chunk, imported through Vite's preload wrapper.
 */
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

const built = process.argv.includes('--built');
const server = built
  ? await preview({ build: { outDir: process.argv[process.argv.indexOf('--built') + 1] }, preview: { port: 5196, strictPort: false }, logLevel: 'error' })
  : await createServer({ server: { port: 5197, strictPort: false, hmr: false }, logLevel: 'error' });
if (!built) await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

let failures = 0;
function check(cond, what, detail = '') {
  if (cond) console.log(`  ok   ${what}`);
  else {
    failures++;
    console.log(`  FAIL ${what} ${detail}`);
  }
}

/** A page whose first request for the expansion chunk fails; every request for it is logged. */
async function failingOnce() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const requests = [];
  await page.route(/ExpansionContent/, (route) => {
    requests.push(route.request().url());
    return requests.length === 1 ? route.abort('connectionreset') : route.continue();
  });
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons, vibrationActuator: { playEffect: () => Promise.resolve('complete') } };
    const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right', 'home'];
    window.__pad = { set(name, down) { const b = buttons[NAMES.indexOf(name)]; b.pressed = down; b.value = down ? 1 : 0; pad.timestamp++; } };
    navigator.getGamepads = () => [pad, null, null, null];
  });
  await page.goto(url);
  // The dev server may reload the page once while it optimizes dependencies: wait out the title twice.
  for (let i = 0; i < 2; i++) {
    await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 60000 });
    await page.waitForTimeout(3000);
  }
  return { page, requests };
}

try {
  if (!built) {
    const { page, requests } = await failingOnce();
    const chunk = new URL('/src/content/ExpansionContent.ts', url).href;
    const tries = await page.evaluate(async (chunk) => {
      const out = [];
      for (let i = 0; i < 2; i++) out.push(await import(chunk).then(() => 'loaded', (e) => `failed: ${e.message}`));
      return out;
    }, chunk);
    check(tries[0].startsWith('failed') && tries[0].includes('ExpansionContent'), 'the first import fails, and the browser names the module', tries[0]);
    check(tries[1].startsWith('failed') && requests.length === 1, 'the premise: the same URL again fails at once, with no new request', `${tries[1]}; ${requests.length} requests`);
    await page.close();
  }
  {
    const { page, requests } = await failingOnce();
    const frames = (n) => page.evaluate((n) => new Promise((r) => { let i = 0; const f = () => (++i >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
    const press = async (name) => {
      await page.evaluate((n) => window.__pad.set(n, true), name);
      await frames(3);
      await page.evaluate((n) => window.__pad.set(n, false), name);
      await frames(3);
    };
    // Wake the pad, then Play and the Wizard.
    await press('down');
    const focused = await page.evaluate(() => window.__qa.state().focused);
    check(focused === 'Play', 'Play is focused on the title', JSON.stringify(focused));
    await press('a');
    await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
    await press('a');
    await press('a'); // Begin adventure with the selected class.
    await page.waitForFunction(() => ['playing', 'paused'].includes(window.__qa.state().state), null, { timeout: 180000 }).catch(async (err) => {
      const q = await page.evaluate(() => { const s = window.__qa.state(); return { state: s.state, screen: s.screen, focused: s.focused, errorOpen: s.errorOpen }; });
      throw new Error(`never played: ${JSON.stringify(q)} (${err.message.split('\n')[0]})`);
    });
    await page.waitForFunction(() => window.__qa.state().expansion?.registered === true, null, { timeout: 60000 }).catch(() => {});
    const s = await page.evaluate(() => window.__qa.state().expansion);
    check(requests.length >= 2, 'the session fetched the chunk again after the failure', `${requests.length} requests`);
    check(/[?&]retry=\d/.test(requests[1] ?? ''), 'the retry asked for a new URL (a fresh query on the chunk)', requests[1] ?? 'none');
    check(s?.registered === true && s?.pending === false, 'the expansion joined the running world', JSON.stringify(s));
    await page.close();
  }
} catch (err) {
  failures++;
  console.log(`  FAIL ${err instanceof Error ? err.stack : String(err)}`);
} finally {
  await browser.close();
  await server.close();
}
if (failures) {
  console.log(`expansion-retry: ${failures} failed`);
  process.exit(1);
}
console.log('expansion-retry: all checks passed');
