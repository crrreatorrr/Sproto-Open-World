/**
 * The whole game in one browser page, by the gamepad alone (the owner's "extensive gameplay test",
 * final QA): a new game through the base game, Act One, into Pacha, the four regions' questlines,
 * every Pacha trial, the Unsung and the Last Verse, and every side quest on the way. It is the sim
 * playthrough (tests/sim/playthrough-*.test.ts) played through the real game: every talk and its
 * choices, the shrine menus (Rest, Sleep, Wake, the Waystone), the shops (the Wizard's Spellbook,
 * Trader Pepe's Brick Phone, Fennel's staffs), the Gear and Map tabs, spells, and fast travel on the
 * Brick Phone go through the simulated pad.
 *
 * The hands live in tests/e2e/playthroughHands.ts, which this script loads into the page through
 * Vite; its header lists what stands in for walking and fighting, and why none of it opens a gate.
 *
 * The run is played in six phases (the base game, Act One, Pacha's opening, the regions, the trials
 * and the Unsung, the end). After each one the page is reloaded: the title's Continue (by pad) loads
 * the game's own save, and everything the save holds (quests, bag, level, Mastery, spells, gear,
 * flags) must be as it was before the reload. The next phase plays on from there.
 *
 * It takes a long while (see AGENTS.md), so it is not in `npm run test:e2e`:
 *
 *   npm run test:e2e:playthrough [-- --class soldier] [--from <phase>] [--keep <dir>] [--shots <dir>] [--debug] [--software]
 *
 * `--keep` (default: the system's temp folder) holds the save after each phase; `--from regions`
 * starts from the save kept after the phase before it, for working on one part. `--debug` tells every
 * objective, talk and blow as it happens. It runs on the machine's GPU (Metal); `--software` uses
 * SwiftShader instead, as the other e2e scripts do, and is far slower.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

// The dev server's disk save is the owner's own (tools/localSavePlugin.ts): never touch it.
process.env.SOW_LOCAL_SAVE = '0';

const PHASES = ['base', 'act1', 'pacha', 'regions', 'trials', 'end'];
const args = process.argv.slice(2);
const opt = (name, fallback = null) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const cls = opt('class', 'wizard');
const from = opt('from', 'base');
const keep = opt('keep', path.join(tmpdir(), 'sow-playthrough'));
const shots = opt('shots');
if (!PHASES.includes(from)) throw new Error(`--from is one of ${PHASES.join(', ')}`);
mkdirSync(keep, { recursive: true });
if (shots) mkdirSync(shots, { recursive: true });
const savePath = (phase) => path.join(keep, `${cls}-after-${phase}.json`);
const before = PHASES[PHASES.indexOf(from) - 1];
const seed = before ? readFileSync(savePath(before), 'utf8') : null;
if (before && !existsSync(savePath(before))) throw new Error(`no kept save after ${before}: run from the start first`);

const server = await createServer({ server: { port: 5214, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
// The machine's GPU (as CAMERA_GPU=1 does for the camera run): on a software GPU a frame takes most of a
// second on a busy machine, and the run would take hours. `--software` for a machine without one.
const gpu = !args.includes('--software');
const browser = await chromium.launch({ args: gpu ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

function padInit([save, debug]) {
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
    axis(i, v) {
      pad.axes[i] = v;
      pad.timestamp++;
    },
  };
  navigator.getGamepads = () => [pad, null, null, null];
  window.__playDebug = debug;
  // `--from`: the kept save, put in place once (not again on the run's own reloads).
  if (save && !sessionStorage.getItem('playthrough.seeded')) {
    localStorage.setItem('sow.save', save);
    sessionStorage.setItem('playthrough.seeded', '1');
  }
}

// A software GPU draws every frame on the CPU: the run plays on the game's own Low quality, without grass.
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
// The game wipes a browser's saves and settings once per data epoch (src/save/dataEpoch.ts): this
// browser is in the build's epoch already, or the settings (and a `--from` save) would go.
const { DATA_EPOCH, DATA_EPOCH_KEY } = await server.ssrLoadModule('/src/save/dataEpoch.ts');
await page.addInitScript(([key, epoch]) => {
  if (sessionStorage.getItem('playthrough.started')) return;
  sessionStorage.setItem('playthrough.started', '1');
  localStorage.setItem(key, epoch);
  localStorage.setItem('sow.settings', JSON.stringify({ quality: 'low', grass: false }));
}, [DATA_EPOCH_KEY, DATA_EPOCH]);
const errors = [];
page.on('console', (m) => {
  const t = m.text();
  if (t.startsWith('[play] ')) console.log(`  ${t.slice(7)}`);
  else if (m.type() === 'error') errors.push(t);
});
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(padInit, [seed, args.includes('--debug')]);

const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const state = () => page.evaluate(() => {
  const app = window.__qa.app;
  return { screen: app.nav.top?.el.id ?? null, focused: app.nav.focused()?.textContent?.trim() ?? null, state: app.state };
});
const pad = (name, down) => page.evaluate(([n, d]) => window.__pad.set(n, d), [name, down]);
async function press(name) {
  await pad(name, true);
  await frames(3);
  await pad(name, false);
  await frames(3);
}
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });

let failures = 0;
function check(ok, what, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
  return ok;
}

/** On the open menu, move the pad's focus down to the item that starts with `text`, and press A. */
async function choose(text) {
  for (let i = 0; i < 12; i++) {
    if ((await state()).focused?.startsWith(text)) {
      await press('a');
      return true;
    }
    await press('down');
  }
  return false;
}

