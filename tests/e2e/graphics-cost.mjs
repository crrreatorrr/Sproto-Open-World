#!/usr/bin/env node
/**
 * What the picture costs on a phone-sized screen, one thing at a time (docs/qa/2026-12-23-phone-graphics.md).
 * By hand, not in `test:e2e` or CI: it needs a real GPU, and it measures rather than asserts.
 *
 * An 844 × 390 page at three device pixels per CSS pixel, with touch, in headless Chromium on this
 * machine's GPU. In a busy spot (the Bellmere market with its crowd and animal caps filled) and an open
 * vista, it starts from High and turns one thing off or down: shadows, view distance, grass, the crowd
 * and the animals, sparks, the pixel ratio, antialiasing. Then it measures the three qualities as shipped.
 *
 * Frames are capped by the display, so frames per second says little. Instead the script holds the
 * game's animation frame callbacks and runs them itself, back to back, one 60 Hz step each. For each
 * frame it takes the game's own JavaScript time, the draw calls and the triangles. The GPU's time comes
 * from drawing one frame many times inside one timer query: a single frame is so short that the GPU
 * never leaves its idle clock, and the answer swings by half. Each change is measured in turns with the
 * unchanged picture, so other work on the machine falls on both alike. That work can only make a frame
 * slower, so times are the lower quartile, not the middle.
 *
 * Memory is counted from the page's own WebGL calls. Low is counted in a page started on Low, as a
 * phone's is: textures keep the size they loaded at.
 *
 * This machine's GPU is not a phone's: which things cost most carries over, the milliseconds don't.
 *
 *   node tests/e2e/graphics-cost.mjs [--json file] [--shots dir]
 *   COST_SPOTS=vista COST_ROUNDS=8 node tests/e2e/graphics-cost.mjs   # one spot, more turns
 *   COST_ONLY=qualities node tests/e2e/graphics-cost.mjs              # just Medium and Low against High
 *   COST_PARTS=1 node tests/e2e/graphics-cost.mjs                     # also hide each part of the world in turn
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const shots = opt('--shots'), jsonOut = opt('--json');
if (shots) mkdirSync(shots, { recursive: true });
const ROUNDS = Number(process.env.COST_ROUNDS ?? 5);
/** Frames measured per turn, after a few that let a change settle in. */
const FRAMES = 8, SETTLE = 4;

const MARKET = { x: 760, z: 224 };
/** Where to stand and which way to look. The vista looks over the most country the world shows at once. */
const SPOTS = {
  market: { name: 'Bellmere market, caps filled', at: MARKET, yaw: 0, pitch: -0.12 },
  vista: { name: 'Sproutvale, over the open valley', at: { x: 250, z: 200 }, yaw: Math.PI, pitch: -0.08 },
};
const spots = (process.env.COST_SPOTS ?? Object.keys(SPOTS).join(',')).split(',');

/** The build's data epoch (src/save/dataEpoch.ts): without it the game wipes `sow.settings` on boot. */
const EPOCH = readFileSync('src/save/dataEpoch.ts', 'utf8').match(/DATA_EPOCH = '([^']+)'/)[1];

