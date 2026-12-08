/**
 * A Campaign Dungeon is played by your own character, and its clear comes home (QA OW-001). Boots
 * its own Vite server, installs the simulated pad before navigation, and asserts, in order:
 *
 *   1. A level-6 Wizard with 900 Sprouts, last rested at the Shrine of First Light, presses Y on
 *      the L01 portal: the page goes to `?dungeon=L01`.
 *   2. The dungeon's title offers Continue, and Continue starts L01 with that character (level 6,
 *      900 Sprouts) at the dungeon's entrance.
 *   3. Every encounter cleared and the player on the exit: the page goes back to the overworld
 *      (no `dungeon=`), and the save holds the clear, Slide, the reward and the overworld shrine.
 *   4. Continue there wakes at the Shrine of First Light with Slide unlocked.
 *   5. Quit to title from inside a dungeon goes back to the overworld's title, which offers Continue.
 *
 * Teleport and the kills are QA cheats (the squads are killed through the sim, as the unit tests
 * do). Every menu step is a pad press.
 *
 *   node tests/e2e/dungeon.mjs [--shots dir]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({ server: { port: 5194, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

function padInit() {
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

const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(padInit);

const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const state = () => page.evaluate(() => window.__qa.state());
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const progress = () => page.evaluate(() => {
  const p = window.__qa.app.sim.playerEntity(0).progress;
  return { level: p.level, sprouts: p.sprouts, class: p.class ?? 'wizard', lastShrine: p.lastShrine, slide: !!p.abilities?.slide };
});
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('sow.save') ?? 'null'));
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

const playing = () => page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });

/** Title → playing. `down` wakes the pad (that press is swallowed); A confirms the focused row. */
async function leaveTitle(which) {
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  const s = await state();
  check(s.focused === which, `the title offers ${which}`, JSON.stringify(s.focused));
  if (s.focused !== which) return false;
  await press('a');
  if (which !== 'Continue') {
    await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
    await press('a');
    await press('a'); // Begin adventure with the selected class.
  }
  await playing();
  await frames(12);
  return true;
}

/** Put the player on the overworld ground at (x, z), facing (fx, fz). A debug cheat. */
async function teleport(x, z, fx, fz) {
  await page.evaluate(([a, b]) => window.__qa.teleport(a, b), [x, z]);
  await frames(2);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 90000, polling: 'raf' });
  await page.evaluate(([a, b]) => {
    const e = window.__qa.app.sim.playerEntity(0);
    e.tf.yaw = e.tf.prevYaw = Math.atan2(a - e.tf.pos.x, b - e.tf.pos.z);
  }, [fx, fz]);
  await frames(8);
}

/** Use the L01 portal: from each side in turn until Y takes the page into the dungeon. */
async function usePortal() {
  const at = await page.evaluate(() => window.__qa.app.sim.locate('portal_l01_sproto_landing'));
  check(!!at, 'the L01 portal is in the world');
  for (const [dx, dz] of [[0, -1.8], [1.8, 0], [0, 1.8], [-1.8, 0]]) {
    await teleport(at.x + dx, at.z + dz, at.x, at.z);
    const nav = page.waitForURL(/dungeon=L01/, { timeout: 8000 }).then(() => true).catch(() => false);
    await press('y').catch(() => {}); // the page may go mid-press
    if (await nav) return true;
  }
  return false;
}

/** Clear every encounter of the dungeon in play (the squads die through the sim), then stand on its exit. */
async function clearDungeon() {
  await page.evaluate(async () => {
    const { getDungeon } = await import('/src/content/dungeons/catalog.ts');
    const { kill } = await import('/src/sim/combat/hits.ts');
    const sim = window.__qa.app.sim;
    const def = getDungeon(sim.dungeon.dungeonId);
    const p = sim.playerEntity(0);
    const ticks = (n) => new Promise((r) => { const t = sim.now + n; const f = () => (sim.now >= t ? r() : requestAnimationFrame(f)); f(); });
    const ctx = () => ({ now: sim.now, entities: sim.entities, get: (id) => sim.get(id), events: [], motion: new Map(), frozen: new Set() });
    for (const enc of def.encounters) {
      sim.teleportPlayer(0, { x: enc.triggerPos[0], y: enc.triggerPos[1] + 0.1, z: enc.triggerPos[2] });
      await ticks(5);
      for (const e of sim.entities.filter((x) => (x.kind === 'enemy' || x.kind === 'boss') && x.combat?.action?.kind !== 'dead')) kill(ctx(), e, p);
      p.vitals.hp = p.vitals.hpMax;
      await ticks(150);
    }
    sim.teleportPlayer(0, { x: def.exit[0], y: def.exit[1] + 0.1, z: def.exit[2] });
  });
}

