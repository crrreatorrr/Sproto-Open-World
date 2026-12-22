/**
 * The Frostspine, "The Lost Climbers": one pad-only run of all seven quests, in story order, with the
 * debug teleport standing in for the walk (the QA cheat the other e2e scripts use). Boots its own Vite
 * server, installs the simulated pad before navigation, and asserts:
 *
 *   1. Up the Frost Trail: Hollis, the meadow, Tarnhollow, Marrow.
 *   2. Tracks in the Snow: the three packs (the journal is in the last), then Marrow.
 *   3. The Watch Fire: Flint, the firewood cache, the signal fire.
 *   4. Voices on the Ridge: the Eyrie wakes the Choir Wraith; its drop is the locket; Juno.
 *   5. The Frozen Song: the saddle wakes Old Hoarfrost; its drop is the heart; the singing ice; Juno.
 *      The quest's own completion sets `verse.frost`, and the reward is Juno's Crampons.
 *   6. Firewood for Tarnhollow (five woodpiles, then Cook Pottage: the stew) and Hollis's Old Route
 *      (four cairns, then the cache).
 *
 * Every press is a pad press. The two cheats beyond teleport: god mode, so the camps cannot stop a
 * run that is not about fighting, and the bosses' health set to 1, so the fight is one Light attack.
 *
 *   node tests/e2e/frostspine.mjs [--shots dir]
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
const state = () => page.evaluate(() => window.__qa.state());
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

const progress = () => page.evaluate(() => {
  const p = window.__qa.app.sim.playerEntity(0).progress;
  return { quests: JSON.parse(JSON.stringify(p.quests)), inventory: { ...p.inventory }, dialogue: !!p.dialogue, flags: { ...window.__qa.app.sim.world.flags }, god: !!p.god };
});
const questOf = async (id) => (await progress()).quests[id];
const has = async (item) => ((await progress()).inventory[item] ?? 0) >= 1;
const where = (id) => page.evaluate((name) => { const at = window.__qa.app.sim.locate(name); return at ? { x: at.x, z: at.z } : null; }, id);

/** Put the player on the ground at (x, z), facing east, and wait for the ground to be there. */
async function teleport(x, z) {
  await page.evaluate(([a, b]) => {
    window.__qa.teleport(a, b);
    const p = window.__qa.app.sim.playerEntity(0);
    p.tf.yaw = p.tf.prevYaw = Math.PI / 2;
    p.progress.god = true;
  }, [x, z]);
  await frames(2);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 120000, polling: 'raf' });
  await frames(12);
}

/** Press A until the talk closes, however many presses its lines take (QA E2E-01); one that never does is an error. */
async function talkToTheEnd() {
  const giveUp = Date.now() + 120000;
  while ((await progress()).dialogue) {
    if (Date.now() > giveUp) throw new Error('the talk never closed');
    await press('a');
  }
}
/** Press A until the talk is over (the first choice is always the one that takes the quest). */
async function finishTalk() {
  await talkToTheEnd();
  await frames(6);
}

/** Stand 1.5 m west of an NPC, face it, press Y and talk it through. */
async function talkTo(npc) {
  const at = await where(npc);
  if (!at) throw new Error(`${npc} is not placed`);
  await teleport(at.x - 1.5, at.z);
  let s = await state();
  for (let i = 0; i < 6 && s.interact?.id !== npc; i++) { await frames(10); s = await state(); }
  check(s.interact?.id === npc, `${npc} offers a talk`, JSON.stringify(s.interact));
  await press('y');
  await finishTalk();
}

/** Stand 1.5 m west of an object and press Y on it. */
async function useObject(id) {
  const at = await where(id);
  if (!at) throw new Error(`${id} is not placed`);
  await teleport(at.x - 1.5, at.z);
  let s = await state();
  for (let i = 0; i < 6 && s.interact?.id !== id; i++) { await frames(10); s = await state(); }
  check(s.interact?.id === id, `${id} offers itself`, JSON.stringify(s.interact));
  await press('y');
  await frames(8);
}

/** Fell a camp-elite boss: its health at 1, one Light attack, then walk over what it drops. */
async function fellBoss(def, item) {
  const info = () => page.evaluate((d) => {
    const e = window.__qa.app.sim.entities.find((x) => x.brain?.def === d);
    return e ? { x: e.tf.pos.x, z: e.tf.pos.z, hp: e.vitals.hp } : null;
  }, def);
  let b = await info();
  if (!b) throw new Error(`${def} is not in the world`);
  // Felled: the entity is gone, or its health is spent (it is a camp member, not a unique).
  const felled = async () => { const i = await info(); return !i || i.hp <= 0; };
  for (let i = 0; i < 40 && !(await felled()); i++) {
    b = (await info()) ?? b;
    await teleport(b.x - 2, b.z);
    await page.evaluate((d) => {
      const e = window.__qa.app.sim.entities.find((x) => x.brain?.def === d);
      if (e) e.vitals.hp = 1;
    }, def);
    await press('rb');
    await frames(20);
  }
  check(await felled(), `${def} is felled`);
  for (let i = 0; i < 12 && !(await has(item)); i++) {
    await teleport(b.x + (i % 3) - 1, b.z + (i % 2));
    await frames(20);
  }
  check(await has(item), `its drop is ${item}`);
}