/** Runs in the page before the game: its graphics quality, a pad to press Play with, the frame gate and the GPU memory count. */
function setUp([epoch, antialias, quality]) {
  localStorage.setItem('sow.epoch', epoch);
  localStorage.setItem('sow.settings', JSON.stringify({ quality, touchSensitivity: 1 }));

  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons, vibrationActuator: { playEffect: () => Promise.resolve('complete') } };
  window.__press = (i, down) => {
    buttons[i].pressed = down;
    buttons[i].value = down ? 1 : 0;
    pad.timestamp++;
  };
  navigator.getGamepads = () => [pad, null, null, null];

  // The frame gate: while `held`, animation frame callbacks wait for `__step` instead of the display.
  const raf = window.requestAnimationFrame.bind(window);
  const gate = (window.__gate = { held: false, waiting: [] });
  window.requestAnimationFrame = (f) => (gate.held ? gate.waiting.push(f) : raf((t) => (gate.held ? gate.waiting.push(f) : f(t))));

  // Antialiasing can only be chosen when the context is made.
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, attributes) {
    return getContext.call(this, kind, kind === 'webgl2' && !antialias ? { ...attributes, antialias: false } : attributes);
  };

  // What the game has asked the GPU to hold, in bytes. Only calls that make or drop something are watched.
  const held = (window.__held = new Map());
  const gl2 = WebGL2RenderingContext.prototype;
  const texel = { 0x8229: 1, 0x822b: 2, 0x8d62: 2, 0x8056: 2, 0x8057: 2, 0x81a5: 2, 0x822d: 2, 0x881a: 8, 0x822f: 4, 0x8814: 16, 0x8cad: 8, 0x1903: 1 };
  const wrap = (name, note) => {
    const inner = gl2[name];
    gl2[name] = function (...a) {
      note(this, a);
      return inner.apply(this, a);
    };
  };
  const bound = (gl, target) => gl.getParameter(target === gl.TEXTURE_2D ? gl.TEXTURE_BINDING_2D : target === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D : target === gl.TEXTURE_2D_ARRAY ? gl.TEXTURE_BINDING_2D_ARRAY : gl.TEXTURE_BINDING_CUBE_MAP);
  wrap('texStorage2D', (gl, [target, levels, format, w, h]) => {
    const faces = target === gl.TEXTURE_CUBE_MAP ? 6 : 1;
    held.set(bound(gl, target), { kind: 'texture', w, h, bytes: w * h * (texel[format] ?? 4) * faces * (levels > 1 ? 4 / 3 : 1) });
  });
  wrap('texImage2D', (gl, a) => {
    if (a.length >= 8 && a[1] === 0 && a[0] === gl.TEXTURE_2D) held.set(bound(gl, a[0]), { kind: 'texture', w: a[3], h: a[4], bytes: a[3] * a[4] * (texel[a[2]] ?? 4) });
  });
  wrap('renderbufferStorageMultisample', (gl, [, samples, , w, h]) => held.set(gl.getParameter(gl.RENDERBUFFER_BINDING), { kind: 'target', w, h, bytes: w * h * 4 * samples }));
  wrap('renderbufferStorage', (gl, [, , w, h]) => held.set(gl.getParameter(gl.RENDERBUFFER_BINDING), { kind: 'target', w, h, bytes: w * h * 4 }));
  wrap('bufferData', (gl, [target, data]) => {
    const at = { [gl.ARRAY_BUFFER]: gl.ARRAY_BUFFER_BINDING, [gl.ELEMENT_ARRAY_BUFFER]: gl.ELEMENT_ARRAY_BUFFER_BINDING, [gl.UNIFORM_BUFFER]: gl.UNIFORM_BUFFER_BINDING }[target];
    if (at) held.set(gl.getParameter(at), { kind: 'buffer', bytes: typeof data === 'number' ? data : (data?.byteLength ?? 0) });
  });
  for (const name of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(name, (_gl, [o]) => held.delete(o));
}

