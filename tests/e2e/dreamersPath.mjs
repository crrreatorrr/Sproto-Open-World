/**
 * Act One, The Dreamer's Path: one pad-only run of all five quests, in story order, with the debug
 * teleport standing in for the walk (the QA cheat the other e2e scripts use). Boots its own Vite
 * server, installs the simulated pad before navigation, and asserts:
 *
 *   1. Restless Nights: Elder Pepe, Granny Nod, the basket, the nest and Tansy's thread, Granny again.
 *      The reward is the Dreamcatcher.
 *   2. The First Dream: Sleep at the Shrine of First Light (the shrine menu, by pad), read the dream
 *      signpost twice, look at the three dream signs, open the page's chest, wake, Granny.
 *   3. Holding On: Sleep at the Watchtower Shrine, hold the three anchors, fell the Great Fadeling for
 *      its Lucid Shard, the Voice in the Dream. The reward: dreams hold 130 lucidity.
 *   4. Beyond the Plane: wake and sleep again, the top of the dream stairs (the Sky Tear), the
 *      Star-Seed's chest, wake, Granny.
 *   5. The Deep Door: Collector Pepe, the Echo Pit, the Dreamer's Cache (the Dream Incense), Sleep at
 *      the Echo Pit shrine, open the Dreamgate in the dream (act1.done), wake, and step through the
 *      waking Dreamgate to the Waking Glade.
 *
 * Every press is a pad press. The cheats beyond teleport: the save starts past Wake Up, Sproto and
 * Pest Control at level 5; god mode, so the Fadelings and the grubs cannot stop a run that is not about fighting;
 * lucidity topped up after each teleport, as the walks it stands in for would be short; the Great
 * Fadeling's health set to 1, so the fight is one Light attack; and the stairs' top is a teleport.
 *
 *   node tests/e2e/dreamersPath.mjs [--shots dir]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({ server: { port: 5203, strictPort: false, hmr: false }, logLevel: 'error' });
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
  const sim = window.__qa.app.sim;
  const p = sim.playerEntity(0).progress;
  return { quests: JSON.parse(JSON.stringify(p.quests)), inventory: { ...p.inventory }, dialogue: !!p.dialogue, flags: { ...sim.world.flags }, dreaming: sim.view().dreaming, lucidity: sim.view().lucidity };
});
const questOf = async (id) => (await progress()).quests[id];
const stepOf = async (id) => (await questOf(id))?.step;
const active = async (id) => (await questOf(id))?.status === 'active';
const done = async (id) => (await questOf(id))?.status === 'complete';
const has = async (item) => ((await progress()).inventory[item] ?? 0) >= 1;
const where = (id) => page.evaluate((name) => { const at = window.__qa.app.sim.locate(name); return at ? { x: at.x, z: at.z } : null; }, id);

/** Put the player on the ground at (x, z), facing east, and wait for the ground to be there. A dream's lucidity is topped up. */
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
  await page.evaluate(() => {
    const p = window.__qa.app.sim.playerEntity(0);
    if (p.dream) p.dream.lucidity = Math.max(p.dream.lucidity, 100);
  });
}

/** Press A until the talk closes, however many presses its lines take (QA E2E-01); one that never does is an error. */
async function talkToTheEnd() {
  const giveUp = Date.now() + 120000;
  while ((await progress()).dialogue) {
    if (Date.now() > giveUp) throw new Error('the talk never closed');
    await press('a');
  }
}
/** Press A until the talk is over (the first choice is always the one that goes on). */
async function finishTalk() {
  await talkToTheEnd();
  await frames(6);
}

/** Stand 1.5 m west of a placed thing, wait until it is the interact target, and press Y. */
async function pressY(id) {
  const at = await where(id);
  if (!at) throw new Error(`${id} is not placed`);
  let s = null;
  for (let tries = 0; tries < 3 && s?.interact?.id !== id; tries++) {
    await teleport(at.x - 1.5, at.z);
    s = await state();
    for (let i = 0; i < 6 && s.interact?.id !== id; i++) { await frames(10); s = await state(); }
  }
  check(s.interact?.id === id, `${id} offers itself`, JSON.stringify(s.interact));
  await press('y');
  await frames(8);
}

/** Talk to a character (or a reality-check object) and talk it through. */
async function talkTo(id) {
  await pressY(id);
  await finishTalk();
}