/** The title by pad: Continue the save, or a new game of the class. Then wait until play runs. */
async function leaveTitle(how) {
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.app.nav.top?.el.id === 'screen-title' && window.__qa.app.nav.items().length > 0, null, { timeout: 180000 });
  await frames(10);
  // The first press only wakes the pad (MenuNav swallows it).
  await press('b');
  if (how === 'continue') {
    if (!check(await choose('Continue'), 'the title offers Continue')) throw new Error('no Continue');
  } else {
    if (!(await choose('Play')) && !(await choose('New game'))) throw new Error('no Play on the title');
    await page.waitForFunction(() => window.__qa.app.nav.top?.el.id === 'screen-classes', null, { timeout: 30000 });
    // The class cards come first in the screen's list: down moves along them.
    for (let i = 0; i < 8 && (await page.evaluate(() => window.__qa.app.nav.focused()?.dataset.class)) !== cls; i++) await press('down');
    await press('a');
    if (!(await choose('Begin adventure'))) throw new Error('no Begin adventure');
  }
  await page.waitForFunction(() => {
    const app = window.__qa.app;
    return app.state === 'playing' && !app.groundWait && !app.nav.top;
  }, null, { timeout: 240000 });
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 180000 });
  await frames(20);
}

const hands = () => page.evaluate(() => import('/tests/e2e/playthroughHands.ts').then(() => true));
const digest = () => page.evaluate(async () => (await import('/tests/e2e/playthroughHands.ts')).digest());
const kills = {};
const t0 = Date.now();
const mins = (ms) => `${(ms / 60000).toFixed(1)} min`;

try {
  await page.goto(server.resolvedUrls.local[0]);
  await leaveTitle(seed ? 'continue' : 'new');
  if (!seed) check((await page.evaluate(() => window.__qa.app.sim.playerEntity(0).progress.class ?? 'wizard')) === cls, `a new game as the ${cls}, by pad`);
  for (const phase of PHASES.slice(PHASES.indexOf(from))) {
    const p0 = Date.now();
    console.log(`\n${phase}`);
    await hands();
    const r = await page.evaluate(async (ph) => (await import('/tests/e2e/playthroughHands.ts')).play(ph), phase);
    for (const [k, n] of Object.entries(r.kills)) kills[k] = (kills[k] ?? 0) + n;
    check(r.saves > 0, `the game saved itself during ${phase}`, `${r.saves} autosaves`);
    console.log(`  (${phase}: ${mins(Date.now() - p0)})`);
    await shot(phase);
    if (phase === PHASES[PHASES.length - 1]) break;
    // Reload the page mid-run and Continue from the game's own save.
    const was = await digest();
    await page.reload();
    await leaveTitle('continue');
    await hands();
    const now = await digest();
    check(now === was, `after ${phase}, the page reloaded and Continue brought everything back`, now === was ? '' : firstDiff(was, now));
    writeFileSync(savePath(phase), await page.evaluate(() => localStorage.getItem('sow.save')));
  }
  console.log(`\n  kills by pad: ${JSON.stringify(kills)}`);
  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err?.message ?? err}`);
  await shot('playthrough-failure').catch(() => {});
} finally {
  await browser.close();
  await server.close();
}

/** What differs between two digests, key by key. */
function firstDiff(a, b) {
  const x = JSON.parse(a), y = JSON.parse(b);
  const out = [];
  for (const k of Object.keys(x)) {
    if (JSON.stringify(x[k]) === JSON.stringify(y[k])) continue;
    if (x[k] && typeof x[k] === 'object' && !Array.isArray(x[k])) {
      for (const j of new Set([...Object.keys(x[k]), ...Object.keys(y[k] ?? {})])) {
        if (JSON.stringify(x[k][j]) !== JSON.stringify(y[k]?.[j])) out.push(`${k}.${j}: ${JSON.stringify(x[k][j])} → ${JSON.stringify(y[k]?.[j])}`);
      }
    } else out.push(`${k}: ${JSON.stringify(x[k])} → ${JSON.stringify(y[k])}`);
  }
  return out.slice(0, 8).join('; ');
}

console.log(`\n${failures === 0 ? 'playthrough e2e passed' : `playthrough e2e: ${failures} failure(s)`} (${mins(Date.now() - t0)})`);
process.exit(failures === 0 ? 0 : 1);