/** Runs in the page once the game plays: `__cost`, which measures frames and turns things off and on. */
function tools() {
  const app = window.__qa.app;
  const canvas = document.querySelector('canvas.game-canvas');
  const gl = canvas.getContext('webgl2');
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pixel = new Uint8Array(4);
  const gate = window.__gate;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // The resolution stays where the test puts it, however slowly this machine runs.
  app.resolution.sample = () => 1;
  let clock = 0;

  async function hold() {
    gate.held = true;
    await sleep(60);
    clock = performance.now();
  }
  function release() {
    gate.held = false;
    // The game's clock starts afresh: the steps ran ahead of the real one.
    app.lastTime = 0;
    for (const f of gate.waiting.splice(0)) window.requestAnimationFrame(f);
  }
  function step() {
    clock += 1000 / 60;
    for (const f of gate.waiting.splice(0)) f(clock);
  }
  const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);

  /** The GPU's time for the frame showing now (ms), from many draws of it in one timer query. */
  async function gpuTime() {
    if (!timer) return null;
    const DRAWS = 8, q = gl.createQuery();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
    for (let i = 0; i < DRAWS; i++) app.renderer.render();
    gl.endQuery(timer.TIME_ELAPSED_EXT);
    drain();
    // A query's answer comes only once the page has been back to its event loop.
    for (let i = 0; i < 200 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await sleep(2);
    const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / DRAWS;
    gl.deleteQuery(q);
    return ms;
  }

  /** Run `settle` frames unmeasured, then `n` measured ones, each finished by the GPU before the next. */
  async function run(settle, n, each) {
    for (let i = 0; i < settle; i++) step();
    drain();
    const out = [];
    for (let i = 0; i < n; i++) {
      each?.(i);
      const t0 = performance.now();
      step();
      const js = performance.now() - t0;
      const s = app.renderer.frameStats();
      drain();
      out.push({ js, calls: s.calls, triangles: s.triangles });
      if (i % 4 === 3) out.at(-1).gpu = await gpuTime();
    }
    return out;
  }

  const world = () => app.stream;
  const show = (o, on) => { if (o) o.visible = on; };
  /** Stop something being drawn and updated, whatever the game asks of it. */
  function stop(owner, root) {
    const was = owner.update;
    owner.update = () => {};
    root.visible = false;
    return () => { owner.update = was; root.visible = true; };
  }
  function shadowMap(size) {
    const s = app.renderer.sun.shadow, was = s.mapSize.x;
    const set = (n) => { s.mapSize.set(n, n); s.map?.dispose(); s.map = null; };
    set(size);
    return () => set(was);
  }
  // Straight to the canvas: the game gives a small screen a ratio of its own (render/Renderer.ts).
  const pixels = (ratio) => { app.renderer.renderer.setPixelRatio(ratio); return () => app.renderer.renderer.setPixelRatio(2); };
  /** Each change: does it, and gives back what undoes it. */
  const changes = {
    'Shadows off': () => { app.renderer.setShadows(false); return () => app.renderer.setShadows(true); },
    'Shadow map 1024': () => shadowMap(1024),
    'Grass off': () => { world().setGrass(false); return () => world().setGrass(true); },
    'No crowd, animals, birds': () => {
      const undo = [stop(world().life, world().life.root)];
      if (world().crowd) undo.push(stop(world().crowd, world().crowd.root));
      return () => undo.forEach((f) => f());
    },
    'Props as far as Low draws them': () => { world().streamer.setView(5, 0.8); return () => world().streamer.setView(5, 1.2); },
    'Pixel ratio 1.5': () => pixels(1.5),
    'Pixel ratio 1.25': () => pixels(1.25),
    'Pixel ratio 1': () => pixels(1),
    'Pixel ratio 3 (more)': () => pixels(3),
  };
  const hide = (get) => () => { const o = get(); show(o, false); return () => show(o, true); };
  const parts = {
    'Hide: props': hide(() => world().streamer.props.root),
    'Hide: ground': hide(() => world().streamer.groundMesh),
    'Hide: horizon': hide(() => world().streamer.horizon.root),
    'Hide: water': hide(() => world().waterEngine?.surface.root ?? world().water?.root),
    'Hide: people, enemies, player': hide(() => app.world.root),
  };

  const at = (share, list) => (list.length ? [...list].sort((a, b) => a - b)[Math.floor(list.length * share)] : null);
  const sum = (frames) => ({
    js: at(0.25, frames.map((f) => f.js)),
    gpu: at(0.25, frames.map((f) => f.gpu).filter((v) => v != null)),
    calls: at(0.5, frames.map((f) => f.calls)),
    triangles: at(0.5, frames.map((f) => f.triangles)),
  });

  window.__cost = {
    names: Object.keys(changes),
    parts: Object.keys(parts),
    hold,
    release,
    /** One change against the picture without it, in turns. */
    async compare(name, rounds, settle, n) {
      const change = changes[name] ?? parts[name];
      const base = [], with_ = [];
      // Once unmeasured: a change may compile shaders or make buffers the first time.
      change()();
      let undo = change();
      await run(settle, 2);
      undo();
      for (let r = 0; r < rounds; r++) {
        base.push(...(await run(settle, n)));
        undo = change();
        with_.push(...(await run(settle, n)));
        undo();
      }
      return { name, base: sum(base), with: sum(with_) };
    },
    /** Sparks from a hard fight, thick in front of the camera, at a share of their number. */
    async sparks(rounds, settle, n) {
      const fx = app.fx, was = fx.density, p = app.target;
      const burst = () => { for (const [i, style] of ['breakCrit', 'fire', 'parry', 'crit'].entries()) fx.burst({ x: p.x + i * 0.4 - 0.6, y: p.y + 1.2, z: p.z }, style); };
      const base = [], with_ = [];
      for (let r = 0; r < rounds; r++) {
        for (const [density, into] of [[1, base], [0.45, with_]]) {
          fx.density = density;
          burst();
          into.push(...(await run(settle, n, (i) => i % 5 === 0 && burst())));
          // Let them die before the next turn.
          await run(60, 0);
        }
      }
      fx.density = was;
      return { name: 'Sparks at 45%, in a fight', base: sum(base), with: sum(with_) };
    },
    async frames(settle, n) {
      return sum(await run(settle, n));
    },
    quality(q) {
      app.applySettings({ ...app.settings, quality: q });
    },
    view(rings, scale) {
      world().streamer.setView(rings, scale);
    },
    look(yaw, pitch) {
      app.rig.yaw = yaw;
      app.rig.pitch = pitch;
    },
    /** Every cell asked for is showing, and every model asked for is ready. */
    settled() {
      const c = world().streamer.counters, p = world().streamer.props.stats();
      return !app.qaState().groundWait && c.pending === 0 && c.queued === 0 && c.inFlight === 0 && p.ready === p.templates;
    },
    memory() {
      const mb = { texture: 0, buffer: 0, target: 0 };
      for (const o of window.__held.values()) mb[o.kind] += o.bytes / 1048576;
      const size = new (app.renderer.sun.position.constructor)();
      app.renderer.renderer.getDrawingBufferSize(size);
      const samples = gl.getParameter(gl.SAMPLES);
      // The canvas itself: colour and depth per sample, and the two resolved images the page shows in turn.
      const canvasMb = (size.x * size.y * (samples > 1 ? samples * 8 + 8 : 12)) / 1048576;
      const big = [...window.__held.values()].filter((o) => o.kind === 'texture').sort((a, b) => b.bytes - a.bytes).slice(0, 12).map((o) => `${o.w}×${o.h}`);
      return { textures: mb.texture, buffers: mb.buffer + mb.target, canvas: canvasMb, samples, width: size.x, height: size.y, heap: (performance.memory?.usedJSHeapSize ?? 0) / 1048576, big };
    },
    gpu() {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return `${gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)}${timer ? '' : ' (no timer query: GPU time is left out)'}`;
    },
  };
}

