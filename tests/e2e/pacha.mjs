/**
 * Act Two in Pacha (expansion plan §6.10, implementation plan P5): one pad-only run, with the debug
 * teleport standing in for the walk. Boots its own Vite server, installs the simulated pad before
 * navigation, and asserts:
 *
 *   1. Waking in Pacha: the Grand Wizard's welcome, then the Glade shrine (its menu, closed by pad).
 *   2. The Ropes of Magic: the Wizard calls the Sigil of Light, broken with Arcane Bolt (spell
 *      modifier + X); the sigil is taken; the turn-in gives the Glowcap Staff and Mastery 2, and the
 *      Spellbook (his shop) opens and closes by pad.
 *   3. The Trial of Embers, by pad (the Wizard hears the Verse on you and offers the trial: I will
 *      take it on.): the land's wall opens, the three ember-flowers wake the Thrice-Burnt, it
 *      falls to Arcane Bolt, its Ember Heart opens the root bridge, and the Emberbloom Staff is given.
 *   4. A Mastery Trial, by pad through the Wizard's menus (past the Gifts offer with "Not yet."):
 *      Rank 3 starts and calls its Construct.
 *   5. Draw calls in the Waking Glade, by the Wizard, stay within the camps' budget.
 *
 * Every press is a pad press. The cheats beyond teleport: the save starts past Act One at level 22;
 * god mode, so Pacha's creatures cannot stop a run that is not about fighting; mana topped up before
 * each cast; a foe's health set to 1 before it is shot; the other four lessons' sigils handed over
 * (the sim tests play them); `verse.embers` set (Maple's quest gives it) and Mastery 3 granted for
 * the Mastery Trial.
 *
 *   node tests/e2e/pacha.mjs [--shots dir]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const DRAW_CALLS = 200;

const server = await createServer({ server: { port: 5204, strictPort: false, hmr: false }, logLevel: 'error' });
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
const pad = (name, down) => page.evaluate(([n, d]) => window.__pad.set(n, d), [name, down]);
async function press(name, hold = 3) {
  await pad(name, true);
  await frames(hold);
  await pad(name, false);
  await frames(3);
}
/**
 * One menu step: down for a single frame. Held for three, a slow software-GPU frame (dt capped at
 * 0.1 s) passes MenuNav's 0.38 s key-repeat delay and the focus moves twice, wrapping a two-choice
 * menu back to the top.
 */
const step = (dir) => press(dir, 1);
let failures = 0;
function check(ok, what, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

const progress = () => page.evaluate(() => {
  const sim = window.__qa.app.sim;
  const p = sim.playerEntity(0).progress;
  return {
    quests: JSON.parse(JSON.stringify(p.quests)), inventory: { ...p.inventory }, dialogue: p.dialogue?.node ?? null, shop: !!p.shop,
    flags: { ...sim.world.flags }, mastery: p.mastery?.rank ?? 1,
  };
});
const questOf = async (id) => (await progress()).quests[id];
const stepOf = async (id) => (await questOf(id))?.step;
const active = async (id) => (await questOf(id))?.status === 'active';
const done = async (id) => (await questOf(id))?.status === 'complete';
const has = async (item) => ((await progress()).inventory[item] ?? 0) >= 1;
const where = (id) => page.evaluate((name) => { const at = window.__qa.app.sim.locate(name); return at ? { x: at.x, z: at.z } : null; }, id);

/** Put the player on the ground at (x, z), facing `yaw` (east), and wait for the ground to be there. */
async function teleport(x, z, yaw = Math.PI / 2) {
  await page.evaluate(([a, b, y]) => {
    window.__qa.teleport(a, b);
    const p = window.__qa.app.sim.playerEntity(0);
    p.tf.yaw = p.tf.prevYaw = y;
    p.progress.god = true;
  }, [x, z, yaw]);
  await frames(2);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 120000, polling: 'raf' });
  await frames(12);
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

/**
 * Move the pad's focus down the open choices to the one that starts with `text` and press A. Returns
 * false (focus back at the top) when no such choice is open.
 */
async function choose(text) {
  const seen = [];
  for (let i = 0; i < 8; i++) {
    const f = (await state()).focused ?? '';
    if (f.trim().startsWith(text)) {
      // The first A may only finish typing the line: press again until the talk moves on.
      const at = (await progress()).dialogue;
      for (let k = 0; k < 3 && (await progress()).dialogue === at && ((await state()).focused ?? '').trim().startsWith(text); k++) {
        await press('a');
        await frames(4);
      }
      return true;
    }
    if (seen.includes(f)) break;
    seen.push(f);
    await step('down');
  }
  for (let i = 0; i < 8; i++) await step('up');
  return false;
}

