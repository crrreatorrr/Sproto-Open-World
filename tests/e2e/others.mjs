/**
 * The other players in the running game, through the game's own hooks: tools/qa/others.html with its
 * twelve pretended people in the open valley, no hub needed. Checks that they are drawn, on their feet and within
 * the draw-call budget there and in the Bellmere market, that the frame of the game is not theirs to
 * slow, that they walk with moving legs on a late line, that a lost one takes them away, that they stand
 * in a fountain as this player does, and that a rider's position is the ground under the bull, which is
 * what the room is told.
 *
 *   node tests/e2e/others.mjs [--shots dir] [--gpu]
 *
 * By hand, not in `test:e2e`. `--gpu` draws with this machine's own GPU (macOS): quicker, and the
 * pictures are what a player sees. Without it the software renderer CI has is used.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const GPU = args.includes('--gpu');
const DRAW_CALLS = 200;
const EPOCH = readFileSync('src/save/dataEpoch.ts', 'utf8').match(/DATA_EPOCH = '([^']+)'/)[1];
/** Everybody in the cast (tools/qa/others.ts), by number. */
const WAVER = 0, FRIEND = 1, WALKER = 2, RUNNER = 3, TROT = 4, GALLOP = 5, FLYER = 6, JUMPER = 7, LEAPER = 8, COMES = 9;