const errors = [];
let browser = null, server = null;

/** A page in play on a graphics quality. */
async function play(quality, antialias = true) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(setUp, [EPOCH, antialias, quality]);
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  // Crowds and animals enough to fill High's caps at the market (as busy.mjs), before the crowd is built.
  await page.evaluate(async (m) => {
    const { CROWD_SPOTS, CROWD_TYPES } = await import('/src/content/world/crowds.ts');
    CROWD_TYPES.forEach((type, i) => {
      const a = (i / CROWD_TYPES.length) * Math.PI * 2, r = 8 + (i % 3) * 5, x = m.x + Math.cos(a) * r, z = m.z + Math.sin(a) * r;
      CROWD_SPOTS.push({ id: `cost_${type}`, type, path: [[x - 3, z - 3], [x + 3, z - 3], [x + 3, z + 3], [x - 3, z + 3]], count: 2, task: 'walk' });
    });
  }, MARKET);
  const press = async (i) => {
    for (const down of [true, false]) {
      await page.evaluate(([b, d]) => window.__press(b, d), [i, down]);
      await page.waitForTimeout(120);
    }
  };
  // Down wakes the pad, A starts a new game, A takes the first class.
  for (let i = 0; i < 40 && (await page.evaluate(() => window.__qa.state().state)) === 'title'; i++) await press(i ? 0 : 13);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && s.expansion.registered && !s.expansion.pending;
  }, null, { timeout: 180000 });
  await page.evaluate(async (m) => {
    window.__qa.app.sim.playerEntity(0).progress.god = true;
    const { EXPANSION_ANIMALS } = await import('/src/content/world/ambient.ts');
    ['rabbit', 'cow', 'crow', 'frog', 'cat', 'gull', 'sheep', 'duck', 'deer', 'goat'].filter((s) => EXPANSION_ANIMALS.species[s]).forEach((s, i, all) => {
      const a = (i / all.length) * Math.PI * 2 + 0.3, r = 6 + (i % 4) * 4;
      EXPANSION_ANIMALS.habitats.push({ species: s, x: m.x + Math.cos(a) * r, z: m.z + Math.sin(a) * r, radius: 3, count: 2, ...(EXPANSION_ANIMALS.species[s].shape === 'flyer' ? { height: 4 } : {}) });
    });
  }, MARKET);
  await page.evaluate(tools);
  return page;
}