/** Talk to `npc` until `quest` is active (an earlier offer of theirs may come first). */
async function takeQuest(npc, quest) {
  for (let i = 0; i < 3 && !(await active(quest)); i++) await talkTo(npc);
  check(await active(quest), `${npc} gives ${quest}`);
}

/** Y at a shrine, then the pad onto `choice` (Sleep or Wake) and A. */
async function atShrine(id, choice) {
  await pressY(id);
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-shrine', null, { timeout: 20000 });
  for (let i = 0; i < 8 && (await state()).focused !== choice; i++) await press('down');
  check((await state()).focused === choice, `the pad reaches ${choice} at ${id}`, (await state()).focused);
  await press('a');
  const dreaming = choice === 'Sleep';
  await page.waitForFunction((want) => window.__qa.app.sim.view().dreaming === want && window.__qa.state().state === 'playing', dreaming, { timeout: 30000 });
  await frames(10);
}

/** Fell a boss: its health at 1, one Light attack, then walk over what it drops. */
async function fellBoss(def, item) {
  const info = () => page.evaluate((d) => {
    const e = window.__qa.app.sim.entities.find((x) => x.brain?.def === d);
    return e ? { x: e.tf.pos.x, z: e.tf.pos.z, hp: e.vitals.hp } : null;
  }, def);
  let b = await info();
  if (!b) throw new Error(`${def} is not in the world`);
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
  // The packs load after Play in their own chunk (src/app/expansion.ts); Act One joins the world then.
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await frames(20);
}

