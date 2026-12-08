/**
 * Bellmere, "The Silent Bell": one pad-only run of the whole questline (plan WS-C2, task C2.3).
 * Boots its own Vite server and installs the simulated pad before navigation. Every talk, accept,
 * interaction and swing is a pad press. The QA cheats are the debug teleport, healing, and (for the
 * three bosses and the dodge lesson) setting the boss to one hit from death and the dodge count:
 * the fights themselves are not what this run proves, the quest wiring is.
 *
 * In order: Gilda -> The Silent Bell, Pip -> Sticky Feathers (the Matriarch's Bell Clapper), Wren ->
 * What the Tide Brought (three crates, then Tolly), Tolly -> Recasting (rubble, bellows, mould),
 * Gilda -> Ring It True (new bell, the Hush Queen's Silver Wing, the true ring), then the Verse of
 * Bells reading, and the two side quests (Pip's Purse, The Keep's Watch). Checks the final rewards
 * and the flag `verse.bells`.
 *
 *   node tests/e2e/bellmere.mjs [--shots dir]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({ server: { port: 5199, strictPort: false, hmr: false }, logLevel: 'error' });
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
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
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

const quest = (id) => page.evaluate((q) => window.__qa.app.sim.playerEntity(0).progress.quests[q] ?? null, id);
const status = async (id) => (await quest(id))?.status ?? 'none';
const flag = (name) => page.evaluate((f) => window.__qa.app.sim.view().world.flags[f] ?? 0, name);
const has = (item) => page.evaluate((i) => window.__qa.app.sim.playerEntity(0).progress.inventory[i] ?? 0, item);
const talking = () => page.evaluate(() => !!window.__qa.app.sim.playerEntity(0).progress.dialogue);

/** Put the player on the ground at (x, z), healed and facing `yaw`. A debug cheat. */
async function teleport(x, z, yaw = 0) {
  await page.evaluate(([a, b, y]) => {
    const p = window.__qa.app.sim.playerEntity(0);
    p.vitals.hp = p.vitals.hpMax;
    window.__qa.teleport(a, b);
    p.tf.yaw = p.tf.prevYaw = y;
  }, [x, z, yaw]);
  await frames(2);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 90000, polling: 'raf' });
  await frames(10);
}

/** Stand 1.6 m south of a placed thing, facing it (north is +z, yaw 0). */
async function standAt(id) {
  const at = await page.evaluate((n) => window.__qa.app.sim.view().locate(n), id);
  if (!at) throw new Error(`nothing is placed as ${id}`);
  await teleport(at.x, at.z - 1.6, 0);
  return at;
}

/** Walk up to an NPC, press Y, and press A through the whole talk (A takes the first choice, the accept). */
async function talk(id) {
  await standAt(id);
  await press('y');
  for (let i = 0; i < 40 && (await talking()); i++) await press('a');
  await frames(10);
  check(!(await talking()), `talked to ${id} to the end`);
}

/** Walk up to an object or crate and press Y. */
async function use(id) {
  await standAt(id);
  const target = await page.evaluate(() => window.__qa.app.sim.view().interactTarget(0));
  check(target?.id === id, `${id} is the interact target`, JSON.stringify(target));
  await press('y');
  await frames(12);
}

/** Enter a trigger volume by standing in its middle. */
async function reach(id) {
  const at = await page.evaluate((n) => window.__qa.app.sim.view().locate(n), id);
  await teleport(at.x, at.z, 0);
  await frames(10);
}

/**
 * Fell a boss for its drop: stand in front of it with it one hit from death, swing the staff (X),
 * and walk over what it drops. The rest of its camp is sent away, so the swing is the only fight.
 */
async function fell(def, item) {
  for (let tries = 0; tries < 12 && (await has(item)) === 0; tries++) {
    const boss = await page.evaluate((d) => {
      const e = window.__qa.app.sim.entities.find((x) => x.brain?.def === d && x.combat?.action?.kind !== 'dead');
      if (!e) return null;
      for (const o of window.__qa.app.sim.entities) if (o.brain && o !== e && Math.hypot(o.tf.pos.x - e.tf.pos.x, o.tf.pos.z - e.tf.pos.z) < 30) o.vitals.hp = 0;
      e.vitals.hp = 1;
      return { x: e.tf.pos.x, z: e.tf.pos.z };
    }, def);
    if (!boss) { await frames(30); continue; }
    await teleport(boss.x, boss.z - 2.2, 0);
    for (let i = 0; i < 6; i++) await press('x');
    await frames(20);
    // The drops fall around where it stood.
    await teleport(boss.x + 0.3, boss.z + 0.2, 0);
    await frames(20);
  }
  check((await has(item)) > 0, `${def} dropped ${item}`);
}

