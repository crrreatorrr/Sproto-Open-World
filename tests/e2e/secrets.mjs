/**
 * Pacha's hidden places (P5b): two of their quests, played pad-only, with the debug teleport standing in
 * for the walks (the QA cheat the other e2e scripts use). Boots its own Vite server, installs the
 * simulated pad before navigation, and asserts:
 *
 *   1. Ley Lines: the Grand Wizard offers it to a Ley Compass holder; all twelve Ley Stones, across
 *      the six waking regions, are touched, and each one's Wizard's Cache opened. The reward is the
 *      Starweave robe, and the Grand Wizard has a word for it.
 *   2. Dream Secrets: Granny Nod offers it after The Deep Door; at each region's shrine, Sleep, open
 *      the Dream Cache that is there only in the dream, and Wake. A Starweave charm for every two.
 *
 * Every press is a pad press. The cheats beyond teleport: the save starts past Wake Up, Pest Control,
 * The Deep Door and Act Two's first three quests, holding a Ley Compass and the Dreamcatcher; god
 * mode, so nothing met on the way can stop a run that is not about fighting; and lucidity topped up
 * after each teleport.
 *
 *   node tests/e2e/secrets.mjs [--shots dir]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({ server: { port: 5207, strictPort: false, hmr: false }, logLevel: 'error' });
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
  return { quests: JSON.parse(JSON.stringify(p.quests)), inventory: { ...p.inventory }, dialogue: p.dialogue?.node ?? null, flags: { ...sim.world.flags }, opened: [...sim.world.openedChests], dreaming: sim.view().dreaming };
});
const questOf = async (id) => (await progress()).quests[id];
const active = async (id) => (await questOf(id))?.status === 'active';
const done = async (id) => (await questOf(id))?.status === 'complete';
const count = async (item) => (await progress()).inventory[item] ?? 0;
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
/** Press A until the talk is over (the first choice is always the one that goes on). Returns the first node heard. */
async function finishTalk() {
  const first = (await progress()).dialogue;
  await talkToTheEnd();
  await frames(6);
  return first;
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

/** Talk to a character and talk it through; returns the first node heard. */
async function talkTo(id) {
  await pressY(id);
  return finishTalk();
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

async function leaveTitle() {
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  // The packs load after Play in their own chunk (src/app/expansion.ts); Pacha joins the world then.
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await frames(20);
}

const LEY = ['sproutvale', 'bellmere', 'maple', 'willowrun', 'frostspine', 'veilfalls'].flatMap((r) => [`ley_${r}_1`, `ley_${r}_2`]);
const DREAMS = [
  ['sproutvale', 'shrine_first_light'], ['bellmere', 'shrine_north_gardens'], ['maple', 'shrine_garden'],
  ['willowrun', 'shrine_cliffside'], ['frostspine', 'shrine_eyrie'], ['veilfalls', 'shrine_amphitheatre'],
];
const CHARMS = ['itm_starweave_charm_1', 'itm_starweave_charm_2', 'itm_starweave_charm_3'];

try {
  await page.goto(server.resolvedUrls.local[0]);
  await leaveTitle();
  // A save past Wake Up, Pest Control, Act One and the start of Act Two, holding the Ley Compass and the Dreamcatcher, at level 20.
  await page.evaluate(() => {
    const sim = window.__qa.app.sim;
    const p = sim.playerEntity(0).progress;
    p.quests.q_wake_up = { status: 'complete', step: 5, progress: [] };
    p.quests.q_pest_control = { status: 'complete', step: 3, progress: [] };
    p.quests.q_deep_door = { status: 'complete', step: 6, progress: [] };
    // Past Act Two's first three quests, so the Grand Wizard has nothing of his own to say first.
    for (const q of ['q_waking_in_pacha', 'q_ropes_of_magic', 'q_wizards_gifts']) p.quests[q] = { status: 'complete', step: 9, progress: [] };
    sim.world.flags['wiz.heard.unsung'] = 1;
    sim.world.flags['dialogue.q_wake_up.after'] = 1;
    sim.world.flags['act1.done'] = 1;
    p.inventory.ley_compass = 1;
    // Act One's Dreamcatcher, so a shrine offers Sleep.
    p.quests.q_restless_nights = { status: 'complete', step: 4, progress: [] };
    p.inventory.dreamcatcher = 1;
    p.level = 20;
  });

  // 1. Ley Lines
  console.log('Ley Lines');
  check(await talkTo('grand_wizard') === 'ley_info', 'the Grand Wizard tells a compass holder about the stones');
  check(await active('q_ley_lines'), 'Ley Lines is taken');
  for (const id of LEY) {
    await pressY(id);
    check((await progress()).flags[`ley.${id}`] === 1, `${id} is touched`);
    if (id === 'ley_sproutvale_1') continue;
    await pressY(`cache_${id}`);
    check((await progress()).opened.includes(`cache_${id}`), 'its Wizard\'s Cache opens');
  }
  await shot('01-last-stone');
  check(await done('q_ley_lines'), 'the twelfth stone finishes Ley Lines');
  check(await count('itm_starweave_robe') === 1, 'the reward is the Starweave robe');
  check(await talkTo('grand_wizard') === 'ley_done', 'the Grand Wizard admires the robe');

  // 2. Dream Secrets
  console.log('Dream Secrets');
  check(await talkTo('granny_nod') === 'ds_offer', 'Granny Nod asks about the dream places');
  check(await active('q_dream_secrets'), 'Dream Secrets is taken');
  for (const [i, [region, shrine]] of DREAMS.entries()) {
    const cache = `cache_dream_${region}`;
    const at = await where(cache);
    await teleport(at.x - 1.5, at.z);
    await frames(20);
    check((await state()).interact?.id !== cache, `${cache} is not there while awake`);
    await atShrine(shrine, 'Sleep');
    await pressY(cache);
    check((await progress()).opened.includes(cache), `${cache} opens in the dream`);
    if (i === 0) await shot('02-first-dream-cache');
    await atShrine(shrine, 'Wake');
    const charms = (await Promise.all(CHARMS.map(count))).filter((n) => n > 0).length;
    check(charms === Math.floor((i + 1) / 2), `${charms} Starweave charm(s) after ${i + 1} secret(s)`);
  }
  check(await done('q_dream_secrets'), 'the sixth secret finishes Dream Secrets');
  check(await talkTo('granny_nod') === 'ds_after', 'Granny Nod hears about them');

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('secrets-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures === 0 ? 'secrets e2e passed' : `secrets e2e: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