process.env.SOW_LOCAL_SAVE = '0';
const server = await createServer({ server: { port: 5232, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: GPU ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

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

let failures = 0;
function check(ok, what, detail = '') {
  if (!ok) failures++;
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
}

/** A game on the page, in the valley, with the cast around the player. */
async function open(size, quality, query = '') {
  const page = await browser.newPage({ viewport: size });
  page.errors = [];
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.addInitScript(padInit);
  page.frames_ = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  page.press = async (name) => {
    await page.evaluate((n) => window.__pad.set(n, true), name);
    await page.frames_(3);
    await page.evaluate((n) => window.__pad.set(n, false), name);
    await page.frames_(3);
  };
  // The page keeps a storage of its own (tools/qa/others.html).
  await page.addInitScript((kept) => (window.__kept = kept), { 'sow.epoch': EPOCH, 'sow.settings': JSON.stringify({ quality }) });
  await page.goto(`${server.resolvedUrls.local[0]}tools/qa/others.html?localsave=0${query}`);
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 120000 });
  await page.press('down');
  await page.press('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 60000 });
  await page.press('a');
  await page.press('a');
  await page.waitForFunction(() => window.__others, null, { timeout: 120000 });
  // The same view as tests/e2e/graphics-cost.mjs measures, over the open valley.
  await page.evaluate(() => {
    const { rig } = window.__qa.app;
    rig.yaw = Math.PI;
    rig.pitch = -0.08;
  });
  await page.frames_(20);
  await page.evaluate(() => window.__others.face());
  return page;
}

const stats = (page) => page.evaluate(() => window.__others.view.stats());
/** Until so many are drawn whole. */
const drawn = (page, n) => page.waitForFunction((k) => window.__others.view.stats().whole >= k, n, { timeout: 60000, polling: 100 }).then(() => true, () => false);
/** The most draw calls of some frames, and the shadows' part of them. */
const cost = (page, n = 40) => page.evaluate((k) => new Promise((done) => {
  const r = window.__qa.app.renderer, all = [];
  const f = () => {
    const s = r.frameStats();
    all.push([s.calls, s.shadowCalls, s.triangles]);
    if (all.length < k) requestAnimationFrame(f);
    else {
      all.sort((a, b) => a[0] - b[0]);
      done({ most: all[all.length - 1][0], middle: all[k >> 1][0], shadow: Math.max(...all.map((a) => a[1])), triangles: Math.max(...all.map((a) => a[2])) });
    }
  };
  requestAnimationFrame(f);
}), n);

try {
  for (const [name, size] of [['1280x720', { width: 1280, height: 720 }], ['568x320', { width: 568, height: 320 }]]) {
    console.log(name);
    const page = await open(size, 'high');
    const shot = async (what) => shots && page.screenshot({ path: `${shots}/${name}-${what}.png` });
    // The buttons of the page are not the game's.
    await page.addStyleTag({ content: '#others { display: none !important; }' });
    check(await drawn(page, 10), 'the cast is drawn', JSON.stringify(await stats(page)));
    await shot('all');

    // Everybody stands on the ground they are over, or is on a bull, in the air, or jumping.
    const feet = await page.evaluate(() => {
      const { view, cast } = window.__others, { stream } = window.__qa.app;
      return [...view.figures.values()].filter((f) => f.shown >= 1 && !/rides|flies|jumps/.test(cast[f.person.slot].does)).map((f) => +(f.root.position.y - stream.heightAt(f.root.position.x, f.root.position.z)).toFixed(3));
    });
    check(feet.length >= 6 && feet.every((h) => Math.abs(h) < 0.06), 'whoever walks or stands has their feet on the ground', feet.join(', '));

    // A closer look, with a camera of its own: the page draws one frame for it and takes the picture.
    const look = async (what, who, { dist = 4.2, yaw = 0.5, up = 1.7, wait = null } = {}) => {
      if (wait && !(await page.waitForFunction(wait, who, { timeout: 20000, polling: 'raf' }).then(() => true, () => false))) return false;
      const url = await page.evaluate(([i, d, y, u]) => {
        const r = window.__qa.app.renderer, f = [...window.__others.view.figures.values()].find((x) => x.person.slot === i);
        if (!f) return null;
        const cam = r.camera.clone(), p = f.root.position, a = f.root.rotation.y + y;
        cam.fov = 40;
        cam.updateProjectionMatrix();
        cam.position.set(p.x + Math.sin(a) * d, p.y + u, p.z + Math.cos(a) * d);
        cam.lookAt(p.x, p.y + Math.min(u, 1.7) * 0.6, p.z);
        cam.updateMatrixWorld(true);
        r.renderer.render(r.scene, cam);
        return r.renderer.domElement.toDataURL('image/png');
      }, [who, dist, yaw, up]);
      if (url && shots) (await import('node:fs')).writeFileSync(`${shots}/${name}-${what}.png`, Buffer.from(url.split(',')[1], 'base64'));
      return url !== null;
    };
    if (name === '1280x720') {
      check(await look('walk', WALKER), 'a closer look at the walker');
      check(await look('run', RUNNER), 'at the runner');
      check(await look('trot', TROT, { dist: 7, up: 2.8, yaw: 1 }), 'at the bull at a trot');
      check(await look('gallop', GALLOP, { dist: 7, up: 2.8, yaw: 1 }), 'at the bull at a gallop');
      check(await look('fly', FLYER, { dist: 8, up: 1, yaw: 1 }), 'at the flyer');
      check(await look('jump', JUMPER, { wait: (i) => { const f = [...window.__others.view.figures.values()].find((x) => x.person.slot === i); return f && f.root.position.y - window.__qa.app.stream.heightAt(f.root.position.x, f.root.position.z) > 0.7; } }), 'at the jumper');
      const half = (i) => { const f = [...window.__others.view.figures.values()].find((x) => x.person.slot === i); return f && f.shown > 0.35 && f.shown < 0.65; };
      check(await look('fade', LEAPER, { wait: half }), 'at somebody fading for a jump');
      check(await look('fade-far', COMES, { wait: half }), 'at somebody who leaves');
      for (const [who, label] of [[WAVER, 'wave'], [FRIEND, 'wave-friend']]) {
        await page.waitForFunction((i) => { const f = [...window.__others.view.figures.values()].find((x) => x.person.slot === i); return f && f.waving < 0 && f.shown >= 1; }, who, { timeout: 20000, polling: 'raf' }).catch(() => {});
        await page.evaluate((i) => window.__others.pretended.wave(i), who);
        for (const at of [0.3, 0.7, 1.1, 1.5]) check(await look(`${label}-${at}`, who, { yaw: 0.2, wait: `(() => { const f = [...window.__others.view.figures.values()].find((x) => x.person.slot === ${who}); return f && f.waving >= ${at}; })()` }), `${label}, ${at} s in`);
      }
      await page.evaluate((i) => window.__others.pretended.wave(i), TROT);
      check(await look('wave-riding', TROT, { dist: 7, up: 2.8, yaw: 0.6, wait: `(() => { const f = [...window.__others.view.figures.values()].find((x) => x.person.slot === ${TROT}); return f && f.waving >= 0.8; })()` }), 'a wave from the saddle');
    }
    await page.evaluate(() => window.__others.cast.forEach((_, i) => window.__others.pretended.wave(i)));
    await page.waitForTimeout(700);
    await shot('all-wave');

    // A line that comes later and stays so: whoever moves all the time is never seen standing.
    for (const late of [900, 2000]) {
      const seen = await page.evaluate(([ms, who]) => new Promise((done) => {
        const { view, pretended } = window.__others, began = performance.now(), out = { frames: 0, standing: 0, hop: 0 };
        pretended.late = ms;
        const last = new Map();
        const f = () => {
          const t = performance.now() - began;
          // The wait for the first late message, and the jump of the shown time to it.
          if (t > ms + 1000) for (const x of view.figures.values()) {
            if (!who.includes(x.person.slot)) continue;
            out.frames++;
            if (x.person.now.anim === 0 || x.person.now.speed === 0) out.standing++;
            const p = x.root.position, was = last.get(x);
            if (was) out.hop = Math.max(out.hop, Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) / (t - was.t));
            last.set(x, { x: p.x, y: p.y, z: p.z, t });
          }
          if (t < ms + 7000) requestAnimationFrame(f);
          else done(out);
        };
        f();
      }), [late, [WALKER, RUNNER, TROT, FLYER]]);
      check(seen.frames > 100 && seen.standing === 0, `on a line ${late / 1000} s late, whoever moves is never standing`, `${seen.standing} of ${seen.frames}; the fastest ${(seen.hop * 1000).toFixed(1)} m/s`);
      if (late === 900) await shot('late');
    }
    await page.evaluate(() => (window.__others.pretended.late = 0));
    await page.waitForTimeout(2500);

    // The line breaks: they are gone at once, all of them, and come back with it.
    await page.evaluate(() => window.__others.pretended.lose(2));
    await page.waitForTimeout(500);
    check((await stats(page)).figures === 0, 'a lost line takes everybody away');
    await page.waitForTimeout(1600);
    check(await drawn(page, 10), 'and they come back with it');
    check(page.errors.length === 0, 'no error in the console', page.errors.join(' | '));
    await page.close();
  }

  console.log('draw calls, 1280x720');
  const table = [];
  for (const quality of ['high', 'medium', 'low']) {
    const page = await open({ width: 1280, height: 720 }, quality, '&people=0');
    const want = { high: 12, medium: 8, low: 4 }[quality];
    // The market is the fullest place: there, looking where most is to be seen, the others leave out who does not fit. The valley comes last, for what follows.
    for (const [place, x, z] of [['market', 760, 224], ['valley', 250, 200]]) {
      await page.evaluate(([px, pz]) => {
        const { pretended } = window.__others;
        pretended.count = 0;
        pretended.riding = false;
        window.__qa.teleport(px, pz);
      }, [x, z]);
      await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 60000 });
      await page.waitForTimeout(8000);
      const face = async (yaw) => {
        await page.evaluate((y) => {
          const { rig } = window.__qa.app;
          rig.yaw = y;
          rig.pitch = -0.08;
        }, yaw);
        await page.frames_(20);
      };
      const ways = [];
      for (let i = 0; i < (place === 'market' ? 12 : 1); i++) {
        await face(Math.PI + (i * Math.PI) / 6);
        ways.push([(await cost(page, 10)).middle, Math.PI + (i * Math.PI) / 6]);
      }
      await face(ways.sort((a, b) => b[0] - a[0])[0][1]);
      const none = await cost(page);
      // Everybody in the picture at once, none of them coming or going, first as they are, then all in the saddle.
      await page.evaluate(() => {
        const { cast, pretended, face } = window.__others;
        face();
        cast.forEach((a, i) => {
          const ax = ((i % 4) - 1.5) * 3, az = -8 - Math.floor(i / 4) * 4;
          a.waves = 0;
          a.at = (t) => ({ x: ax + Math.sin(t + i), z: az, yaw: Math.cos(t + i) > 0 ? Math.PI / 2 : -Math.PI / 2, anim: 1 });
        });
        pretended.count = 12;
      });
      check(await drawn(page, want), `${quality}, ${place}: ${want} are drawn`, JSON.stringify(await stats(page)));
      await page.waitForTimeout(500);
      const walk = await cost(page);
      if (shots) await page.screenshot({ path: `${shots}/cost-${quality}-${place}-walk.png` });
      await page.evaluate(() => (window.__others.pretended.riding = true));
      if (place === 'valley') await page.waitForFunction((n) => window.__others.view.stats().riding >= n && window.__others.view.stats().whole >= n, want, { timeout: 60000, polling: 100 });
      await page.waitForTimeout(3000);
      const ride = await cost(page), riders = (await stats(page)).riding;
      if (shots) await page.screenshot({ path: `${shots}/cost-${quality}-${place}-ride.png` });
      table.push([`${quality}, ${place}`, none, walk, ride, riders]);
      check(walk.most <= DRAW_CALLS, `${quality}, ${place}: ${want} on foot stay within ${DRAW_CALLS} draw calls`, String(walk.most));
      check(ride.most <= DRAW_CALLS && riders >= Math.min(want, 4), `${quality}, ${place}: ${riders} of ${want} riders stay within ${DRAW_CALLS} draw calls`, String(ride.most));
    }
    // The game's own frame, without the wait for the display.
    const js = await page.evaluate(() => new Promise((done) => {
      const { view } = window.__others, own = view.update.bind(view), all = [];
      view.update = (...a) => { const t = performance.now(); own(...a); all.push(performance.now() - t); if (all.length === 120) { view.update = own; all.sort((x, y) => x - y); done({ middle: all[60], late: all[114] }); } };
    }));
    console.log(`       ${quality}: the view's own time a frame with ${want} riders, middle ${js.middle.toFixed(2)} ms, 95th of 100 ${js.late.toFixed(2)} ms`);
    if (quality === 'high') {
      // In the village fountain (src/content/world/fountain.ts) its floor carries everybody a little over the water: they are drawn as deep in it as this player.
      await page.evaluate(() => {
        const { app, teleport } = window.__qa, { pretended, cast } = window.__others, x = 254, z = 77.6, floor = 13.5 + 1.32;
        teleport(x, z + 7);
        pretended.riding = false;
        pretended.count = 2;
        pretended.stage = { x, z, turn: 0 };
        const stands = (dx, dz, anim) => () => ({ x: dx, z: dz, yaw: 0, anim, up: floor - (app.stream.heightAt(x + dx, z + dz) ?? 0) });
        cast[0].at = stands(-2.6, 1.2, 0);
        cast[1].at = stands(2.6, 1.2, 4);
      });
      await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 60000 });
      await page.evaluate(() => Object.assign(window.__qa.app.sim.playerEntity(0).tf.pos, { x: 254, y: 15.4, z: 80.6 }));
      const deep = () => page.evaluate(() => {
        const { sim, player } = window.__qa.app, me = sim.playerEntity(0).tf.pos, { figures } = window.__others.view, all = [...figures.values()];
        return { feet: me.y, me: me.y - player.root.position.y, walker: all[0] && 14.82 - all[0].root.position.y, bull: all[1]?.bull && 14.82 - all[1].bull.view.root.position.y };
      });
      await drawn(page, 2);
      await page.waitForTimeout(2500);
      const d = await deep();
      check(d.me > 0.2 && Math.abs(d.walker - d.me) < 0.03 && Math.abs(d.bull - d.me) < 0.06, 'others stand as deep in the fountain as this player, also with the bull', Object.entries(d).map(([k, v]) => `${k} ${v?.toFixed(2)}`).join(', '));
      if (shots) await page.screenshot({ path: `${shots}/fountain.png` });
      // What the room is told about a rider: the ground under the bull, not the saddle. As in tests/e2e/mount.mjs.
      const prompt = (re) => page.waitForFunction((src) => new RegExp(src).test(window.__qa.state().prompt ?? ''), re, { timeout: 30000, polling: 100 }).then(() => true, () => false);
      await page.evaluate(() => window.__qa.teleport(272, 55.6));
      await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 60000 });
      check(await prompt('Ride Pepe Bull'), 'the bull offers a ride');
      await page.press('y');
      const riding = await page.waitForFunction(() => window.__qa.app.sim.playerEntity(0).riding?.state === 'riding', null, { timeout: 20000, polling: 100 }).then(() => true, () => false);
      await page.frames_(30);
      const rider = await page.evaluate(() => {
        const { sim, stream, player } = window.__qa.app, p = sim.playerEntity(0), b = sim.entities.find((e) => e.mount);
        return { drawn: player.root.position.y, rider: p.tf.pos.y, bull: b.tf.pos.y, ground: stream.heightAt(p.tf.pos.x, p.tf.pos.z), apart: Math.hypot(p.tf.pos.x - b.tf.pos.x, p.tf.pos.z - b.tf.pos.z) };
      });
      check(riding && Math.abs(rider.rider - rider.ground) < 0.2 && Math.abs(rider.rider - rider.bull) < 0.1 && rider.apart < 0.1, "a rider's position is the ground under the bull", `rider ${rider.rider.toFixed(2)}, bull ${rider.bull.toFixed(2)}, ground ${rider.ground.toFixed(2)}, ${rider.apart.toFixed(2)} m apart; the body is drawn at ${rider.drawn.toFixed(2)}`);
    }
    check(page.errors.length === 0, `${quality}: no error in the console`, page.errors.join(' | '));
    await page.close();
  }
  console.log('\n  quality, place    nobody (most, shadows)   walking   riding (how many)   triangles: nobody / walking / riding');
  for (const [q, n, w, r, riders] of table) console.log(`  ${q.padEnd(16)}  ${n.most} (${n.shadow})   ${w.most} (${w.shadow})   ${r.most} (${r.shadow}), ${riders}   ${[n, w, r].map((c) => Math.round(c.triangles / 1000) + 'k').join(' / ')}`);
} catch (err) {
  failures++;
  console.log(`  FAIL ${err instanceof Error ? err.stack : err}`);
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `${failures} failed` : 'all ok');
process.exit(failures ? 1 : 0);