async function leaveTitle() {
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  // The packs load after Play in their own chunk (src/app/expansion.ts); the Frostspine joins the world then.
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await frames(20);
}

const stepOf = async (id) => (await questOf(id))?.step;
const done = async (id) => (await questOf(id))?.status === 'complete';

try {
  await page.goto(server.resolvedUrls.local[0]);
  await leaveTitle();

  // 1. Up the Frost Trail
  console.log('Up the Frost Trail');
  await talkTo('guide_hollis');
  check((await questOf('q_frost_up_the_trail'))?.status === 'active', 'Hollis gives the quest');
  await teleport(330, 1735);
  check(await stepOf('q_frost_up_the_trail') === 1, 'the Lowpine Meadow is reached');
  await teleport(392, 1932);
  check(await stepOf('q_frost_up_the_trail') === 2, 'Tarnhollow is reached');
  await talkTo('innkeeper_marrow');
  check(await done('q_frost_up_the_trail'), 'Marrow closes the quest');
  check((await questOf('q_frost_tracks_in_snow'))?.status === 'active', 'and offers the next');
  await shot('01-tarnhollow');

  // 2. Tracks in the Snow
  console.log('Tracks in the Snow');
  for (const id of ['prop_abandoned_pack_1', 'prop_abandoned_pack_2', 'chest_junos_pack']) await useObject(id);
  check(await has('itm_junos_journal'), "the last pack holds Juno's Journal");
  check(await stepOf('q_frost_tracks_in_snow') === 1, 'the packs are searched');
  await talkTo('innkeeper_marrow');
  check(await done('q_frost_tracks_in_snow'), 'Marrow reads the journal');

  // 3. The Watch Fire
  console.log('The Watch Fire');
  await talkTo('old_flint');
  check((await questOf('q_frost_watch_fire'))?.status === 'active', 'Flint gives the quest');
  await useObject('prop_firewood_cache');
  await useObject('bld_signal_fire');
  check(await done('q_frost_watch_fire'), 'the signal fire is lit');
  await shot('03-watch-fire');

  // 4. Voices on the Ridge
  console.log('Voices on the Ridge');
  await talkTo('old_flint');
  check((await questOf('q_frost_voices_on_ridge'))?.status === 'active', 'Flint sends you to the Eyrie');
  await teleport(326, 2246);
  check(await stepOf('q_frost_voices_on_ridge') === 1, 'the Eyrie is reached');
  await fellBoss('choir_wraith', 'itm_frozen_locket');
  await shot('04-choir');
  await talkTo('climber_juno');
  check(await done('q_frost_voices_on_ridge'), 'Juno has her locket');

  // 5. The Frozen Song
  console.log('The Frozen Song');
  check((await questOf('q_frost_the_frozen_song'))?.status === 'active', 'Juno gives the next quest');
  await teleport(426, 2408);
  check(await stepOf('q_frost_the_frozen_song') === 1, 'the gorge saddle is reached');
  await fellBoss('old_hoarfrost', 'itm_heart_of_hoarfrost');
  await shot('05-hoarfrost');
  await useObject('bld_singing_ice');
  check(await has('itm_verse_of_frost'), 'the singing ice gives the Verse of Frost');
  check((await progress()).flags['verse.frost'] === undefined, 'the verse flag waits for Juno');
  await talkTo('climber_juno');
  const end = await progress();
  check(await done('q_frost_the_frozen_song'), 'The Frozen Song is complete');
  check(end.flags['verse.frost'] === 1, 'the quest sets verse.frost');
  check((end.inventory.itm_junos_crampons ?? 0) >= 1, "the reward is Juno's Crampons");
  await shot('05-verse');

  // 6. The side quests
  console.log("Firewood for Tarnhollow, Hollis's Old Route");
  await talkTo('cook_pottage');
  check((await questOf('q_frost_firewood'))?.status === 'active', 'Pottage gives the quest');
  for (let i = 1; i <= 5; i++) await useObject(`prop_woodpile_${i}`);
  check(await stepOf('q_frost_firewood') === 1, 'five woodpiles are gathered');
  await talkTo('cook_pottage');
  check(await done('q_frost_firewood'), 'Pottage makes the stew');
  check(await has('itm_tarnhollow_stew'), 'the reward is Tarnhollow stew');

  await talkTo('guide_hollis');
  check((await questOf('q_frost_hollis_route'))?.status === 'active', 'Hollis gives her old route');
  const cairns = [[236, 2300], [150, 2380], [300, 2470], [560, 2450]];
  for (const [x, z] of cairns) await teleport(x, z);
  check(await stepOf('q_frost_hollis_route') === 1, 'four cairns are checked');
  await useObject('prop_cairn_cache');
  check(await done('q_frost_hollis_route'), 'the cache closes the route');
  check((await progress()).flags['frost.cairns.pinned'] === 1, 'the cairns are marked');
  await shot('06-route');

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('frostspine-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures === 0 ? 'frostspine e2e passed' : `frostspine e2e: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