async function settle(page) {
  await page.waitForTimeout(700);
  await page.waitForFunction(() => window.__cost.settled(), null, { timeout: 90000, polling: 250 });
  // Fades, first draws and shader compiles.
  await page.waitForTimeout(1200);
}

async function stand(page, spot) {
  await page.evaluate(([x, z]) => window.__qa.teleport(x, z), [spot.at.x, spot.at.z]);
  await settle(page);
  await page.waitForFunction(() => window.__qa.app.stream.life && window.__qa.app.stream.crowd, null, { timeout: 60000 });
  await page.evaluate(([y, p]) => window.__cost.look(y, p), [spot.yaw, spot.pitch]);
  await settle(page);
}

const num = (v, d = 1) => (v === null || v === undefined ? '?' : v.toFixed(d));
const change = (a, b) => (a ? `${b <= a ? '−' : '+'}${Math.abs(Math.round((1 - b / a) * 100))}%` : '?');
const kilo = (v) => `${Math.round(v / 1000)}k`;
function print(name, base, w) {
  console.log(`  ${name.padEnd(30)} GPU ${num(base.gpu, 2)} → ${num(w.gpu, 2)} ms (${change(base.gpu, w.gpu)})  JS ${num(base.js, 2)} → ${num(w.js, 2)} ms (${change(base.js, w.js)})  draws ${base.calls} → ${w.calls}  triangles ${kilo(base.triangles)} → ${kilo(w.triangles)}`);
}

function printMemory(name, m) {
  console.log(`  memory on ${name.padEnd(7)} textures ${num(m.textures)} MB, buffers ${num(m.buffers)} MB, canvas ${m.width} × ${m.height} ×${m.samples} ${num(m.canvas)} MB, JS heap ${num(m.heap, 0)} MB; biggest textures ${m.big.join(' ')}`);
}

