/**
 * Waving and "Players nearby" in the running game: tools/qa/greet.html with its pretended people and its
 * pretended hub. At five screen sizes, by touch, by pad and by keys: the prompt, a short and a long press,
 * a tap on "Totem" that is no wave, the bubble over whoever waves and the line for one behind you;
 * then the pause menu's list, asking to be friends, a block that fails and one that works, a report, a
 * second press that comes too soon, the way back, and who comes while the list is open. Measures that
 * everything to press is at least 44 px and is hit in its middle.
 *
 *   node tests/e2e/greet.mjs [--shots dir] [--gpu] [--only 568x320]
 *
 * By hand, not in `test:e2e`. `--gpu` draws with this machine's own GPU (macOS).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const shots = opt('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const EPOCH = readFileSync('src/save/dataEpoch.ts', 'utf8').match(/DATA_EPOCH = '([^']+)'/)[1];
/** The last one is a screen with a mouse. */
const SCREENS = [['568x320', true], ['667x375', true], ['320x568', true], ['390x844', true], ['1280x720', true], ['1280x720', false]].filter(([size]) => !opt('--only') || opt('--only') === size);

process.env.SOW_LOCAL_SAVE = '0';
const server = await createServer({ server: { port: 5242, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: args.includes('--gpu') ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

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

/** A game on the page, in the valley, with the stranger in front of the player. */
async function open(size, coarse, query = '') {
  const [width, height] = size.split('x').map(Number);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: coarse && width < 1000 ? 2 : 1, hasTouch: coarse, isMobile: coarse });
  const page = await context.newPage(), errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(padInit);
  await page.addInitScript((kept) => (window.__kept = kept), { 'sow.epoch': EPOCH, 'sow.settings': JSON.stringify({ quality: 'medium' }) });
  const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const pad = async (name, ms = 60) => {
    await page.evaluate((n) => window.__pad.set(n, true), name);
    await page.waitForTimeout(ms);
    await frames(1);
    await page.evaluate((n) => window.__pad.set(n, false), name);
    await frames(2);
  };
  await page.goto(`${server.resolvedUrls.local[0]}tools/qa/greet.html?localsave=0${query}`);
  await page.addStyleTag({ content: '#greet { display: none !important; }' });
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 120000 });
  await pad('down');
  await pad('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 60000 });
  await page.waitForTimeout(500);
  await pad('a');
  await pad('a');
  await page.waitForFunction(() => window.__greet, null, { timeout: 120000 });
  await page.evaluate(() => {
    const { rig } = window.__qa.app, g = window.__greet;
    rig.yaw = Math.PI;
    rig.pitch = -0.12;
    // The crowd comes later.
    g.crowd = g.cast.slice(5).map((a) => a.at);
    for (const a of g.cast.slice(5)) a.at = () => null;
    g.pretended.count = 14;
  });
  await frames(20);
  await page.evaluate(() => window.__greet.face());
  return { page, frames, pad, errors, size, coarse, cdp: coarse ? await context.newCDPSession(page) : null, close: () => context.close() };
}