try {
  const base = server.resolvedUrls.local[0];
  await page.goto(base);
  await leaveTitle('Play');

  // 1. A character worth carrying, then the portal.
  await page.evaluate(() => {
    const p = window.__qa.app.sim.playerEntity(0).progress;
    p.level = 6;
    p.sprouts = 900;
    p.lastShrine = 'shrine_first_light';
  });
  const went = await usePortal();
  check(went, 'Y on the L01 portal goes to ?dungeon=L01', page.url());
  if (!went) throw new Error('no portal');

  // 2. The dungeon is played by that character.
  await page.waitForLoadState('domcontentloaded');
  if (await leaveTitle('Continue')) {
    const inside = await progress();
    const s = await state();
    check(s.mode === 'dungeon', 'the dungeon is in play', s.mode);
    check(inside.level === 6 && inside.sprouts === 900 && inside.class === 'wizard', 'the saved character arrives in the dungeon', JSON.stringify(inside));
    await shot('01-in-dungeon');

    // 3. Clear it and stand on the exit: back to the overworld, saved.
    const back = page.waitForURL((u) => !u.searchParams.has('dungeon'), { timeout: 30000 }).then(() => true).catch(() => false);
    await clearDungeon();
    check(await back, 'standing on the exit after the clear goes back to the overworld', page.url());
    await page.waitForLoadState('domcontentloaded');
    const sv = await saved();
    check(sv?.player?.dungeonProgress?.L01?.cleared === true, 'the save holds the clear');
    check(sv?.player?.abilities?.slide === true, 'the save holds Slide');
    check((sv?.player?.sprouts ?? 0) > 900, 'the save holds the reward Sprouts', String(sv?.player?.sprouts));
    check(sv?.player?.lastShrine === 'shrine_first_light', 'the save wakes at the overworld shrine', String(sv?.player?.lastShrine));

    // 4. Continue in the overworld.
    if (await leaveTitle('Continue')) {
      const home = await progress();
      const s2 = await state();
      check(s2.mode === 'world', 'Continue plays the overworld', s2.mode);
      check(home.slide && home.level >= 6 && home.class === 'wizard', 'the overworld character has Slide and its level', JSON.stringify(home));
      const shrine = await page.evaluate(() => window.__qa.app.sim.locate('shrine_first_light'));
      const pos = s2.player?.pos;
      check(!!pos && Math.hypot(pos.x - shrine.x, pos.z - shrine.z) < 4, 'it wakes at the Shrine of First Light', pos ? `${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}` : 'no pos');
    }
  }

  // 5. Quit to title from inside a dungeon.
  await page.goto(`${base}?dungeon=L02`);
  if (await leaveTitle('Continue')) {
    await press('start');
    await frames(6);
    const s = await state();
    check(s.screen === 'screen-pause', 'Start pauses in the dungeon', s.screen);
    const left = page.waitForURL((u) => !u.searchParams.has('dungeon'), { timeout: 30000 }).then(() => true).catch(() => false);
    // Pause: Resume, Journal, Settings, Quit to title, Return to Hub.
    const rows = await page.evaluate(() => [...document.querySelectorAll('#screen-pause button')].map((b) => b.textContent));
    const quit = rows.indexOf('Quit to title');
    for (let i = 0; i < quit; i++) await press('down');
    const focused = (await state()).focused;
    check(focused === 'Quit to title', 'the pad reaches Quit to title', JSON.stringify(focused));
    await press('a').catch(() => {});
    check(await left, 'Quit to title leaves the dungeon for the overworld page', page.url());
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
    await press('down');
    check((await state()).focused === 'Continue', 'the overworld title offers Continue');
  }
} catch (err) {
  failures++;
  console.log(`  FAIL ${String(err).slice(0, 400)}`);
}

check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
await browser.close();
await server.close();
console.log(failures ? `dungeon e2e: ${failures} failed` : 'dungeon e2e: all passed');
process.exit(failures ? 1 : 0);
