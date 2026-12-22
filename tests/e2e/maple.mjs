/**
 * The Maple Terraces, "Lanterns of the Long Night": one pad-only run of the whole questline. Boots its
 * own Vite server, installs the simulated pad before navigation, then finishes in order:
 *
 *   1. The Dark Terrace, Oil from the Ponds, The Stalked Path, The Pagoda Flame, What the Light Kept
 *      Out (the five main quests), then the two side quests, Bonsai's Bamboo and The Still Mind.
 *   2. At the end: the Verse of Embers is held, the verse.embers flag is set, and the Lamplighter's
 *      Hood, the bamboo pie and the Still Mind charm are in the bags.
 *
 * Every talk, every interact and every dialogue choice is a pad press. The QA cheats are the teleport
 * (as in camps.mjs and rootdeep.mjs) and these, which stand in for fights that are not what this run is
 * about: health is refilled between stops; the three bosses' drops (Temple Key, Ember Wick, Lion's
 * Pearl) and the Shrine Lion's parry and dodge counts are written into the player's progress.
 *
 *   node tests/e2e/maple.mjs [--shots dir]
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

/** Put the player on the ground at (x, z), healthy (a QA cheat: this run is not about the fights). */
async function teleport(x, z) {
  await page.evaluate(([a, b]) => {
    const v = window.__qa.app.sim.playerEntity(0).vitals;
    v.hp = v.hpMax;
    window.__qa.teleport(a, b);
  }, [x, z]);
  await frames(2);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 90000, polling: 'raf' });
  await frames(8);
}
/** Where a placed thing stands (x, z), from the sim's place table. */
const place = (id) => page.evaluate((name) => {
  const at = window.__qa.app.sim.view().locate(name);
  return at ? { x: at.x, z: at.z } : null;
}, id);
const quest = (id) => page.evaluate((q) => {
  const s = window.__qa.app.sim.playerEntity(0).progress.quests[q];
  return s ? { status: s.status, step: s.step } : null;
}, id);
const has = (item) => page.evaluate((i) => (window.__qa.app.sim.playerEntity(0).progress.inventory[i] ?? 0) > 0, item);
const inDialogue = () => page.evaluate(() => !!window.__qa.app.sim.playerEntity(0).progress.dialogue);

/** Stand 1.6 m south of a placed thing, and press Y while it is the interact target. */
async function interact(id) {
  const at = await place(id);
  if (!at) throw new Error(`${id} is not placed`);
  let s;
  for (let i = 0; i < 6; i++) {
    await teleport(at.x, at.z - 1.6);
    s = await state();
    if (s.interact?.id === id) break;
  }
  check(s.interact?.id === id, `${id} offers itself`, JSON.stringify(s.interact));
  await press('y');
  await frames(10);
}

/** Press A until the talk closes, however many presses its lines take (QA E2E-01); one that never does is an error. */
async function talkToTheEnd() {
  const giveUp = Date.now() + 120000;
  while (await inDialogue()) {
    if (Date.now() > giveUp) throw new Error('the talk never closed');
    await press('a');
  }
}
/** Talk to an NPC with Y, then A through the lines. The first choice is always the one that moves on. */
async function talk(npc) {
  const at = await place(npc);
  if (!at) throw new Error(`${npc} is not placed`);
  for (let i = 0; i < 5 && !(await inDialogue()); i++) {
    await teleport(at.x, at.z - 1.5);
    await press('y');
    await frames(6);
  }
  check(await inDialogue(), `${npc} talks`);
  await talkToTheEnd();
  await frames(10);
}

/** Write the player's own progress: the cheat that stands in for a boss fight. */
const give = (item) => page.evaluate((i) => { window.__qa.app.sim.playerEntity(0).progress.inventory[i] = 1; }, item);