/** The middle of what `find` gives on the page, or null. */
const middle = (page, find, arg) => page.evaluate(([src, a]) => {
  const e = new Function('a', `return (${src})(a)`)(a);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, [find.toString(), arg]);

/** The same acts by finger, pad and keyboard. */
function hands(g, device) {
  const { page, frames, pad } = g;
  const touch = (type, points) => g.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ id: 1, radiusX: 8, radiusY: 8, force: 1, ...p })) });
  const finger = async (p, ms = 70) => {
    await touch('touchStart', [p]);
    await page.waitForTimeout(ms);
    await touch('touchEnd', [p]);
  };
  const at = (row) => middle(page, (id) => { const e = [...document.querySelectorAll('.screen.active [data-row]')].find((b) => b.dataset.row === id); e?.scrollIntoView({ block: 'nearest' }); return e; }, row);
  const focused = () => page.evaluate(() => window.__qa.app.nav.focused()?.dataset.row ?? window.__qa.app.nav.focused()?.textContent ?? null);
  const key = async (name, ms = 60) => {
    await page.keyboard.press(name, { delay: ms });
    await frames(2);
  };
  const press = { gamepad: { ok: () => pad('a', 30), back: () => pad('b'), down: () => pad('down', 40), pause: () => pad('start') }, keyboard: { ok: () => key('Enter', 30), back: () => key('Escape'), down: () => key('ArrowDown', 40), pause: () => key('Escape') } }[device];
  const to = async (want) => {
    for (let i = 0; i < 40 && (await focused()) !== want; i++) await press.down();
    if ((await focused()) !== want) throw new Error(`no way to "${want}" by ${device}: on "${await focused()}"`);
  };
  return {
    focused,
    finger,
    to: device === 'touch' ? null : to,
    interact: async (ms) => {
      if (device === 'gamepad') return pad('y', ms);
      if (device === 'keyboard') return key('KeyF', ms);
      const p = await middle(page, () => document.querySelector('.interact-prompt.active'));
      if (!p) throw new Error('no prompt to tap');
      await finger(p, ms);
      await frames(2);
    },
    pause: async () => {
      if (press) return press.pause();
      const p = await middle(page, () => [...document.querySelectorAll('[data-touch="pause"]')].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'));
      await finger(p);
      await frames(3);
    },
    /** A press on a row, or on a button of the pause menu by what it says. Gives how long it took from the first press to the last (ms). */
    row: async (id, times = 1) => {
      const p = press ? await to(id) : (await at(id)) ?? (await middle(page, (text) => [...document.querySelectorAll('.screen.active button')].find((b) => b.textContent === text), id));
      if (p === null) throw new Error(`no "${id}" to tap`);
      const began = Date.now();
      for (let i = 0; i < times; i++) await (press ? press.ok() : finger(p, 40));
      const took = Date.now() - began;
      await frames(3);
      return took;
    },
    back: async () => {
      if (press) return press.back();
      // The pause menu has no cross: Resume is its way back.
      const p = await middle(page, () => [...document.querySelectorAll('.screen.active .touch-back, #screen-pause.active button')].find((b) => b.getClientRects().length));
      if (!p) throw new Error('no cross to tap');
      await finger(p);
      await frames(3);
    },
  };
}