/**
 * Talk to `npc` with Y, then go through the lines with A, taking each of `picks` (choice texts, in
 * order) when it is open, and leaving with B at the first menu after them. A shop the talk opens
 * is closed with B.
 */
async function talk(npc, picks = []) {
  await pressY(npc);
  const want = [...picks];
  for (let i = 0; i < 40 && (await progress()).dialogue; i++) {
    if (want.length && (await choose(want[0]))) {
      want.shift();
      continue;
    }
    // Done with the picks and facing a menu (not a Continue or Farewell line): leave with B, so a
    // question menu can't loop.
    const f = (await state()).focused?.trim();
    if (!want.length && f && f !== 'Continue' && f !== 'Farewell') await press('b');
    else await press('a');
    await frames(4);
  }
  check(want.length === 0, `talking to ${npc} offers ${picks.join(' → ') || 'its lines'}`, want.join(', '));
  check(!(await progress()).dialogue, `the talk with ${npc} ends`);
  if ((await progress()).shop) {
    check(true, `${npc}'s shop is open`);
    await press('b');
    await frames(10);
    check(!(await progress()).shop, `${npc}'s shop closes by pad`);
  }
  await frames(6);
}

/** Face `def` from 3 m west, its health at 1 and the mana full, and cast Spell 1 (Arcane Bolt) until it falls; then take its drop. */
async function boltDown(def, item) {
  const info = () => page.evaluate((d) => {
    const e = window.__qa.app.sim.entities.find((x) => x.brain?.def === d && !x.brain.held);
    return e ? { x: e.tf.pos.x, z: e.tf.pos.z, hp: e.vitals.hp, dead: e.combat?.action?.kind === 'dead' } : null;
  }, def);
  let b = await info();
  check(!!b, `${def} comes`);
  if (!b) return;
  const felled = async () => { const i = await info(); return !i || i.dead || i.hp <= 0; };
  for (let i = 0; i < 30 && !(await felled()); i++) {
    b = (await info()) ?? b;
    // A cast flies the way the camera looks: stand 3 m back from it along the camera's facing.
    const yaw = (await state()).camYaw ?? Math.PI / 2;
    await teleport(b.x - Math.sin(yaw) * 3, b.z - Math.cos(yaw) * 3, yaw);
    await page.evaluate((d) => {
      const sim = window.__qa.app.sim;
      const e = sim.entities.find((x) => x.brain?.def === d && !x.brain.held);
      if (e) e.vitals.hp = 1;
      const p = sim.playerEntity(0);
      p.vitals.mana = p.vitals.manaMax;
    }, def);
    await pad('lt', true);
    await frames(3);
    await press('x');
    await pad('lt', false);
    await frames(30);
  }
  const why = await page.evaluate((d) => {
    const sim = window.__qa.app.sim;
    const p = sim.playerEntity(0);
    const e = sim.entities.find((x) => x.brain?.def === d);
    return JSON.stringify({ hp: e?.vitals?.hp, held: e?.brain?.held, mana: p.vitals.mana, action: p.combat?.action?.kind, loadout: p.progress.loadout, yaw: p.tf.yaw, dx: e ? e.tf.pos.x - p.tf.pos.x : null, dz: e ? e.tf.pos.z - p.tf.pos.z : null, cd: p.combat?.cooldowns });
  }, def);
  check(await felled(), `${def} falls to Arcane Bolt`, (await felled()) ? '' : why);
  for (let i = 0; i < 12 && !(await has(item)); i++) {
    await teleport(b.x + (i % 3) - 1, b.z + (i % 2));
    await frames(20);
  }
  check(await has(item), `${def} drops ${item}`);
}

async function leaveTitle() {
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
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
  await frames(20);
}

