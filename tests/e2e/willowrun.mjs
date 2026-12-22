/**
 * The Willowrun, "The Stormless Mill": one pad-only run of the whole questline and both side quests
 * (expansion plan §5.2). Every talk, pick-up and interaction is a gamepad press. The QA cheats are
 * the ones the other runs use: teleport (`__qa.teleport`), god mode so the camps cannot end the run,
 * and, in place of the three boss fights (their drop tables are unit-tested), the boss's quest item
 * is put in the bag. It checks, in order:
 *
 *   1. Wilting Season, Samples, The Wheel Without Water, Catch the Lightning and The First Storm in
 *      a Year complete in story order, each started by talking to its giver.
 *   2. The last one sets `verse.storms`, gives the Verse of Storms and Fern's Rain Shawl, and Fern
 *      sings the verse on the next talk.
 *   3. Bo's Flock (four lambs) pays the wool charm; The Ferryman's Toll (crate, then ferry) is done.
 *
 *   node tests/e2e/willowrun.mjs [--shots dir]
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
const quest = (id) => page.evaluate((q) => window.__qa.app.sim.playerEntity(0).progress.quests[q]?.status ?? 'none', id);
const flag = (f) => page.evaluate((k) => window.__qa.app.sim.world.flags[k] ?? 0, f);
const has = (item) => page.evaluate((k) => window.__qa.app.sim.playerEntity(0).progress.inventory[k] ?? 0, item);

/** QA teleport: put the player at (x, z) on the ground, facing +x so a target at +x is in front. */
async function go(x, z) {
  await page.evaluate(([a, b]) => {
    const p = window.__qa.app.sim.playerEntity(0);
    window.__qa.teleport(a, b);
    p.tf.yaw = p.tf.prevYaw = Math.PI / 2;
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
  while (await page.evaluate(() => !!window.__qa.app.sim.playerEntity(0).progress.dialogue)) {
    if (Date.now() > giveUp) throw new Error('the talk never closed');
    await press('a');
  }
}
/** Walk up to an NPC (1.5 m west of it), talk with Y, and take the first choice on every line with A. */
async function talk(x, z, npc) {
  for (let i = 0; i < 4; i++) {
    await go(x - 1.5, z);
    if ((await page.evaluate(() => window.__qa.state().interact?.id)) === npc) break;
  }
  await press('y');
  await talkToTheEnd();
  await frames(10);
}
/** Stand 1.2 m west of an object or chest and press Y until it is used. */
async function use(x, z, id) {
  for (let i = 0; i < 4; i++) {
    await go(x - 1.2, z);
    if ((await page.evaluate(() => window.__qa.state().interact?.id)) === id) break;
  }
  await press('y');
  await frames(12);
}
const give = (item) => page.evaluate((k) => { const p = window.__qa.app.sim.playerEntity(0).progress; p.inventory[k] = (p.inventory[k] ?? 0) + 1; }, item);

try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  // The packs load after Play in their own chunk (src/app/expansion.ts); Willowrun joins the world then.
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await frames(30);
  await page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.god = true; });

  // 1. Wilting Season.
  await talk(738, 668, 'granny_fern');
  check((await quest('q_willowrun_wilting_season')) === 'active', 'Granny Fern gives Wilting Season');
  await go(630, 720);
  await frames(10);
  await use(646, 596, 'willow_seed_chest');
  await talk(758, 620, 'doctor_sprig');
  check((await quest('q_willowrun_wilting_season')) === 'complete', 'telling Doctor Sprig finishes Wilting Season', await quest('q_willowrun_wilting_season'));
  check((await quest('q_willowrun_samples')) === 'active', 'and Sprig goes straight on to Samples');
  await shot('wilting');

  // 2. Samples.
  await use(650, 704, 'willow_beetle_nest');
  await use(616, 758, 'willow_scarecrow_post');
  check((await has('itm_blight_shell')) === 1 && (await has('itm_husk_straw')) === 1, 'the nest gives the shell and the post the straw');
  await talk(758, 620, 'doctor_sprig');
  check((await quest('q_willowrun_samples')) === 'complete', 'Samples is done', await quest('q_willowrun_samples'));

  // 3. The Wheel Without Water.
  await talk(1128, 1021, 'hazel');
  check((await quest('q_willowrun_wheel')) === 'active', 'Hazel gives The Wheel Without Water');
  await go(1030, 812);
  await frames(10);
  await give('itm_weir_key'); // the drop of Old Mudgut (drop table unit-tested)
  await frames(10);
  await use(1042, 804, 'willow_weir_lever');
  check((await quest('q_willowrun_wheel')) === 'complete' && (await flag('willowrun.sluice_open')) === 1, 'the sluice lever finishes it', await quest('q_willowrun_wheel'));

  // 4. Catch the Lightning.
  await talk(1128, 1021, 'hazel');
  check((await quest('q_willowrun_lightning')) === 'active', 'Hazel gives Catch the Lightning');
  await give('itm_storm_spark_jar'); // the drop of the Hare King
  await frames(10);
  await use(1136, 1022, 'willow_mill_rod');
  check((await quest('q_willowrun_lightning')) === 'complete', 'the lightning rod finishes it', await quest('q_willowrun_lightning'));
  await shot('rod');

  // 5. The First Storm in a Year.
  await talk(738, 668, 'granny_fern');
  check((await quest('q_willowrun_first_storm')) === 'active', 'Granny Fern gives The First Storm in a Year');
  await go(695, 1082);
  await frames(10);
  await give('itm_caged_lightning'); // the drop of the Hollow Scarecrow
  await frames(10);
  await use(700, 1088.5, 'willow_storm_stone');
  check((await quest('q_willowrun_first_storm')) === 'complete', 'the storm stone finishes it', await quest('q_willowrun_first_storm'));
  check((await flag('verse.storms')) === 1, 'the quest sets verse.storms');
  check((await has('itm_verse_of_storms')) === 1 && (await has('itm_ferns_rain_shawl')) === 1, 'the Verse of Storms and Fern\'s Rain Shawl are in the bag');
  await talk(738, 668, 'granny_fern');
  check((await flag('willowrun.verse_sung')) === 1, 'Fern sings the verse on the next talk');
  await shot('verse');

  // 6. Bo's Flock.
  await talk(1240, 1108, 'shepherd_bo');
  check((await quest('q_willowrun_bos_flock')) === 'active', 'Shepherd Bo gives Bo\'s Flock');
  for (const [i, [x, z]] of [[1205, 1170], [1250, 1200], [1220, 1215], [1262, 1165]].entries()) await use(x, z, `willow_lamb_${i + 1}`);
  check((await quest('q_willowrun_bos_flock')) === 'complete' && (await has('itm_wool_charm')) === 1, 'four lambs pay the wool charm', await quest('q_willowrun_bos_flock'));

  // 7. The Ferryman's Toll.
  await talk(1104, 962, 'ferryman_lute');
  check((await quest('q_willowrun_ferrymans_toll')) === 'active', 'Ferryman Lute gives The Ferryman\'s Toll');
  await use(912, 688, 'willow_rope_crate');
  await use(1108, 950, 'willow_ferry');
  check((await quest('q_willowrun_ferrymans_toll')) === 'complete' && (await flag('willowrun.ferry')) === 1, 'the ferry is cast off', await quest('q_willowrun_ferrymans_toll'));
  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('willowrun-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `willowrun: ${failures} failure(s)` : 'willowrun: all checks passed');
process.exit(failures ? 1 : 0);