try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  await frames(30);

  // 1. The Silent Bell.
  await talk('mayor_gilda');
  check((await status('q_bellmere_silent_bell')) === 'active', 'Gilda gives The Silent Bell');
  await reach('bell_clock_tower');
  await use('bell_frame');
  await talk('pip');
  check((await status('q_bellmere_silent_bell')) === 'complete', 'the birds with pockets finish The Silent Bell');
  check((await status('q_bellmere_sticky_feathers')) === 'active', 'Pip hands on Sticky Feathers in the same talk');

  // 2. Sticky Feathers.
  await reach('bell_market_rooftops');
  await fell('jay_matriarch', 'itm_bell_clapper');
  await talk('pip');
  check((await status('q_bellmere_sticky_feathers')) === 'complete', 'the clapper back with Pip finishes Sticky Feathers');

  // 3. What the Tide Brought.
  await talk('wren');
  check((await status('q_bellmere_tide')) === 'active', 'Wren gives What the Tide Brought');
  for (const n of [1, 2, 3]) await use(`sunken_crate_${n}`);
  check((await has('itm_bell_bronze')) === 3, 'three pieces of Bell Bronze');
  await talk('old_tolly');
  check((await status('q_bellmere_tide')) === 'complete', 'the bronze to Tolly finishes the tide quest');
  check((await status('q_bellmere_recasting')) === 'active', 'Tolly hands on Recasting in the same talk');

  // 4. Recasting, in order.
  await use('rubble_pile');
  check((await has('itm_cobble_heart')) === 1, 'the rubble holds a Cobble Heart');
  await use('foundry_bellows');
  await use('casting_mould');
  check((await status('q_bellmere_recasting')) === 'complete', 'the mould finishes Recasting');

  // 5. Ring It True.
  await talk('mayor_gilda');
  check((await status('q_bellmere_ring_true')) === 'active', 'Gilda gives Ring It True');
  await use('great_bell_new');
  await reach('bell_hush_lair');
  await fell('hush_queen', 'itm_silver_wing');
  await use('great_bell_true');
  check((await status('q_bellmere_ring_true')) === 'complete', 'the true ring finishes Ring It True');
  check((await has('itm_verse_of_bells')) === 1, 'the Verse of Bells rubbing is in the bags');
  check((await has('itm_tollys_tuning_fork')) === 1, "Tolly's Tuning Fork is in the bags");
  check((await flag('verse.bells')) === 1, 'the flag verse.bells is set by the quest');
  await shot('ring-true');
  await talk('mayor_gilda');
  check((await flag('dialogue.bellmere.verse_read')) === 1, 'Gilda read the verse once (her one-time reading is marked)');

  // Side: Pip's Purse.
  await talk('pip');
  check((await status('q_bellmere_pips_purse')) === 'active', 'Pip asks for his purse');
  await use('jay_nest');
  check((await status('q_bellmere_pips_purse')) === 'complete', "the nest holds Pip's Purse");
  check((await has('itm_pips_rooftop_map')) === 1, "Pip's Rooftop Map is the reward");

  // Side: The Keep's Watch. The dodge count is a QA cheat (five perfect dodges by pad is a skill test).
  await talk('sergeant_brass');
  check((await status('q_bellmere_keeps_watch')) === 'active', 'Brass teaches the lesson');
  await page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.quests.q_bellmere_keeps_watch.progress[0] = 5; });
  await frames(10);
  check((await quest('q_bellmere_keeps_watch'))?.step === 1, 'five dodges move the lesson on to Old Mortar');
  await reach('bell_old_mortar');
  await fell('old_mortar', 'itm_mortars_keystone');
  await talk('sergeant_brass');
  check((await status('q_bellmere_keeps_watch')) === 'complete', 'the Keystone to Brass finishes The Keep\'s Watch');
  check((await has('itm_keep_guard_robe')) === 1, 'the Keep Guard Robe is the reward');

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('bellmere-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `bellmere: ${failures} failure(s)` : 'bellmere: all checks passed');
process.exit(failures ? 1 : 0);
