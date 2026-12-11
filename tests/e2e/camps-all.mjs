#!/usr/bin/env node
/**
 * The camps draw-call budget in every region (Pacha plan §8 Q2): camps.mjs checks Sproutvale's
 * camps; this visits every camp the world has once the expansion has registered, Pacha's included.
 * The camps are read from the sim (each enemy brain's `camp`), so a new pack's camps are visited without
 * a list to keep. Pad only for the menus; the teleport and god mode are the QA cheats.
 *
 * At each camp the player stands 14 m south of its centre, as in camps.mjs, and the worst of 30
 * frames' draw calls (main + shadow) is held to 200. A camp whose members live only in a dream
 * (`offLayer`) is skipped: awake it draws nothing. CAMPS_QUALITY picks the graphics quality (high by
 * default); SMOKE_STRICT_LONGTASKS=1 opens a visible window on the machine's GPU.
 *
 *   node tests/e2e/camps-all.mjs [--json file]
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
const strict = process.env.SMOKE_STRICT_LONGTASKS === '1';
const quality = process.env.CAMPS_QUALITY ?? 'high';
const DRAW_CALLS = 200;
/** The build's data epoch (src/save/dataEpoch.ts): without it the game wipes `sow.settings` on boot. */
const EPOCH = readFileSync('src/save/dataEpoch.ts', 'utf8').match(/DATA_EPOCH = '([^']+)'/)[1];
/** Each baked region's ground, to name the region a camp stands in (the overworld streams as one). */
const REGIONS = readdirSync('public/world').map((id) => {
  const m = JSON.parse(readFileSync(`public/world/${id}/region.json`, 'utf8'));
  const c = m.cellSize;
  return { id, x0: m.origin[0] * c, z0: m.origin[1] * c, x1: (m.origin[0] + m.size[0]) * c, z1: (m.origin[1] + m.size[1]) * c };
});
const regionOf = (x, z) => REGIONS.find((r) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1)?.id ?? '?';

const server = await createServer({ server: { port: 5202, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch(strict ? { headless: false } : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

function padInit([q, epoch]) {
  localStorage.setItem('sow.epoch', epoch);
  localStorage.setItem('sow.settings', JSON.stringify({ quality: q }));
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = {
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons,
    vibrationActuator: { playEffect: () => Promise.resolve('complete') },
  };
  const NAMES = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right', 'home'];
  window.__pad = {
    set(name, down) {
      const b = buttons[NAMES.indexOf(name)];
      b.pressed = down;
      b.value = down ? 1 : 0;
      pad.timestamp++;
    },
  };
  navigator.getGamepads = () => [pad, null, null, null];
}

const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(padInit, [quality, EPOCH]);
const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
async function press(name) {
  await page.evaluate((n) => window.__pad.set(n, true), name);
  await frames(3);
  await page.evaluate((n) => window.__pad.set(n, false), name);
  await frames(3);
}
let failures = 0;
function check(ok, what, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}
const rows = [];

try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.god = true; });

  // Every camp, by its members' spawn points; dream-only camps apart.
  const camps = await page.evaluate(() => {
    const by = new Map();
    for (const e of window.__qa.app.sim.entities) {
      const id = e.brain?.camp;
      if (!id) continue;
      const c = by.get(id) ?? { id, x: 0, z: 0, n: 0, offLayer: 0 };
      const at = e.brain?.home ?? e.tf.pos;
      c.x += at.x; c.z += at.z; c.n++;
      if (e.offLayer) c.offLayer++;
      by.set(id, c);
    }
    return [...by.values()].map((c) => ({ id: c.id, x: c.x / c.n, z: c.z / c.n, members: c.n, dreamOnly: c.offLayer === c.n }));
  });
  console.log(`camps-all: ${camps.length} camps on ${quality} (${camps.filter((c) => c.dreamOnly).length} only in a dream)`);

  for (const camp of camps) {
    if (camp.dreamOnly) continue;
    await page.evaluate(([x, z]) => {
      const p = window.__qa.app.sim.playerEntity(0);
      p.vitals.hp = p.vitals.hpMax;
      window.__qa.teleport(x, z);
    }, [camp.x, camp.z - 14]);
    await frames(2);
    const settled = await page.waitForFunction(() => {
      const s = window.__qa.state();
      return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
    }, null, { timeout: 120000, polling: 'raf' }).then(() => true, () => false);
    if (!settled) { check(false, `${camp.id}: the ground loads`); continue; }
    await frames(30);
    const m = await page.evaluate(() => new Promise((done) => {
      const r = window.__qa.app.renderer;
      let worst = 0, shadow = 0, i = 0;
      const step = () => {
        const c = r.renderer.info.render.calls;
        if (c > worst) { worst = c; shadow = r.frameStats().shadowCalls; }
        if (++i >= 30) done({ worst, shadow });
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }));
    const region = regionOf(camp.x, camp.z);
    rows.push({ ...camp, ...m, region });
    check(m.worst <= DRAW_CALLS, `${region} ${camp.id}: draw calls ≤ ${DRAW_CALLS}`, `${m.worst} (shadow ${m.shadow})`);
  }
  const byRegion = {};
  for (const r of rows) {
    const g = (byRegion[r.region] ??= { camps: 0, worst: 0, worstCamp: null, over: 0, all: [] });
    g.all.push(r.worst);
    g.camps++;
    if (r.worst > g.worst) { g.worst = r.worst; g.worstCamp = r.id; }
    if (r.worst > DRAW_CALLS) g.over++;
  }
  for (const [region, g] of Object.entries(byRegion)) {
    const median = g.all.sort((a, b) => a - b)[Math.floor(g.all.length / 2)];
    console.log(`  info ${region}: ${g.camps} camps, median ${median}, worst ${g.worst} at ${g.worstCamp}, ${g.over} over ${DRAW_CALLS}`);
  }
  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
} finally {
  await browser.close();
  await server.close();
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(rows, null, 2));
console.log(failures ? `camps-all: ${failures} failure(s)` : 'camps-all: all checks passed');
process.exit(failures ? 1 : 0);