try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a'); // Begin adventure with the selected class.
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  // The packs load after Play in their own chunk (src/app/expansion.ts); the Terraces join the world then.
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await frames(30);

  // 1. The Dark Terrace.
  await talk('keeper_juniper');
  check((await quest('q_maple_dark_terrace'))?.status === 'active', 'Juniper gives The Dark Terrace');
  for (let n = 1; n <= 5; n++) await interact(`maple_lantern_${n}`);
  check((await quest('q_maple_dark_terrace'))?.step === 1, 'five lanterns lit');
  await shot('01-terrace');
  await talk('keeper_juniper');
  check((await quest('q_maple_dark_terrace'))?.status === 'complete', 'The Dark Terrace is done');

  // 2. Oil from the Ponds.
  await talk('lamplighter_ember');
  check((await quest('q_maple_koi_oil'))?.status === 'active', 'Ember gives Oil from the Ponds');
  await interact('maple_koi_chest');
  check(await has('itm_koi_oil'), 'the koi-keeper\'s chest gives the Koi Oil');
  await talk('lamplighter_ember');
  check((await quest('q_maple_koi_oil'))?.status === 'complete', 'Oil from the Ponds is done');

  // 3. The Stalked Path.
  await talk('lamplighter_ember');
  check((await quest('q_maple_stalked_path'))?.status === 'active', 'Ember gives The Stalked Path');
  for (let n = 1; n <= 3; n++) await interact(`maple_stair_lantern_${n}`);
  await give('itm_temple_key'); // the Shadow-in-the-Bamboo's drop
  await frames(20);
  check((await quest('q_maple_stalked_path'))?.step === 2, 'the Temple Key is taken back');
  await talk('lamplighter_ember');
  check((await quest('q_maple_stalked_path'))?.status === 'complete', 'The Stalked Path is done');

  // 4. The Pagoda Flame.
  await talk('keeper_juniper');
  check((await quest('q_maple_pagoda_flame'))?.status === 'active', 'Juniper gives The Pagoda Flame');
  const court = await place('maple_pagoda_court');
  await teleport(court.x, court.z);
  await frames(10);
  check((await quest('q_maple_pagoda_flame'))?.step === 1, 'the pagoda terrace is reached');
  await give('itm_ember_wick'); // the Wick-Eater's drop
  await frames(20);
  check((await quest('q_maple_pagoda_flame'))?.step === 2, 'the Ember Wick is taken');
  await interact('maple_great_lantern');
  check((await quest('q_maple_pagoda_flame'))?.status === 'complete', 'The Pagoda Flame is done');
  await shot('04-great-lantern');

  // 5. What the Light Kept Out.
  await talk('keeper_juniper');
  check((await quest('q_maple_light_kept_out'))?.status === 'active', 'Juniper gives What the Light Kept Out');
  await interact('maple_scroll_altar');
  check(await has('itm_verse_of_embers'), 'the altar gives the Verse of Embers');
  await talk('keeper_juniper');
  check((await quest('q_maple_light_kept_out'))?.status === 'complete', 'What the Light Kept Out is done');
  const flags = await page.evaluate(() => window.__qa.app.sim.toSave({ savedAt: new Date().toISOString(), build: 'e2e', region: 'sproutvale' }).world.flags);
  check(flags['verse.embers'] === 1, 'verse.embers is set', String(flags['verse.embers']));
  check(await has('itm_lamplighters_hood'), "the Lamplighter's Hood is the reward");

  // Side quest: Bonsai's Bamboo.
  await talk('gardener_bonsai');
  check((await quest('q_maple_bonsai_bamboo'))?.status === 'active', 'Bonsai gives Bonsai\'s Bamboo');
  for (let n = 1; n <= 6; n++) await interact(`maple_bamboo_shoot_${n}`);
  await talk('gardener_bonsai');
  check((await quest('q_maple_bonsai_bamboo'))?.status === 'complete', "Bonsai's Bamboo is done");
  check(await has('itm_bamboo_pie'), 'the bamboo pie is the reward');

  // Side quest: The Still Mind.
  await talk('master_still');
  check((await quest('q_maple_still_mind'))?.status === 'active', 'Master Still gives The Still Mind');
  await page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.quests.q_maple_still_mind.progress = [3, 5]; }); // the lesson with the Lion
  await frames(20);
  check((await quest('q_maple_still_mind'))?.step === 1, 'the lesson is learned');
  await give('itm_lions_pearl'); // the Shrine Lion's drop
  await frames(20);
  check((await quest('q_maple_still_mind'))?.step === 2, "the Lion's Pearl is taken");
  await talk('master_still');
  check((await quest('q_maple_still_mind'))?.status === 'complete', 'The Still Mind is done');
  check(await has('itm_still_mind_charm'), 'the Still Mind charm is the reward');
  await shot('99-done');

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('maple-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `maple: ${failures} failure(s)` : 'maple: all checks passed');
process.exit(failures ? 1 : 0);
