/**
 * The dream layer on screen (Pacha implementation plan D2), pad only. The Dreamcatcher comes from
 * the QA cheat, as teleports do; every menu choice is a pad press.
 *
 *   1. Y at the Shrine of First Light, then Sleep (Down to it, A): the dream grade comes up and the
 *      lucidity meter shows.
 *   2. The dream stairs on Watchtower Hill are drawn (awake they were not).
 *   3. Lucidity runs out (the cheat leaves it a moment): awake at the Shrine of First Light, the
 *      grade and the meter gone.
 *
 *   node tests/e2e/dream.mjs [--shots dir]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const server = await createServer({ server: { port: 5201, strictPort: false, hmr: false }, logLevel: 'error' });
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

/** Put the player on the ground at (x, z), facing `yaw`. A debug cheat, the same one camps.mjs uses. */
async function teleport(x, z, yaw) {
  await page.evaluate(([a, b]) => window.__qa.teleport(a, b), [x, z]);
  await frames(2);
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 90000, polling: 'raf' });
  if (yaw !== undefined) {
    await page.evaluate((y) => {
      const p = window.__qa.app.sim.playerEntity(0);
      p.tf.yaw = p.tf.prevYaw = y;
    }, yaw);
  }
  await frames(8);
}

/** What the dream looks like now: the sim's word, the grade, the meter and the stairs' views. */
const dream = () => page.evaluate(() => {
  const app = window.__qa.app;
  const view = app.sim.view();
  const meter = document.getElementById('ui_lucidity_meter');
  const stairs = app.sim.entities.filter((e) => e.obstacle?.id.startsWith('dream_stairs'));
  const me = app.sim.playerEntity(0);
  const shrine = view.locate('shrine_first_light');
  return {
    dreaming: view.dreaming,
    lucidity: view.lucidity,
    grade: app.renderer.dreamGrade,
    meter: !!meter && meter.classList.contains('active') && getComputedStyle(meter).display !== 'none',
    stairs: stairs.length,
    stairsDrawn: stairs.filter((e) => app.world.get(e.id)?.root.visible).length,
    fromShrine: shrine ? Math.hypot(me.tf.pos.x - shrine.x, me.tf.pos.z - shrine.z) : Infinity,
  };
});

try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  await press('down');
  await press('a');
  // The class picker comes next on a new save: A takes the focused Wizard.
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a'); // Begin adventure with the selected class.
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 180000 });
  await frames(30);

  // Awake: no grade, no meter, the stairs not drawn. The Dreamcatcher from the QA cheat.
  let d = await dream();
  check(!d.dreaming && d.grade === 0 && !d.meter, 'awake: no dream grade and no lucidity meter', JSON.stringify(d));
  check(d.stairs > 0 && d.stairsDrawn === 0, 'the dream stairs exist and are not drawn awake', `${d.stairsDrawn}/${d.stairs}`);
  await page.evaluate(() => {
    window.__qa.app.sim.playerEntity(0).progress.inventory.dreamcatcher = 1;
  });

  // Y at the Shrine of First Light: its menu has Sleep.
  const shrine = await page.evaluate(() => window.__qa.app.sim.view().locate('shrine_first_light'));
  for (let i = 0; i < 4 && (await state()).interact?.id !== 'shrine_first_light'; i++) await teleport(shrine.x, shrine.z - 1.6, 0);
  check((await state()).interact?.id === 'shrine_first_light', 'the shrine offers itself');
  await press('y');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-shrine', null, { timeout: 20000 });
  for (let i = 0; i < 8 && (await state()).focused !== 'Sleep'; i++) await press('down');
  check((await state()).focused === 'Sleep', 'the pad reaches Sleep in the shrine menu', (await state()).focused);
  await shot('shrine-sleep');
  await press('a');
  await page.waitForFunction(() => window.__qa.app.sim.view().dreaming, null, { timeout: 20000 });
  await page.waitForFunction(() => window.__qa.state().state === 'playing', null, { timeout: 20000 });
  await page.waitForFunction(() => window.__qa.app.renderer.dreamGrade > 0.95, null, { timeout: 60000, polling: 'raf' });
  d = await dream();
  check(d.dreaming && d.grade > 0.95, 'asleep: the dream grade is on', `grade ${d.grade.toFixed(2)}`);
  check(d.meter && d.lucidity > 0, 'the lucidity meter shows', `lucidity ${d.lucidity.toFixed(1)}`);
  await shot('dream');

  // Up to Watchtower Hill (the QA teleport): the stairs are drawn now.
  const stairsAt = await page.evaluate(() => {
    const e = window.__qa.app.sim.entities.find((x) => x.obstacle?.id === 'dream_stairs_0');
    return { x: e.tf.pos.x, z: e.tf.pos.z };
  });
  await teleport(stairsAt.x - 4, stairsAt.z - 4, Math.PI / 4);
  await page.waitForFunction(() => window.__qa.app.sim.entities.some((e) => e.obstacle?.id.startsWith('dream_stairs') && window.__qa.app.world.get(e.id)?.root.visible), null, { timeout: 30000, polling: 'raf' });
  d = await dream();
  check(d.dreaming && d.stairsDrawn === d.stairs, 'in the dream the stairs on Watchtower Hill are drawn', `${d.stairsDrawn}/${d.stairs}`);
  await shot('dream-stairs');

  // Lucidity runs out (the cheat leaves it a moment): awake at the Shrine of First Light.
  await page.evaluate(() => {
    window.__qa.app.sim.playerEntity(0).dream.lucidity = 0.5;
  });
  await page.waitForFunction(() => !window.__qa.app.sim.view().dreaming, null, { timeout: 60000 });
  await page.waitForFunction(() => {
    const s = window.__qa.state();
    return s.state === 'playing' && !s.groundWait && !s.waitingForGround;
  }, null, { timeout: 90000, polling: 'raf' });
  await page.waitForFunction(() => window.__qa.app.renderer.dreamGrade < 0.05, null, { timeout: 60000, polling: 'raf' });
  d = await dream();
  check(!d.dreaming && d.fromShrine < 3, 'at 0 lucidity you wake at the Shrine of First Light', `${d.fromShrine.toFixed(1)} m from it`);
  check(d.grade < 0.05 && !d.meter, 'awake again: the grade and the meter are gone', JSON.stringify(d));
  check(d.stairsDrawn === 0, 'and the stairs are gone', `${d.stairsDrawn}/${d.stairs}`);
  await shot('awake');
  check(errors.length === 0, 'no console errors', errors.slice(0, 3).join(' | '));
} catch (err) {
  failures++;
  console.log(`  FAIL ${err}`);
  await shot('dream-failure');
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `dream: ${failures} failure(s)` : 'dream: all checks passed');
process.exit(failures ? 1 : 0);