/** What cannot be pressed as it should, on the menu that is up. */
const measure = (page) => page.evaluate(() => {
  const out = [], screen = document.querySelector('.screen.active'), was = screen.scrollTop;
  const all = [...screen.querySelectorAll('[data-nav], .touch-back')].filter((e) => e.getClientRects().length);
  for (const e of all) {
    const name = e.dataset.row ?? e.className;
    if (e.dataset.nav !== undefined) e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (r.width < 43.5 || r.height < 43.5) out.push(`${name} is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    if (r.left < 0 || r.right > innerWidth || r.top < -0.5 || r.bottom > innerHeight + 0.5) out.push(`${name} runs off the screen: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (!hit || !(e === hit || e.contains(hit))) out.push(`${name} is under ${hit?.className}`);
    for (const part of e.querySelectorAll('span')) if (part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline') out.push(`${name}: "${part.textContent}" is cut`);
  }
  // The heading and the note are clear of the cross.
  screen.scrollTop = 0;
  const cross = [...screen.querySelectorAll('.touch-back')].find((e) => e.getClientRects().length)?.getBoundingClientRect();
  if (cross) for (const e of screen.querySelectorAll('h2, .note')) {
    const range = document.createRange();
    range.selectNodeContents(e);
    for (const r of range.getClientRects()) if (r.left < cross.right && cross.left < r.right && r.top < cross.bottom && cross.top < r.bottom) out.push(`${e.tagName} "${e.textContent}" is under the cross`);
  }
  screen.scrollTop = was;
  return { count: all.length, out };
});
const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const rowText = (page, id) => page.evaluate((i) => [...document.querySelectorAll('.screen.active [data-row]')].find((e) => e.dataset.row === i)?.innerText ?? '', id);
const depth = (page) => page.evaluate(() => window.__qa.app.nav.depth);

/** Everything once, by one device. `who`: the stranger in front, one of the cast by number. */
async function tour(g, device, who, newcomers) {
  const { page, frames } = g, h = hands(g, device), name = `${g.size}${g.coarse ? '' : '-desk'}-${device}`;
  const shot = async (what) => shots && page.screenshot({ path: `${shots}/${name}-${what}.png` });
  const prompt = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.interact-prompt.active')?.textContent ?? ''), re, { timeout: 20000, polling: 50 }).then(() => true, () => false);
  const bubble = (on = true) => page.waitForFunction((want) => !!document.querySelector('.wave-bubble.active') === want, on, { timeout: 6000, polling: 'raf' }).then(() => true, () => false);
  console.log(` ${name}`);
  await page.evaluate((i) => {
    const { cast } = window.__greet;
    cast[i].at = () => ({ x: -0.5, z: -3.2, yaw: Math.atan2(0.5, 3.2), anim: 0 });
  }, who);
  // The button that closed the menu for the last device may have moved the player.
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__greet.face());

  if (device === 'touch') {
    // The first finger brings the buttons.
    await page.touchscreen.tap(Math.round(page.viewportSize().width * 0.5), Math.round(page.viewportSize().height * 0.4));
    await page.waitForFunction(() => document.querySelector('.hud.touch.tc-on'), null, { timeout: 20000 });
  }
  // The wave.
  check(await prompt('Wave$'), 'the prompt offers a wave', await text(page, '.interact-prompt'));
  const before = await page.evaluate(() => window.__greet.waved());
  await page.waitForTimeout(450);
  await h.interact(600);
  await page.waitForTimeout(200);
  check((await page.evaluate(() => window.__greet.waved())) === before, 'a long press does not wave');
  check(await prompt('Wave$'), 'and the prompt is back after it');
  await page.waitForTimeout(450);
  await shot('1-prompt');
  if (device === 'touch') {
    // The totem's button is there as well when one is worn.
    await page.evaluate(() => { const r = window.__qa.app.sim.playerEntity(0).progress.relics; window.__totem = r.totem; r.totem = 'totem_elders_hearth'; });
    await frames(4);
    const box = await page.evaluate(() => {
      const seen = [...document.querySelectorAll('[data-touch]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).pointerEvents !== 'none');
      const p = document.querySelector('.interact-prompt.active').getBoundingClientRect();
      const over = seen.filter((e) => !e.matches('.interact-prompt')).filter((e) => { const r = e.getBoundingClientRect(); return r.left < p.right - 1 && p.left < r.right - 1 && r.top < p.bottom - 1 && p.top < r.bottom - 1; });
      return { w: Math.round(p.width), h: Math.round(p.height), left: p.left, right: innerWidth - p.right, over: over.map((e) => e.dataset.touch), totem: seen.some((e) => e.dataset.touch === 'totem') };
    });
    check(box.w >= 44 && box.h >= 43.5 && box.left >= 0 && box.right >= 0 && !box.over.length, 'the prompt can be tapped, clear of the other buttons', JSON.stringify(box));
    await shot('1-prompt-totem');
    const button = (name) => middle(page, (n) => [...document.querySelectorAll(`[data-touch="${n}"]`)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'), name);
    const more = !(await button('totem')) && (await button('more'));
    if (more) await h.finger(more);
    await frames(4);
    const totem = await button('totem');
    if (totem) await h.finger(totem, 80);
    await frames(4);
    check(!!totem && (await page.evaluate(() => window.__greet.waved())) === before, 'a tap on Totem does not wave', totem ? '' : 'no such button');
    if (more) await h.finger(more);
    await page.evaluate(() => (window.__qa.app.sim.playerEntity(0).progress.relics.totem = window.__totem));
    check(await prompt('Wave$'), 'and the prompt is back');
    await page.waitForTimeout(450);
  }
  await h.interact(80);
  check((await page.evaluate(() => window.__greet.waved())) === before + 1, 'a short press waves once');
  check((await page.evaluate(() => window.__qa.app.player.animator.upperClip)) === 'victory', 'and the player is seen to do it');
  check(await bubble(), 'they wave back, and it says so', await text(page, '.wave-bubble'));
  await page.waitForTimeout(250);
  const b = await page.evaluate(() => { const r = document.querySelector('.wave-bubble').getBoundingClientRect(); return [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].map(Math.round); });
  check(b.every((d) => d >= 0), 'the bubble is on the screen', b.join(', '));
  await shot('2-bubble');
  // One behind the camera.
  await page.evaluate(() => { document.querySelector('.feed')?.replaceChildren(); window.__greet.pretended.wave(1); window.__greet.pretended.wave(2); });
  const line = await page.waitForFunction(() => /waves at you/.test(document.querySelector('.feed')?.textContent ?? ''), null, { timeout: 9000, polling: 50 }).then(() => true, () => false);
  check(line, 'one behind you is a line at the side', await text(page, '.feed'));
  await shot('3-line');

  // The list.
  await h.pause();
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-pause', null, { timeout: 10000 });
  await page.waitForTimeout(450);
  await shot('4-pause');
  await h.row('Players nearby');
  check((await page.evaluate(() => window.__qa.state().screen)) === 'screen-players', 'the pause menu opens the list');
  const good = async (what) => { const m = await measure(page); check(m.count > 1 && !m.out.length, `${what}: ${m.count} to press`, m.out.slice(0, 5).join('; ')); };
  await good('the list');
  await shot('5-list');
  // People come: whoever was there stays there, and so does the focus.
  if (h.to) await h.to('player-1');
  const held = await page.evaluate(() => { const s = document.querySelector('.screen.active'); s.scrollTop = Math.min(30, s.scrollHeight); return { top: s.scrollTop, rows: [...s.querySelectorAll('[data-row] .name')].map((e) => e.textContent) }; });
  await page.evaluate((who_) => { const { cast, crowd } = window.__greet; for (const i of who_) cast[i].at = crowd[i - 5]; }, newcomers);
  await page.waitForFunction((n) => document.querySelectorAll('.screen.active [data-row]').length > n, held.rows.length, { timeout: 8000 }).catch(() => {});
  const now = await page.evaluate(() => { const s = document.querySelector('.screen.active'); return { top: s.scrollTop, rows: [...s.querySelectorAll('[data-row] .name')].map((e) => e.textContent) }; });
  check(JSON.stringify(now.rows.slice(0, held.rows.length - 1)) === JSON.stringify(held.rows.slice(0, -1)) && now.top === held.top, 'who comes is added below, and nothing moves', `${held.rows.length - 1} then ${now.rows.length - 1}, scrolled ${held.top} then ${now.top}`);
  if (h.to) check((await h.focused()) === 'player-1', 'the focus stays', String(await h.focused()));
  await good('the longer list');
  await shot('6-list-long');

  // One person, by a double press: the second does nothing.
  const front = await page.evaluate((i) => `player-${window.__greet.greeting.screen.rows.findIndex((row) => row.u === window.__greet.idOf(i))}`, who);
  // As the crow flies: they stand down the slope.
  const away = await page.evaluate((i) => {
    const { room, idOf } = window.__greet, me = window.__qa.app.sim.playerEntity(0).tf.pos, p = room.people.find((x) => x.u === idOf(i)).now;
    return Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z);
  }, who);
  check((await rowText(page, front)).includes(`${Math.round(away)} m ahead of you`), 'the list says where they are', `${(await rowText(page, front)).replaceAll('\n', ' / ')}; ${away.toFixed(2)} m`);
  // On a busy computer the second one can come late, and then it counts.
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(450);
    if ((await h.row(front, 2)) < 380) break;
    await page.evaluate((k) => window.__greet.room.unhide(window.__greet.idOf(k)), who);
    await page.evaluate(() => { const { people } = window.__greet.greeting; for (const s of people.list()) people.showAgain(s); });
    while ((await depth(page)) > 2) await h.back();
  }
  check((await depth(page)) === 3 && (await rowText(page, 'hide')).startsWith('Hide for today'), 'a double press opens the person and presses nothing there', await rowText(page, 'hide'));
  await page.waitForTimeout(450);
  await good('the person');
  await shot('7-person');
  await h.row('friends');
  await good('the question');
  await shot('8-ask');
  check((await text(page, '.screen.active .note')).includes("You will both see each other's name."), 'it says that both see the name');
  await page.waitForTimeout(450);
  await h.row('yes');
  check((await rowText(page, 'friends')).includes('Request sent.'), 'the request is sent');
  await shot('9-sent');
  await page.waitForTimeout(450);

  // A block without a network, and again with one.
  await page.evaluate(() => window.__greet.says('offline'));
  await h.row('block');
  await good('the block question');
  await shot('10-block');
  await page.waitForTimeout(450);
  await h.row('yes');
  const failed = await rowText(page, 'block');
  check(/may or may not be blocked/.test(failed) && /You do not see them/.test(failed) && (await page.evaluate((i) => window.__greet.room.people.every((p) => p.slot !== i), who)), 'a block that did not get through says so, and they are gone all the same');
  check(await page.evaluate((i) => ![...window.__greet.view.figures.keys()].some((p) => p.u === window.__greet.idOf(i)), who), 'also from the picture behind the menu');
  await shot('11-block-failed');
  await page.evaluate(() => window.__greet.says(null));
  await page.waitForTimeout(450);
  await h.row('report');
  await good('the reasons');
  await shot('12-report');
  let picked = '';
  await page.waitForTimeout(450);
  for (const id of ['spam', 'hate', 'name', 'other']) if ((picked = id) && (await h.row(id, 2)) < 380) break;
  check((await depth(page)) === 4 && (await rowText(page, picked)).includes('Press again'), 'a double press sends no report');
  await shot('13-report-again');
  await h.back();
  check((await depth(page)) === 3, 'back works');
  await page.waitForTimeout(450);
  await h.row('block');
  await page.waitForTimeout(450);
  await h.row('yes');
  check((await rowText(page, 'block')).includes('Blocked'), 'a block that got through says so');
  await good('the blocked person');
  await shot('14-blocked');
  await h.back();
  check((await page.evaluate(() => window.__qa.state().screen)) === 'screen-players', 'back to the list');
  if (h.to) check((await h.focused()) === front, 'on the row it came from', String(await h.focused()));
  await shot('15-list-blocked');
  await h.back();
  check((await page.evaluate(() => window.__qa.state().screen)) === 'screen-pause', 'and back to the pause menu');
  await h.back();
  await page.waitForFunction(() => window.__qa.state().state === 'playing', null, { timeout: 5000 }).catch(() => {});
  check((await page.evaluate(() => window.__qa.state().state)) === 'playing', 'and on with the game');
  await page.evaluate(() => { for (const a of window.__greet.cast.slice(5)) a.at = () => null; });
}

try {
  for (const [size, coarse] of SCREENS) {
    const g = await open(size, coarse);
    try {
      if (coarse) await tour(g, 'touch', 0, [7, 8]);
      await tour(g, 'gamepad', 5, [9, 10]);
      await tour(g, 'keyboard', 6, [11, 12, 13]);
      check(g.errors.length === 0, 'no error in the console', g.errors.join(' | '));
    } catch (err) {
      failures++;
      console.log(`  FAIL ${err instanceof Error ? err.stack : err}`);
      if (shots) await g.page.screenshot({ path: `${shots}/${size}-failed.png` });
    }
    await g.close();
  }
  // A guest, and a visit that is over, on the smallest screen.
  if (!opt('--only') || opt('--only') === '320x568') {
    const g = await open('320x568', true, '&guest=1'), h = hands(g, 'touch');
    await g.page.waitForFunction(() => /Wave/.test(document.querySelector('.interact-prompt.active')?.textContent ?? ''), null, { timeout: 20000 });
    await h.interact(500);
    await h.pause();
    await g.page.waitForTimeout(900);
    await h.row('Players nearby');
    await g.page.waitForTimeout(450);
    await h.row('player-0');
    await g.page.waitForTimeout(450);
    await h.row('friends');
    check((await depth(g.page)) === 3 && (await rowText(g.page, 'friends')).includes('guests cannot have friends'), 'a guest reads why there are no friends');
    if (shots) await g.page.screenshot({ path: `${shots}/guest.png` });
    await g.page.evaluate(() => window.__greet.over());
    await h.back();
    await g.page.waitForTimeout(600);
    check((await text(g.page, '.screen.active .note')).includes('Your visit from the hub is over'), 'a visit that is over is said on the list, which stays');
    if (shots) await g.page.screenshot({ path: `${shots}/ended.png` });
    await h.back();
    await g.page.waitForTimeout(450);
    const pause = await g.page.evaluate(() => [window.__qa.state().screen, ...document.querySelectorAll('#screen-pause button, #screen-players')].map((e) => e.textContent ?? e));
    // A visit that is over brings Sign in; the hub items stay for as long as the page does.
    check(pause.join() === 'screen-pause,Resume,Journal,Settings,Hub items,Quit to title,Sign in,Return to Hub', 'and then the pause menu has it no more', pause.join());
    if (shots) await g.page.screenshot({ path: `${shots}/ended-pause.png` });
    await h.back();
    await g.page.waitForTimeout(1500);
    check(!(await text(g.page, '.interact-prompt.active')), 'and nobody is left to wave at', await text(g.page, '.interact-prompt.active'));
    await g.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `${failures} failed` : 'all ok');
process.exit(failures ? 1 : 0);
