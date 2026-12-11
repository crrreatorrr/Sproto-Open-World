#!/usr/bin/env node
/**
 * The busiest spot (Pacha plan §8 Q2): the Bellmere market with every crowd and animal cap full,
 * measured on each graphics quality. Pad only: the menus are pad presses and the player walks the
 * market on the left stick while the right stick turns the camera. The QA cheats are the teleport and
 * god mode, so nothing in the market ends the run.
 *
 * The market alone fills no cap (7 crowd figures, 5 pigeons, 3 swifts), so the run adds render-only
 * life round it before measuring, through the dev server's own modules (nothing in the game changes):
 *   - crowd spots of all ten types, two figures each, before the crowd is built (it reads its spots once);
 *   - swift, owl and heron flights over the plaza, before the wildlife is built;
 *   - ground, water and flying animals of ten species, two each, once the expansion has registered them.
 * Ten crowd types and ten species is also the most instanced draws they can cost. BUSY_FILL=0 measures
 * the market as it is.
 *
 * Each quality is a fresh page with `sow.settings` set before load, at a device scale factor of 2
 * (BUSY_DSF), as on a Retina laptop, so the quality's pixel ratio applies. For each it checks that the caps
 * are full, then reports frame time (p50, p95, worst), long tasks, draw calls (main + shadow) and the JS
 * heap. With SMOKE_STRICT_LONGTASKS=1 it opens a visible window on the machine's GPU and asserts the
 * frame budget (p95 within the 30 fps floor, and no repeated long tasks, as in smoke.mjs); on a software
 * GPU (headless, CI) frame time is only reported. The draw-call budget is the camps run's 200: draw
 * calls don't depend on the GPU, so it is asserted everywhere.
 *
 *   node tests/e2e/busy.mjs                                   # headless, low, medium and high
 *   SMOKE_STRICT_LONGTASKS=1 node tests/e2e/busy.mjs          # real GPU, frame budget asserted
 *   BUSY_QUALITY=high BUSY_SECONDS=30 node tests/e2e/busy.mjs [--shots dir] [--json file]
 *   BUSY_FILL=0 BUSY_AT=812,262 BUSY_QUALITY=high node tests/e2e/busy.mjs   # another spot, as it is
 *   BUSY_DETAIL=props ...                                     # also list one world group's draws one by one
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const strict = process.env.SMOKE_STRICT_LONGTASKS === '1';
const fill = process.env.BUSY_FILL !== '0';
const qualities = process.env.BUSY_QUALITY ? process.env.BUSY_QUALITY.split(',') : ['low', 'medium', 'high'];
const seconds = Number(process.env.BUSY_SECONDS ?? 20);
/** The camps run's budget (tests/e2e/camps.mjs). */
const DRAW_CALLS = 200;
/** The 30 fps floor. */
const FLOOR_MS = 1000 / 30;
/** The town start, in the middle of the market; BUSY_AT=x,z stands somewhere else (the fill stays at the market). */
const MARKET = { x: 760, z: 224 };
const AT = process.env.BUSY_AT ? (([x, z]) => ({ x, z: z + 4 }))(process.env.BUSY_AT.split(',').map(Number)) : MARKET;

/** The build's data epoch (src/save/dataEpoch.ts): without it the game wipes `sow.settings` on boot. */
const EPOCH = readFileSync('src/save/dataEpoch.ts', 'utf8').match(/DATA_EPOCH = '([^']+)'/)[1];
/** Device pixels per CSS pixel: 2, a Retina laptop's, so each quality's pixel ratio (1, 1.5, 2) applies. */
const DSF = Number(process.env.BUSY_DSF ?? 2);