try {
  await page.goto(server.resolvedUrls.local[0]);
  await leaveTitle();
  // A save past Wake Up, Sproto, at level 5 (Act One's door).
  await page.evaluate(() => {
    const p = window.__qa.app.sim.playerEntity(0).progress;
    p.quests.q_wake_up = { status: 'complete', step: 5, progress: [] };
    p.quests.q_pest_control = { status: 'complete', step: 3, progress: [] };
    window.__qa.app.sim.world.flags['dialogue.q_wake_up.after'] = 1;
    p.level = 5;
  });

  // 1. Restless Nights
  console.log('Restless Nights');
  await takeQuest('elder_pepe', 'q_restless_nights');
  if ((await stepOf('q_restless_nights')) === 0) await talkTo('elder_pepe');
  check(await stepOf('q_restless_nights') === 1, 'the Elder sends you to Granny Nod');
  await talkTo('granny_nod');
  check(await stepOf('q_restless_nights') === 2, 'Granny Nod names the three parts');
  await pressY('prop_willow_basket');
  check(await has('itm_willow_hoop'), 'the old basket holds the willow hoop');
  await pressY('prop_sky_nest');
  check(await has('itm_sky_feather'), 'the beacon nest holds the sky feather');
  await talkTo('weaver_tansy');
  check(await has('itm_moon_thread'), 'Tansy gives the moon thread');
  check(await stepOf('q_restless_nights') === 3, 'the three parts are gathered');
  await talkTo('granny_nod');
  check(await done('q_restless_nights'), 'Granny Nod makes the Dreamcatcher');
  check(await has('dreamcatcher'), 'the reward is the Dreamcatcher');
  await shot('01-dreamcatcher');

  // 2. The First Dream
  console.log('The First Dream');
  await takeQuest('granny_nod', 'q_first_dream');
  await atShrine('shrine_first_light', 'Sleep');
  check((await progress()).dreaming, 'asleep at the Shrine of First Light');
  check(await stepOf('q_first_dream') === 1, 'sleeping there is the first step');
  await talkTo('prop_signpost_dream');
  check(await stepOf('q_first_dream') === 2, 'the signpost, read twice, will not keep still');
  for (const sign of ['prop_upside_tree', 'prop_uphill_river', 'prop_moon_low']) await pressY(sign);
  check(await stepOf('q_first_dream') === 3, 'the three dream signs are seen');
  await shot('02-low-moon');
  await pressY('chest_dream_page');
  check(await has('itm_dream_journal_page'), 'the page lies under the moon');
  await atShrine('shrine_first_light', 'Wake');
  check(!(await progress()).dreaming, 'awake again');
  await talkTo('granny_nod');
  check(await done('q_first_dream'), 'Granny Nod hears what you saw');

  // 3. Holding On
  console.log('Holding On');
  await takeQuest('granny_nod', 'q_holding_on');
  await atShrine('shrine_watchtower', 'Sleep');
  check(await stepOf('q_holding_on') === 1, 'asleep at the Watchtower Shrine');
  for (const anchor of ['dream_anchor_1', 'dream_anchor_2', 'dream_anchor_3']) await pressY(anchor);
  check(await stepOf('q_holding_on') === 2, 'the three anchors are held');
  await fellBoss('great_fadeling', 'itm_lucid_shard');
  check(await stepOf('q_holding_on') === 3, 'the Lucid Shard is taken');
  await shot('03-shard');
  await talkTo('voice_in_dream');
  check(await done('q_holding_on'), 'the Voice in the Dream speaks');
  check((await progress()).flags['dream.lucid_plus30'] === 1, 'dreams now hold 130 lucidity');

  // 4. Beyond the Plane
  console.log('Beyond the Plane');
  if (!(await active('q_beyond_the_plane'))) await takeQuest('voice_in_dream', 'q_beyond_the_plane');
  check(await active('q_beyond_the_plane'), 'the Voice sends you up the stairs');
  await atShrine('shrine_watchtower', 'Wake');
  await atShrine('shrine_watchtower', 'Sleep');
  check((await progress()).lucidity > 100, 'a dream starts above 100 now', (await progress()).lucidity.toFixed(1));
  check(await stepOf('q_beyond_the_plane') === 1, 'asleep at the Watchtower Shrine again');
  // The stairs' top (a teleport; the QA teleport sets you on the terrain, not on the stairs).
  await page.evaluate(() => {
    const sim = window.__qa.app.sim;
    const hit = sim.view().raycast({ x: 244, y: 60, z: 255 }, { x: 0, y: -1, z: 0 }, 60);
    sim.teleportPlayer(0, { x: 244, y: hit.point.y + 0.05, z: 255 });
  });
  await frames(30);
  check(await stepOf('q_beyond_the_plane') === 2, 'the top of the dream stairs is the Sky Tear');
  await shot('04-sky-tear');
  await pressY('chest_star_seed');
  check(await has('itm_star_seed'), "the Star-Seed sits at the rift's edge");
  await atShrine('shrine_watchtower', 'Wake');
  await talkTo('granny_nod');
  check(await done('q_beyond_the_plane'), 'Granny Nod hears about the other world');

  // 5. The Deep Door
  console.log('The Deep Door');
  await takeQuest('collector_pepe', 'q_deep_door');
  if ((await stepOf('q_deep_door')) === 0) await talkTo('collector_pepe');
  check(await stepOf('q_deep_door') === 1, 'Collector Pepe marks the Echo Pit');
  await teleport(4244, 256);
  check(await stepOf('q_deep_door') === 2, 'the Echo Pit is reached');
  await pressY('chest_dreamers_cache');
  check(await has('itm_dream_incense'), "the Dreamer's Cache holds the Dream Incense");
  await shot('05-echo-pit');
  await atShrine('shrine_echo_pit', 'Sleep');
  check(await stepOf('q_deep_door') === 4, 'the incense lets you dream below ground');
  check((await progress()).flags['act1.done'] === undefined, 'the Dreamgate is still shut');
  await pressY('bld_dreamgate');
  check((await progress()).flags['act1.done'] === 1, 'opening it in the dream opens the waking one');
  await shot('05-dreamgate');
  await atShrine('shrine_echo_pit', 'Wake');
  await pressY('pacha_dreamgate');
  await page.waitForFunction(() => {
    const q = window.__qa.state();
    return q.state === 'playing' && !q.groundWait && !q.waitingForGround && (q.player?.pos?.x ?? 0) > 5000;
  }, null, { timeout: 120000, polling: 'raf' });
  await frames(30);
  check(await done('q_deep_door'), 'The Deep Door is complete at the Waking Glade');
  const end = await progress();
  check(end.flags['act1.done'] === 1, 'Act One is done');
  check((await state()).player.pos.x > 5000, 'through the Dreamgate into Pacha', JSON.stringify((await state()).player.pos));
  await shot('05-glade');

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('dreamersPath-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures === 0 ? 'dreamersPath e2e passed' : `dreamersPath e2e: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