const results = {};
let failed = null;
try {
  server = await createServer({ server: { port: 5231, strictPort: false, hmr: false }, logLevel: 'error' });
  await server.listen();
  browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info'] });
  const page = await play('high');
  const plain = await play('high', false);
  console.log(`graphics-cost: 844 × 390 at 3 device pixels, on ${await page.evaluate(() => window.__cost.gpu())}`);
  for (const id of spots) {
    const spot = SPOTS[id];
    console.log(`${spot.name}`);
    const rows = [];
    const keep = (r) => { rows.push(r); print(r.name, r.base, r.with); };
    await stand(page, spot);
    await stand(plain, spot);
    if (shots) await page.screenshot({ path: `${shots}/${id}-high.png` });
    await page.evaluate(() => window.__cost.hold());
    await plain.evaluate(() => window.__cost.hold());
    const short = process.env.COST_ONLY === 'qualities';
    const names = short ? [] : await page.evaluate((all) => [...window.__cost.names, ...(all ? window.__cost.parts : [])], process.env.COST_PARTS === '1');
    for (const name of names) keep(await page.evaluate(([n, r, s, f]) => window.__cost.compare(n, r, s, f), [name, ROUNDS, SETTLE, FRAMES]));
    if (!short) keep(await page.evaluate(([r, s, f]) => window.__cost.sparks(r, s, f), [ROUNDS, SETTLE, FRAMES]));

    // Antialiasing: two pages, in turns.
    const pair = [[], []];
    for (let r = 0; r < ROUNDS && !short; r++) {
      for (const [i, p] of [page, plain].entries()) pair[i].push(await p.evaluate(([s, f]) => window.__cost.frames(s, f), [SETTLE, FRAMES]));
    }
    const middle = (list) => Object.fromEntries(Object.keys(list[0]).map((k) => [k, list[0][k] === null ? null : list.map((x) => x[k]).sort((a, b) => a - b)[Math.floor(list.length / 2)]]));
    if (!short) keep({ name: 'No antialiasing', base: middle(pair[0]), with: middle(pair[1]) });

    // The view distance and the whole qualities need the world to stream in between, so each is one long turn.
    const long = async (label, set) => {
      await page.evaluate(() => window.__cost.release());
      await page.evaluate(set);
      await settle(page);
      if (shots) await page.screenshot({ path: `${shots}/${id}-${label.toLowerCase().replace(/\W+/g, '-')}.png` });
      await page.evaluate(() => window.__cost.hold());
      const got = await page.evaluate(([s, f]) => window.__cost.frames(s, f), [SETTLE * 2, FRAMES * ROUNDS]);
      return { ...got, memory: await page.evaluate(() => window.__cost.memory()) };
    };
    const high = await long('High as shipped', () => window.__cost.quality('high'));
    if (!short) keep({ name: 'World shown 2 rings, not 5', base: high, with: await long('View 2 rings', () => window.__cost.view(2, 1.2)) });
    const medium = await long('Medium as shipped', () => window.__cost.quality('medium'));
    const low = await long('Low as shipped', () => window.__cost.quality('low'));
    keep({ name: 'Medium as shipped', base: high, with: medium });
    keep({ name: 'Low as shipped', base: high, with: low });
    printMemory('high', high.memory);
    printMemory('medium', medium.memory);
    results[id] = { spot: spot.name, rows };
    await page.evaluate(() => { window.__cost.release(); window.__cost.quality('high'); });
    await plain.evaluate(() => window.__cost.release());
  }
  await page.context().close();
  await plain.context().close();
  const phone = await play('low');
  for (const id of spots) {
    await stand(phone, SPOTS[id]);
    if (shots) await phone.screenshot({ path: `${shots}/${id}-started-on-low.png` });
    results[id].lowMemory = await phone.evaluate(() => window.__cost.memory());
    console.log(SPOTS[id].name);
    printMemory('low', results[id].lowMemory);
  }
  if (errors.length) console.log(`  console errors: ${errors.slice(0, 5).join(' | ')}`);
} catch (err) {
  failed = err;
} finally {
  await browser?.close();
  await server?.close();
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results, null, 2));
if (failed) console.error(`graphics-cost: failed: ${failed.stack ?? failed}`);
process.exit(failed ? 1 : 0);
