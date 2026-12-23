/** Hidden chamber. Play from a fresh spawn. QA hooks only observe state. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

process.env.SOW_LOCAL_SAVE = '0';
const server = await createServer({ server: { port: 5199, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  channel: 'chromium',
  args:
    process.platform === 'darwin'
      ? ['--use-angle=metal', '--ignore-gpu-blocklist']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

function padInit() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = {
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
    index: 0,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes: [0, 0, 0, 0],
    buttons,
    vibrationActuator: { playEffect: () => Promise.resolve('complete') },
  };
  const NAMES = [
    'a',
    'b',
    'x',
    'y',
    'lb',
    'rb',
    'lt',
    'rt',
    'back',
    'start',
    'l3',
    'r3',
    'up',
    'down',
    'left',
    'right',
    'home',
  ];
  window.__pad = {
    look(y) {
      pad.axes[3] = y;
      pad.timestamp++;
    },
    move(y, x = 0) {
      pad.axes[0] = x;
      pad.axes[1] = y;
      pad.timestamp++;
    },
    set(name, down) {
      const b = buttons[NAMES.indexOf(name)];
      b.pressed = down;
      b.value = down ? 1 : 0;
      pad.timestamp++;
    },
  };
  navigator.getGamepads = () => [pad, null, null, null];
}

const record = shots && args.includes('--record');
const page = await browser.newPage({
  ...(record ? { recordVideo: { dir: shots, size: { width: 1440, height: 810 } } } : {}),
  viewport: { width: 1440, height: 810 },
});
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error' || m.text().includes('[chamber]')) console.log(m.text().slice(0, 400));
});
page.on('pageerror', (e) => console.log(String(e)));
await page.addInitScript(padInit);
const snapshot = () =>
  page.evaluate(() => {
    const { sim, enteringBlue, blue } = window.__qa.app,
      p = sim.playerEntity(0);
    return {
      id: sim.level.id,
      pos: p.tf.pos,
      ground: p.loco.grounded,
      action: p.combat.action?.kind,
      prompt: sim.view().interactTarget(0) ?? window.__qa.app.rpgHud.promptText,
      zone: !!blue,
      loading: enteringBlue,
      model: p.view.model,
      tick: sim.now,
    };
  });
const move = (y) => page.evaluate((v) => window.__pad.move(v), y);

const frames = (n) =>
  page.evaluate(
    (k) =>
      new Promise((r) => {
        let i = 0;
        const f = () => (++i >= k ? r() : requestAnimationFrame(f));
        requestAnimationFrame(f);
      }),
    n,
  );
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
try {
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, {
    timeout: 180000,
  });
  await press('down');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await press('a');
  await press('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, {
    timeout: 180000,
  });
  // The packs load after Play in their own chunk (src/app/expansion.ts); the residents join the world then.
  await page.waitForFunction(
    () => {
      const e = window.__qa.state().expansion;
      return e?.registered === true && e.pending === false;
    },
    null,
    { timeout: 120000 },
  );
  await frames(30);

  await press('rb');
  await press('rb');
  await press('rb');
  const outside = await snapshot();
  check(
    !outside.zone && !outside.loading && outside.action === 'attack',
    'three normal light attacks off fountain do not enter',
  );
  await frames(100);
  console.log('capture start', await page.evaluate(() => performance.now()));
  const spawn = await snapshot();
  console.log('spawn', spawn);
  await page.evaluate(({ x, z }) => window.__pad.move(-1, (x - 254) / (72.65 - z)), spawn.pos);
  await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).tf.pos.z > 72.29, null, {
    timeout: 13000,
    polling: 'raf',
  });
  await move(0);
  await frames(24);
  const start = await snapshot();
  console.log('start', start);
  await shot('plaza');
  await frames(45);
  await move(-1);
  await press('a');
  await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).tf.pos.z > 74.25, null, {
    timeout: 4500,
    polling: 'raf',
  });
  await move(0);
  await frames(38);
  const rim = await snapshot();
  console.log('rim', rim);
  check(rim.ground && rim.pos.y > 14 && !rim.prompt, 'jump on fountain, no prompt');
  await shot('fountain');
  await frames(24);
  await press('rb');
  await press('rb');
  const two = await snapshot();
  console.log('two', two);
  check(!two.zone && !two.loading, 'two taps do not enter');
  await press('rb');
  console.log('three', await snapshot());
  await page.waitForFunction(() => window.__qa.app.sim.level.id === 'infinite-blue', null, { timeout: 12000 });
  await frames(30);
  const inRoom = await snapshot();
  console.log('inside', inRoom);
  check(inRoom.ground && !inRoom.prompt && inRoom.model === start.model, 'grounded in isolated chamber');
  await shot('inside');
  await frames(110);
  await shot('animated');
  await page.evaluate(() => window.__pad.look(-1));
  await page.waitForFunction(() => window.__qa.app.rig.pitch >= 1.36, null, { timeout: 5000, polling: 'raf' });
  await page.evaluate(() => window.__pad.look(0));
  await frames(40);
  await shot('ceiling');
  await page.evaluate(() => window.__pad.look(1));
  await page.waitForFunction(() => window.__qa.app.rig.pitch < 0.1, null, { timeout: 5000, polling: 'raf' });
  await page.evaluate(() => window.__pad.look(0));
  await frames(68);
  await move(-1);
  await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).tf.pos.z < 2, null, {
    timeout: 6000,
    polling: 'raf',
  });
  await shot('walking');
  await page.waitForFunction(() => window.__qa.app.sim.level.id !== 'infinite-blue', null, {
    timeout: 15000,
    polling: 'raf',
  });
  await move(0);
  await frames(25);
  const back = await snapshot();
  console.log('back', back);
  check(back.id === start.id && Math.abs(back.pos.x - 254) < 1 && back.ground, 'walk out and return to Sproutvale');
  check(!back.action, 'no stale attack on return');
  await shot('returned');
  await frames(40);
  console.log('capture end', await page.evaluate(() => performance.now()));
  // Revisit via the central plinth using the normal mouse binding.
  // On return the camera faces away from the fountain. Back up toward the rim.
  await move(1);
  await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).tf.pos.z > 72.29, null, { timeout: 4500 });
  await press('a');
  await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).tf.pos.z > 74.25, null, {
    timeout: 4500,
    polling: 'raf',
  });
  await move(0);
  await frames(46);
  await move(1);
  await press('a');
  await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).tf.pos.z > 76.35, null, {
    timeout: 4500,
    polling: 'raf',
  });
  await move(0);
  await frames(44);
  const top = await snapshot();
  console.log('top', top);
  check(top.ground && top.pos.y > 15 && !top.prompt, 'jump to central plinth');
  await shot('upper');
  if (!(await page.evaluate(() => !!document.pointerLockElement))) {
    await page.mouse.click(720, 400);
    await frames(8);
  }
  // Brace against the column so the attack lunge cannot carry us off the narrow ledge.
  await move(1);
  for (let i = 0; i < 3; i++) {
    await page.mouse.down();
    await frames(i === 0 ? 11 : 3);
    await page.mouse.up();
    await frames(3);
    if (i < 2) check(!(await snapshot()).zone, 'mouse down counts once');
  }
  await move(0);
  await page.waitForFunction(() => window.__qa.app.sim.level.id === 'infinite-blue', null, { timeout: 8000 });
  await frames(30);
  check((await snapshot()).zone, 'second visit using mouse');
  await shot('second');
  check(!errors.length, 'no page or console errors', errors.join(',').slice(0, 300));
  if (failures) process.exitCode = 1;
} catch (e) {
  await shot('failed');
  console.error(e, await snapshot().catch(() => null));
  process.exitCode = 1;
} finally {
  await page.close();
  await browser.close();
  await server.close();
}