const server = await createServer({ server: { port: 5201, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch(strict ? { headless: false } : { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

function padInit([quality, epoch]) {
  localStorage.setItem('sow.epoch', epoch);
  localStorage.setItem('sow.settings', JSON.stringify({ quality }));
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
    axes(lx, ly, rx, ry) {
      pad.axes.splice(0, 4, lx, ly, rx, ry);
      pad.timestamp++;
    },
  };
  navigator.getGamepads = () => [pad, null, null, null];
}

let failures = 0;
function check(ok, what, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}
const results = [];

for (const quality of qualities) {
  console.log(`busy: the Bellmere market on ${quality}${fill ? ', caps filled' : ''}`);
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: DSF });
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(padInit, [quality, EPOCH]);
  const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
  async function press(name) {
    await page.evaluate((n) => window.__pad.set(n, true), name);
    await frames(3);
    await page.evaluate((n) => window.__pad.set(n, false), name);
    await frames(3);
  }
  try {
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });

    // Crowd spots and bird flights round the market, before the crowd and the wildlife are built.
    if (fill) {
      await page.evaluate(async (m) => {
        const { CROWD_SPOTS, CROWD_TYPES } = await import('/src/content/world/crowds.ts');
        CROWD_TYPES.forEach((type, i) => {
          const a = (i / CROWD_TYPES.length) * Math.PI * 2, r = 8 + (i % 3) * 5;
          const cx = m.x + Math.cos(a) * r, cz = m.z + Math.sin(a) * r;
          CROWD_SPOTS.push({ id: `busy_${type}`, type, path: [[cx - 3, cz - 3], [cx + 3, cz - 3], [cx + 3, cz + 3], [cx - 3, cz + 3]], count: 2, task: 'walk' });
        });
        const { BIRD_HABITATS } = await import('/src/world/BirdFlight.ts');
        for (const [i, species] of ['bellmere-swift', 'thornwood-owl', 'veilfalls-heron'].entries()) {
          BIRD_HABITATS.push({ species, x: m.x + (i - 1) * 6, z: m.z + 4, radius: 8 + i * 2, height: 6 + i * 1.5, turn: 0.3 * i, count: 3 });
        }
      }, MARKET);
    }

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

    // Animals of ten of the expansion's species, now that it has registered them.
    if (fill) {
      await page.evaluate(async (m) => {
        const { EXPANSION_ANIMALS } = await import('/src/content/world/ambient.ts');
        const want = ['rabbit', 'cow', 'crow', 'frog', 'cat', 'gull', 'sheep', 'duck', 'deer', 'goat'];
        const species = want.filter((s) => EXPANSION_ANIMALS.species[s]);
        species.forEach((s, i) => {
          const a = (i / species.length) * Math.PI * 2 + 0.3, r = 6 + (i % 4) * 4;
          EXPANSION_ANIMALS.habitats.push({ species: s, x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r, radius: 3, count: 2, ...(EXPANSION_ANIMALS.species[s].shape === 'flyer' ? { height: 4 } : {}) });
        });
      }, MARKET);
    }

    await page.evaluate(([x, z]) => window.__qa.teleport(x, z), [AT.x, AT.z - 4]);
    await frames(2);
    await page.waitForFunction(() => {
      const s = window.__qa.state();
      return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
    }, null, { timeout: 120000, polling: 'raf' });

    // The wildlife and the crowd load after Play (WorldSession); wait for them to fill.
    const caps = await page.evaluate(async (q) => {
      const [{ CROWD_CAP }, { ANIMAL_COUNTS, LIFE_MAX }] = await Promise.all([import('/src/world/AmbientCrowd.ts'), import('/src/world/AmbientLife.ts')]);
      return { crowd: CROWD_CAP[q], animals: ANIMAL_COUNTS[q], life: { low: 3, medium: 5, high: LIFE_MAX }[q] };
    }, quality);
    const life = () => page.evaluate(() => {
      const w = window.__qa.app.stream;
      return {
        crowd: w.crowd?.stats() ?? null,
        animals: w.life?.animalStats() ?? null,
        wildlife: w.life?.stats() ?? null,
      };
    });
    if (fill) {
      await page.waitForFunction((c) => {
        const w = window.__qa.app.stream;
        return w.crowd?.stats().figures >= c.crowd && w.life?.animalStats().visible >= c.animals;
      }, caps, { timeout: 90000, polling: 500 }).catch(() => {});
    }
    // Let the first draws of everything in view compile and upload before measuring.
    await frames(240);
    let l = await life();
    if (fill) {
      check(l.crowd?.figures === caps.crowd, `${quality}: the crowd cap is full`, `${l.crowd?.figures}/${caps.crowd} figures, ${l.crowd?.draws} draws`);
      check(l.animals?.visible === caps.animals, `${quality}: the animal cap is full`, `${l.animals?.visible}/${caps.animals} animals, ${l.animals?.draws} draws`);
      check((l.wildlife?.visible ?? 0) >= caps.life, `${quality}: the insect and bird cap is full`, `${l.wildlife?.visible}/${caps.life}`);
    }
    await shot(`busy-${quality}-start`);

    // Where one frame's draws go: under the entity whose view drew it (its kind, and an enemy's model),
    // else under its top named group (`world/props`, `world/terrain`, ...). Name tags are counted apart.
    const breakdown = await page.evaluate((detail) => new Promise((done) => {
      const app = window.__qa.app;
      const gl = app.renderer.renderer;
      const owner = new Map();
      for (const e of app.sim.entities) {
        const v = app.world.get(e.id);
        if (v?.root) owner.set(v.root, `${e.kind}${e.npc ? ':npc' : ''}${e.brain || e.interactable ? ':' + e.view.model : ''}`);
      }
      const inner = gl.renderBufferDirect;
      const tally = {};
      let n = 0;
      gl.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        let o = object, cat = null;
        const names = [];
        for (; o && o !== scene; o = o.parent) { if (owner.has(o)) { cat = owner.get(o); break; } if (o.name) names.unshift(o.name); }
        if (!cat) cat = names[0] === 'world' ? `world/${names[1]}` : (object.isSprite ? 'sprite' : (names[0] ?? 'other'));
        if (object.isSprite && !cat.startsWith('world')) cat += ' (tag)';
        const key = `${camera.isOrthographicCamera ? 'shadow' : 'main'} ${cat}`;
        tally[key] = (tally[key] ?? 0) + 1;
        // BUSY_DETAIL=<group> lists that world group's draws one by one (mesh and material names).
        if (detail && cat === `world/${detail}`) {
          const one = `${key} ${object.name || '?'} [${material.name || material.type}]`;
          tally[one] = (tally[one] ?? 0) + 1;
        }
        n++;
        return inner.call(this, camera, scene, geometry, material, object, group);
      };
      requestAnimationFrame(() => {
        gl.renderBufferDirect = inner;
        done({ total: n, rows: Object.entries(tally).sort((a, b) => b[1] - a[1]) });
      });
    }), process.env.BUSY_DETAIL ?? null);
    console.log(`  info one frame's ${breakdown.total} draws: ${breakdown.rows.map(([k, n]) => `${k} ${n}`).join('; ')}`);

    // Measure: walk a slow loop round the market on the left stick, turning the camera on the right.
    const heap0 = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
    const m = await page.evaluate(async (secs) => {
      const long = [];
      const obs = new PerformanceObserver((list) => long.push(...list.getEntries().map((e) => e.duration)));
      obs.observe({ type: 'longtask', buffered: false });
      const r = window.__qa.app.renderer;
      const dts = [], calls = [], shadow = [];
      let heapMax = 0;
      const t0 = performance.now();
      let last = t0;
      await new Promise((done) => {
        const step = (now) => {
          const t = (now - t0) / 1000;
          // A slow circle: the stick turns round once every 8 s; the camera pans back and forth.
          window.__pad.axes(Math.sin(t * Math.PI / 4) * 0.55, -Math.cos(t * Math.PI / 4) * 0.55, Math.sin(t * 0.7) * 0.6, 0);
          dts.push(now - last);
          last = now;
          const fs = r.frameStats();
          calls.push(r.renderer.info.render.calls);
          shadow.push(fs.shadowCalls);
          const h = performance.memory?.usedJSHeapSize ?? 0;
          if (h > heapMax) heapMax = h;
          if (now - t0 >= secs * 1000) done();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      window.__pad.axes(0, 0, 0, 0);
      await new Promise((res) => setTimeout(res, 50));
      long.push(...obs.takeRecords().map((e) => e.duration));
      obs.disconnect();
      dts.shift();
      const gl = document.querySelector('canvas.game-canvas').getContext('webgl2');
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      return { dts, calls, shadow, long, heapMax, gpu, pixelRatio: r.renderer.getPixelRatio(), gpuMemory: { ...r.renderer.info.memory } };
    }, seconds);
    const heap1 = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
    l = await life();
    await shot(`busy-${quality}-end`);

    const sorted = [...m.dts].sort((a, b) => a - b);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
    const callsSorted = [...m.calls].sort((a, b) => a - b);
    const MB = (b) => (b == null ? null : +(b / 1048576).toFixed(1));
    const row = {
      quality, fill, gpu: m.gpu, seconds, frames: m.dts.length,
      frameMs: { p50: +pct(0.5).toFixed(1), p95: +pct(0.95).toFixed(1), p99: +pct(0.99).toFixed(1), worst: +sorted[sorted.length - 1].toFixed(1) },
      overFloor: m.dts.filter((d) => d > FLOOR_MS).length,
      longTasks: { count: m.long.length, worst: m.long.length ? +Math.max(...m.long).toFixed(0) : 0 },
      drawCalls: { p50: callsSorted[Math.floor(callsSorted.length / 2)], max: callsSorted[callsSorted.length - 1], shadowMax: Math.max(...m.shadow) },
      heapMb: { before: MB(heap0), after: MB(heap1), max: MB(m.heapMax) },
      pixelRatio: m.pixelRatio, gpuMemory: m.gpuMemory,
      life: { crowd: l.crowd, animals: l.animals, wildlife: l.wildlife }, breakdown,
    };
    results.push(row);
    const software = /swiftshader|llvmpipe|software|lavapipe/i.test(m.gpu);
    const frameDetail = `p50 ${row.frameMs.p50} ms, p95 ${row.frameMs.p95} ms, worst ${row.frameMs.worst} ms, ${row.overFloor}/${row.frames} frames over 33.3 ms on ${m.gpu}`;
    const longDetail = `${row.longTasks.count} long tasks, worst ${row.longTasks.worst} ms`;
    if (software && !strict) {
      console.log(`  info frame time (software GPU, not asserted): ${frameDetail}`);
      console.log(`  info ${longDetail}`);
    } else {
      check(row.frameMs.p95 <= FLOOR_MS, `${quality}: p95 frame time within the 30 fps floor`, frameDetail);
      check(row.longTasks.worst <= 50 || row.longTasks.count <= 2, `${quality}: no repeated long tasks`, longDetail);
    }
    check(row.drawCalls.max <= DRAW_CALLS, `${quality}: draw calls ≤ ${DRAW_CALLS}`, `p50 ${row.drawCalls.p50}, max ${row.drawCalls.max} (shadow up to ${row.drawCalls.shadowMax})`);
    console.log(`  info JS heap ${row.heapMb.before} → ${row.heapMb.after} MB (max ${row.heapMb.max}), pixel ratio ${row.pixelRatio}, geometries ${m.gpuMemory.geometries}, textures ${m.gpuMemory.textures}`);
    check(errors.length === 0, `${quality}: no console errors`, errors.slice(0, 3).join(' | '));
  } catch (err) {
    failures++;
    console.log(`  FAIL ${err}`);
    await shot(`busy-${quality}-failure`);
  } finally {
    await page.close();
  }
}

await browser.close();
await server.close();
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results, null, 2));
console.log(failures ? `busy: ${failures} failure(s)` : 'busy: all checks passed');
process.exit(failures ? 1 : 0);