try {
  await page.goto(server.resolvedUrls.local[0]);
  await leaveTitle();
  // A save past Act One, at level 22 (Act Two's band is 20 to 30).
  await page.evaluate(() => {
    const p = window.__qa.app.sim.playerEntity(0).progress;
    for (const q of ['q_wake_up', 'q_pest_control', 'q_restless_nights', 'q_first_dream', 'q_holding_on', 'q_beyond_the_plane', 'q_deep_door']) {
      p.quests[q] = { status: 'complete', step: 9, progress: [] };
    }
    window.__qa.app.sim.world.flags['act1.done'] = 1;
    p.level = 22;
  });

  // 1. Waking in Pacha
  console.log('Waking in Pacha');
  await talk('grand_wizard');
  check(await active('q_waking_in_pacha'), 'the Grand Wizard welcomes you');
  check(await stepOf('q_waking_in_pacha') === 1, 'his welcome is the first step');
  await shot('01-wizard');
  await pressY('shrine_pacha_glade');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-shrine', null, { timeout: 20000 });
  await press('b');
  await frames(10);
  check(await done('q_waking_in_pacha'), 'the Glade shrine learns your face');

  // 2. The Ropes of Magic
  console.log('The Ropes of Magic');
  await talk('grand_wizard', ['Teach me.', 'Call the Construct.']);
  check(await active('q_ropes_of_magic'), 'the lessons begin');
  await boltDown('sigil_construct_light', 'itm_sigil_light');
  check(await stepOf('q_ropes_of_magic') === 1, 'lesson one is learned');
  await page.evaluate(() => {
    const p = window.__qa.app.sim.playerEntity(0).progress;
    for (const l of ['embers', 'frost', 'storms', 'weaving']) p.inventory[`itm_sigil_${l}`] = 1;
  });
  for (let i = 0; i < 10 && (await stepOf('q_ropes_of_magic')) < 5; i++) await frames(10);
  check(await stepOf('q_ropes_of_magic') === 5, 'five sigils in hand');
  await talk('grand_wizard', ['Show me the Spellbook.']);
  check(await done('q_ropes_of_magic'), 'the Wizard sees the five sigils');
  check(await has('itm_staff_glowcap'), 'the reward is the Glowcap Staff');
  check((await progress()).mastery >= 2, 'and Mastery 2', String((await progress()).mastery));

  // 3. The Trial of Embers
  console.log('The Trial of Embers');
  await page.evaluate(() => { window.__qa.app.sim.world.flags['verse.embers'] = 1; });
  // He hears the Verse on you first, and that talk goes straight to the Trial of Embers.
  await talk('grand_wizard', ['I will take it on.']);
  check(await active('q_trial_embers'), 'the Trial of Embers is taken');
  check((await progress()).flags['gate:pacha_wall_embers'] === 1, "the Emberbloom Fields' root wall opens");
  await teleport(5754, 405);
  check(await stepOf('q_trial_embers') === 1, 'the Emberbloom Fields are reached');
  for (const id of ['pacha_ember_flower_1', 'pacha_ember_flower_2', 'pacha_ember_flower_3']) await pressY(id);
  check(await stepOf('q_trial_embers') === 2, "the three ember-flowers open the Warden's ring");
  await shot('03-flowers');
  await boltDown('thrice_burnt', 'itm_heart_ember');
  check(await stepOf('q_trial_embers') === 3, 'the Ember Heart is taken');
  await pressY('pacha_bridge_knot_embers');
  check(await done('q_trial_embers'), 'the Ember Heart opens the root bridge');
  check((await progress()).flags['gate:pacha_bridge_embers'] === 1, "the bridge's root wall is open");
  check(await has('itm_staff_emberbloom'), 'the reward is the Emberbloom Staff');
  await shot('03-bridge');

  // 4. A Mastery Trial, by pad through the Wizard's menus
  console.log('Mastery Trials');
  await page.evaluate(() => {
    const sim = window.__qa.app.sim;
    const p = sim.playerEntity(0).progress;
    if ((p.mastery?.rank ?? 1) < 3) p.mastery = { ...(p.mastery ?? { points: 0 }), rank: 3, xp: 900 };
    sim.world.flags['mastery.3'] = 1;
  });
  // "The Wizard's Gifts" is on offer first: "Not yet." goes on to his menus.
  await talk('grand_wizard', ['Not yet.', 'Other work.', 'The Mastery Trials.', 'Rank 3.', 'Begin.']);
  check(await active('q_mastery_trial_3'), 'Mastery Trial: Rank 3 begins');
  await frames(10);
  const rank = await page.evaluate(() => !!window.__qa.app.sim.entities.find((e) => e.brain?.def === 'rank_construct_3' && !e.brain.held));
  check(rank, 'its Construct comes to the Spellcourt');

  // 5. Draw calls by the Wizard
  const at = await where('grand_wizard');
  await teleport(at.x - 6, at.z);
  await frames(60);
  const s = await state();
  check(s.drawCalls <= DRAW_CALLS, `the Waking Glade by the Wizard: draw calls ≤ ${DRAW_CALLS}`, String(s.drawCalls));
  await shot('05-glade');

  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('pacha-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures === 0 ? 'pacha e2e passed' : `pacha e2e: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);
