/**
 * Life in every region (expansion plan §5.6, §10.8; WS-C6): one pad-only run. Every talk and
 * pick-up is a gamepad press; the QA cheats are the other runs' (teleport, and god mode so the
 * Veilfalls camps cannot end the run). It checks, in order:
 *
 *   1. Miss Quill, walking her loop round the Old Town schoolyard, stops when you talk to her and
 *      turns to face you, and walks on when you are done.
 *   2. The Painter's Pigment: Easel gives it, three amber fans on the Veilfalls cliffs, and Easel
 *      paints the falls for you.
 *   3. The Diver's Ring: Splash gives it, the glint under the spray, and Splash's charm is yours.
 *
 *   node tests/e2e/life.mjs [--shots dir]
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
/** Stand 1.2 m west of an object or chest and press Y until it is used. */
async function use(x, z, id) {
  for (let i = 0; i < 4; i++) {
    await go(x - 1.2, z);
    if ((await page.evaluate(() => window.__qa.state().interact?.id)) === id) break;
  }
  await press('y');
  await frames(12);
}
/** Where a resident stands now, and its walk state. */
const npcAt = (id) => page.evaluate((k) => {
  const e = window.__qa.app.sim.entities.find((x) => x.npc?.id === k);
  return e && { x: e.tf.pos.x, z: e.tf.pos.z, yaw: e.tf.yaw, wait: e.npc.walk?.wait ?? -1 };
}, id);
/** Press A until the talk closes, however many presses its lines take (QA E2E-01); one that never does is an error. */
async function talkToTheEnd() {
  const giveUp = Date.now() + 120000;
  while (await page.evaluate(() => !!window.__qa.app.sim.playerEntity(0).progress.dialogue)) {
    if (Date.now() > giveUp) throw new Error('the talk never closed');
    await press('a');
  }
}
/** Talk to a resident where it is now (it may be walking), taking the first choice with A. */
async function talkTo(npc) {
  for (let i = 0; i < 6; i++) {
    const at = await npcAt(npc);
    await go(at.x - 1.5, at.z);
    if ((await page.evaluate(() => window.__qa.state().interact?.id)) === npc) break;
  }
  await press('y');
  await talkToTheEnd();
  await frames(10);
}
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  // The packs load after Play in their own chunk (src/app/expansion.ts); the residents join the world then.
  await page.waitForFunction(() => {
    const e = window.__qa.state().expansion;
    return e?.registered === true && e.pending === false;
  }, null, { timeout: 120000 });
  await frames(30);
  await page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.god = true; });

  // 1. A walking resident stops and faces you while you talk.
  await go(792, 284);
  let walking = false;
  for (let i = 0; i < 6 && !walking; i++) {
    // Catch her mid-stride: walking (no wait), then up beside her and Y before she reaches her point.
    await page.waitForFunction(() => window.__qa.app.sim.entities.find((x) => x.npc?.id === 'miss_quill')?.npc.walk?.wait === 0, null, { timeout: 30000, polling: 'raf' });
    const at = await npcAt('miss_quill');
    await go(at.x - 1.5, at.z);
    const now = await npcAt('miss_quill');
    if ((await page.evaluate(() => window.__qa.state().interact?.id)) !== 'miss_quill' || now.wait !== 0) continue;
    await press('y');
    walking = await page.evaluate(() => window.__qa.app.sim.playerEntity(0).progress.dialogue?.npc === 'miss_quill');
  }
  check(walking, 'Y on Miss Quill while she walks opens her talk');
  const still = await npcAt('miss_quill');
  await frames(60);
  const later = await npcAt('miss_quill');
  const me = await page.evaluate(() => { const p = window.__qa.app.sim.playerEntity(0).tf.pos; return { x: p.x, z: p.z }; });
  const moved = Math.hypot(later.x - still.x, later.z - still.z);
  check(moved < 0.05, 'she stands still while you talk', `moved ${moved.toFixed(2)} m`);
  const off = angle(later.yaw, Math.atan2(me.x - later.x, me.z - later.z));
  check(off < 0.35, 'and turns to face you', `${off.toFixed(2)} rad off`);
  await shot('quill-talk');
  await talkToTheEnd();
  await go(786, 280); // out of her way
  await frames(240);
  const after = await npcAt('miss_quill');
  check(Math.hypot(after.x - later.x, after.z - later.z) > 0.5, 'she walks on once you are done');

  // 2. The Painter's Pigment.
  await talkTo('easel');
  check((await quest('q_painters_pigment')) === 'active', 'Easel gives The Painter\'s Pigment');
  for (const [i, [x, z]] of [[1163, 1690], [1222, 1742], [1034, 1801]].entries()) await use(x, z, `amber_fan_${i + 1}`);
  check((await has('itm_amber_pigment')) === 3, 'three amber fans give three pinches of pigment', String(await has('itm_amber_pigment')));
  await talkTo('easel');
  check((await quest('q_painters_pigment')) === 'complete' && (await has('itm_veilfalls_painting')) === 1, 'Easel paints the falls for you', await quest('q_painters_pigment'));
  await shot('pigment');

  // 3. The Diver's Ring.
  await talkTo('splash');
  check((await quest('q_divers_ring')) === 'active', 'Splash gives The Diver\'s Ring');
  await use(1190, 1752, 'ring_glint');
  check((await has('itm_divers_ring')) === 1, 'the glint is the ring');
  await talkTo('splash');
  check((await quest('q_divers_ring')) === 'complete' && (await has('itm_splash_charm')) === 1, 'Splash gives her lucky charm', await quest('q_divers_ring'));
  await shot('ring');
  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('life-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `life: ${failures} failure(s)` : 'life: all checks passed');
process.exit(failures ? 1 : 0);
