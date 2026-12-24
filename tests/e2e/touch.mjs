#!/usr/bin/env node
/**
 * The game by touch alone, on a phone-sized page with real multi-touch (Chromium's own touch events, so
 * the browser's gestures, cancels and after-tap mouse events are the real ones):
 *
 *   the yard (`?yard=1`): title → Play → class → run, look and attack with three fingers → sprint past
 *   the rim → block → a cancelled touch, a turned screen and a lost focus each let go → pause → Resume
 *   → a spell → no zoom and no scroll from a double tap or a pinch
 *   Sproutvale: the Soldier fires and aims with one thumb, zooms and reloads; the Wizard takes the well's
 *   emerald, rides the bull, gallops and takes off
 *   the eight districts: every person and shrine is walked up to with the thumb, and the prompt tapped
 *   the menus, from the title to the settings, every tab, a talk, the shop, the shrine and the Brick Phone:
 *   each opens and closes with taps
 *   with everything unlocked, each button of the staff, the gun and the two guns is pressed and must send
 *   its action, a thing is aimed and thrown with one thumb, and the spell wheel moves a spell
 *   the 1v1 arena (`?pvp=1`): move, fire, switch guns, leave
 *
 * At each screen size it also measures the controls: every one at least 44 px, none over another, none
 * off the screen; and in the menus, that a tap in the middle of each button hits that button.
 *
 *   node tests/e2e/touch.mjs [--shots dir] [--only yard|gun|every|bull|towns|menu|arena] [--gpu]
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const shots = opt('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const only = opt('--only');
const LANDSCAPE = { width: 844, height: 390 };
const PORTRAIT = { width: 390, height: 844 };
/** Phones on their side and upright, the smallest still sold, and a tablet. */
const SIZES = [LANDSCAPE, { width: 667, height: 375 }, { width: 932, height: 430 }, { width: 568, height: 320 }, PORTRAIT, { width: 1024, height: 768 }];

const server = await createServer({ server: { port: 5262, strictPort: false, hmr: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: args.includes('--gpu') ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
let failures = 0;
function check(ok, what, detail = '') {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

/** A phone: touch only, two pixels to the CSS pixel, and a handle on its fingers. */
async function phone(path) {
  const context = await browser.newContext({
    viewport: LANDSCAPE, deviceScaleFactor: 1, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
  });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const cdp = await context.newCDPSession(page);
  const down = new Map();
  const point = (id, p) => ({ id, x: p.x, y: p.y, radiusX: 8, radiusY: 8, force: 1 });
  const points = () => [...down.entries()].map(([id, p]) => point(id, p));
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const finger = {
    async down(id, x, y) { down.set(id, { x, y }); await send('touchStart', points()); },
    async move(id, x, y) { down.set(id, { x, y }); await send('touchMove', points()); },
    // `touchEnd` names the fingers that lift, not the ones that stay.
    async up(id) { const p = down.get(id); down.delete(id); if (p) await send('touchEnd', [point(id, p)]); },
    async cancel() { down.clear(); await send('touchCancel', []); },
    // As long as a thumb takes, however slow the frames: a long press is something else.
    async tap(x, y, id = 9) { await finger.down(id, x, y); await page.waitForTimeout(80); await finger.up(id); await frames(2); },
  };
  const frames = (n) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const state = () => page.evaluate(() => window.__qa.state());
  async function until(pred, what, maxFrames = 600) {
    for (let i = 0; i < maxFrames; i += 3) {
      const s = await state();
      if (pred(s)) return s;
      await frames(3);
    }
    throw new Error(`timed out waiting for ${what}`);
  }
  /** The middle of a control on screen, by its `data-touch` name. */
  const at = (name) => page.evaluate((n) => {
    for (const e of document.querySelectorAll(`[data-touch="${n}"]`)) {
      const r = e.getBoundingClientRect();
      if (r.width && getComputedStyle(e).visibility !== 'hidden') return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }
    return null;
  }, name);
  async function button(name) {
    const p = await at(name);
    if (!p) throw new Error(`no "${name}" button on the screen`);
    return p;
  }
  const press = async (name, id = 7) => { const p = await button(name); await finger.tap(p.x, p.y, id); };
  /** Tap a menu button by what it says, as a thumb would: scrolled into view, in its middle. */
  async function tapText(text, selector = '.screen.active button, .screen.active [data-nav], .error-panel.active button') {
    const p = await page.evaluate(([t, sel]) => {
      const e = [...document.querySelectorAll(sel)].find((b) => b.offsetParent && (b.dataset.class === t || b.textContent.trim().startsWith(t)));
      if (!e) return null;
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, [text, selector]);
    if (!p) throw new Error(`no menu button "${text}"`);
    await finger.tap(p.x, p.y);
    await frames(3);
  }
  /** Tap the menu's own way out (ui/MenuNav.ts puts one on every screen that has none to tap). */
  async function tapBack() {
    const back = await page.evaluate(() => { const e = [...document.querySelectorAll('.screen.active .touch-back')].find((b) => b.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    if (back) await finger.tap(back.x, back.y);
    return !!back;
  }
  const shot = async (name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.jpg`, type: 'jpeg', quality: 70 }); };
  await page.goto(`${url}${path}`);
  return { page, finger, frames, state, until, at, button, press, tapText, tapBack, shot, close: () => context.close() };
}
const logged = async (p, kind, what) => (await p.page.evaluate(() => window.__qa.log())).some((e) => e.kind === kind && (!what || e.what === what));
/** The commands' held buttons and stick, as the next tick would take them. */
const command = (p) => p.page.evaluate(() => ({ held: window.__qa.app.commands.held, move: { ...window.__qa.app.commands.move } }));
const still = (c) => c.held === 0 && Math.hypot(c.move.x, c.move.y) === 0;

/** Controls that are too small, over each other or off the screen, at this size. */
const measure = (p) => p.page.evaluate(() => {
  const out = [];
  const box = (e) => e.getBoundingClientRect();
  const name = (e) => e.dataset.touch;
  const all = [...document.querySelectorAll('[data-touch]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).pointerEvents !== 'none');
  for (const e of all) {
    const r = box(e);
    if (r.width < 43.5 || r.height < 43.5) out.push(`${name(e)} is ${r.width.toFixed(0)}×${r.height.toFixed(0)}`);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${name(e)} runs off the screen`);
  }
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (all[i].contains(all[j]) || all[j].contains(all[i])) continue;
    const a = box(all[i]), b = box(all[j]);
    // Round buttons overlap by their circles, not their boxes: compare those where both are round.
    const round = (e, r) => parseFloat(getComputedStyle(e).borderTopLeftRadius) >= Math.min(r.width, r.height) / 2 - 1 || getComputedStyle(e).borderTopLeftRadius === '50%';
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w <= 1 || h <= 1) continue;
    if (round(all[i], a) && round(all[j], b) && Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) >= (a.width + b.width) / 2) continue;
    out.push(`${name(all[i])} is over ${name(all[j])}`);
  }
  for (const e of all) if (!e.textContent.trim() && !e.querySelector('svg, img')) out.push(`${name(e)} is an empty box`);
  // The arena's two bars of text are no controls, but they must not lie under one, or on each other.
  const bars = [...document.querySelectorAll('.arena-top, .arena-status')];
  for (const [i, bar] of bars.entries()) for (const e of [...all, ...bars.slice(i + 1)]) {
    const a = box(bar), b = box(e);
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${bar.className} is under ${name(e) ?? e.className}`);
  }
  return { count: all.length, out };
});
async function sizes(p, what) {
  for (const s of SIZES) {
    await p.page.setViewportSize(s);
    await p.frames(4);
    const m = await measure(p);
    check(m.count > 0 && !m.out.length, `${what} at ${s.width}×${s.height}: ${m.count} controls, all of a size to tap and clear of each other`, m.out.slice(0, 6).join('; '));
    await p.shot(`${what.replace(/\W+/g, '-')}-${s.width}x${s.height}`);
  }
  await p.page.setViewportSize(LANDSCAPE);
  await p.frames(4);
}

/** Every button of the menu on screen, at the small sizes: a tap in its middle hits it, not something over it. */
async function menuTaps(p, what) {
  for (const s of [LANDSCAPE, { width: 667, height: 375 }, { width: 568, height: 320 }, PORTRAIT]) {
    await p.page.setViewportSize(s);
    await p.frames(4);
    const m = await p.page.evaluate(() => {
      const out = [];
      const all = [...document.querySelectorAll('.screen.active button, .screen.active [data-nav]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.disabled);
      for (const e of all) {
        e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = e.getBoundingClientRect(), name = `"${(e.textContent.trim() || e.className).slice(0, 24)}"`;
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!hit || !e.contains(hit)) out.push(`${name} is under ${hit ? hit.className || hit.tagName : 'nothing on the screen'}`);
        else if (r.height < 39.5) out.push(`${name} is ${r.width.toFixed(0)}×${r.height.toFixed(0)}`);
      }
      return { count: all.length, out };
    });
    check(m.count > 0 && !m.out.length, `${what} at ${s.width}×${s.height}: ${m.count} buttons, each free to tap`, m.out.slice(0, 6).join('; '));
    await p.shot(`${what.replace(/\W+/g, '-')}-${s.width}x${s.height}`);
  }
  await p.page.setViewportSize(LANDSCAPE);
  await p.frames(4);
}

/** On the title, the words of the save and of the account stand over no button and not over the game's name, and all of them can be read. */
async function titleWords(p, what, sizes) {
  for (const [width, height] of sizes) {
    await p.page.setViewportSize({ width, height });
    await p.frames(4);
    const out = await p.page.evaluate(() => {
      const out = [], title = document.querySelector('#screen-title'), name = (e) => `"${e.textContent.slice(0, 24)}"`;
      const words = [...title.querySelectorAll('.save-notice, .hub-chip')], others = [...title.querySelectorAll('.list .btn, .shrine-logo')];
      if (!title.querySelector('.save-notice')) out.push('there are no words');
      for (const w of words) {
        const a = w.getBoundingClientRect();
        if (a.top < 0 || a.left < 0 || a.right > innerWidth || a.bottom > innerHeight || w.scrollHeight > w.clientHeight + 1) out.push(`${name(w)} is cut off`);
        for (const e of [...words, ...others]) {
          const b = e.getBoundingClientRect();
          if (e !== w && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) out.push(`${name(w)} is over ${name(e)}`);
        }
      }
      return out;
    });
    check(!out.length, `${what} at ${width}×${height}: the words stand clear`, out.join('; '));
    await p.shot(`${what.replace(/\W+/g, '-')}-${width}x${height}`);
  }
  await p.page.setViewportSize(LANDSCAPE);
  await p.frames(4);
}

/** From the title into the game. `look`: called on the title and the class screen on the way. */
async function toPlay(p, cls, look) {
  await p.page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  const s = await p.state();
  check(s.device === 'touch', 'a phone starts on touch, before any touch', s.device);
  check(!(await p.page.evaluate(() => /no touch controls/i.test(document.body.textContent))), 'the title does not say touch is missing');
  await look?.('the title');
  // The hub's own buttons come in a moment after the title and move the others: a tap waits until they are there.
  await p.page.waitForFunction(() => { const { hubLink, hubItems } = window.__qa.app; return hubLink?.settled && (hubItems || typeof hubLink.api?.getInventory !== 'function'); }, null, { timeout: 60000 });
  await p.frames(4);
  await p.tapText('Play');
  await p.page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await look?.('the classes');
  if (cls) await p.tapText(cls, `[data-class="${cls}"]`);
  await p.tapText('Begin');
  await p.page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.state().groundWait, null, { timeout: 240000 });
  await p.page.waitForFunction(() => [...document.querySelectorAll('[data-touch="jump"]')].some((e) => e.getClientRects().length), null, { timeout: 60000 });
  await p.frames(10);
}

async function yard() {
  console.log('The yard, with the staff');
  const p = await phone('?yard=1');
  await toPlay(p);
  const before = await p.state();
  // Three fingers at once: run, look round, and swing.
  await p.finger.down(1, 120, 280);
  await p.finger.move(1, 120, 230);
  await p.finger.down(2, 560, 130);
  for (let x = 560; x <= 620; x += 12) await p.finger.move(2, x, 130);
  await p.page.evaluate(() => window.__qa.log(true));
  await p.frames(6);
  const light = await p.button('light');
  await p.finger.down(3, light.x, light.y);
  await p.frames(6);
  await p.finger.up(3);
  await p.frames(12);
  let s = await p.state();
  const ran = Math.hypot(s.player.pos.x - before.player.pos.x, s.player.pos.z - before.player.pos.z);
  check(ran > 0.4, 'one finger runs', `${ran.toFixed(2)} m`);
  check(Math.abs(s.camYaw - before.camYaw) > 0.1, 'a second turns the camera at the same time', `${(s.camYaw - before.camYaw).toFixed(2)} rad`);
  check(await logged(p, 'attackStart'), 'and a third attacks');
  check(Math.hypot((await command(p)).move.x, (await command(p)).move.y) > 0.8, 'lifting the third leaves the first running');
  await p.shot('yard-three-fingers');
  await p.finger.up(2);

  const SPRINT = 1 << 1;
  const sprintBit = await p.page.evaluate(async () => (await import('/src/sim/commands.ts')).BTN.sprint).catch(() => SPRINT);
  await p.finger.move(1, 120, 190);
  await p.frames(3);
  check(((await command(p)).held & sprintBit) !== 0, 'pushing past the rim sprints');
  await p.shot('yard-sprint');

  // Let go, each way the browser can take a touch from us.
  const hold = async () => {
    await p.finger.down(1, 120, 280);
    await p.finger.move(1, 120, 230);
    const b = await p.button('block');
    await p.finger.down(4, b.x, b.y);
    await p.frames(4);
    return !still(await command(p));
  };
  await p.finger.up(1);
  check(await hold(), 'block and the stick are held together');
  await p.finger.cancel();
  await p.frames(3);
  check(still(await command(p)), 'a cancelled touch lets go of everything');
  check(await hold(), 'held again');
  await p.page.setViewportSize(PORTRAIT);
  await p.frames(6);
  check(still(await command(p)), 'turning the screen lets go of everything');
  await p.finger.up(1);
  await p.finger.up(4);
  await p.page.setViewportSize(LANDSCAPE);
  await p.frames(6);
  check(await hold(), 'and after turning back the fingers work');
  await p.page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await p.frames(4);
  s = await p.state();
  check(s.state === 'paused' && still(await command(p)), 'losing focus pauses and lets go', s.state);
  await p.shot('yard-pause');
  // Both fingers are still on the glass: a third works the menu, and what they held stays let go.
  await p.tapText('Resume');
  await p.frames(4);
  s = await p.state();
  check(s.state === 'playing' && still(await command(p)), 'Resume plays on under another finger, with nothing held', s.state);
  await p.finger.up(1);
  await p.finger.up(4);

  // Pause while the other thumb is still on the stick.
  await p.finger.down(1, 120, 280);
  await p.finger.move(1, 120, 230);
  await p.frames(3);
  await p.press('pause');
  await p.frames(4);
  s = await p.state();
  check(s.state === 'paused', 'the pause button works with a thumb on the stick', s.state);
  check(s.screen === 'screen-pause', 'and the same tap presses nothing in the menu under it', String(s.screen));
  await p.finger.up(1);
  await p.tapText('Resume');

  await p.page.evaluate(() => window.__qa.log(true));
  await p.press('spell1');
  for (let i = 0; i < 40 && !(await logged(p, 'castStart')); i++) await p.frames(3);
  check(await logged(p, 'castStart'), 'tapping a spell casts it');

  // The page itself stays put.
  await p.finger.tap(500, 120);
  await p.finger.tap(500, 120);
  await p.finger.down(1, 420, 150);
  await p.finger.down(2, 520, 150);
  for (let i = 0; i < 8; i++) { await p.finger.move(1, 420 - i * 12, 150); await p.finger.move(2, 520 + i * 12, 150); }
  await p.finger.up(1);
  await p.finger.up(2);
  await p.frames(6);
  const view = await p.page.evaluate(() => ({ scale: window.visualViewport.scale, x: window.scrollX, y: window.scrollY, sel: String(window.getSelection()) }));
  check(view.scale === 1 && !view.x && !view.y && !view.sel, 'a double tap and a pinch neither zoom, scroll nor select', JSON.stringify(view));
  await sizes(p, 'staff');
  await p.close();
}

async function gun() {
  console.log('Sproutvale, as the Soldier');
  const p = await phone('');
  await toPlay(p, 'soldier');
  const ammo = () => p.page.evaluate(() => { const r = window.__qa.app.sim.gunRuntime(0)?.runtime; return r ? { mag: r.mag, zoom: r.scopeZoom, reload: r.reloadTicks ?? 0 } : null; });
  const yaw = (await p.state()).camYaw;
  const mag = (await ammo()).mag;
  const fire = await p.button('fire');
  await p.finger.down(3, fire.x, fire.y);
  for (let i = 1; i <= 8; i++) { await p.finger.move(3, fire.x - i * 8, fire.y); await p.frames(2); }
  await p.frames(10);
  const shotAt = await ammo();
  check(shotAt.mag < mag, 'Fire shoots while it is held', `${mag} → ${shotAt.mag}`);
  check(Math.abs((await p.state()).camYaw - yaw) > 0.1, 'and dragging the same thumb aims');
  await p.finger.up(3);
  await p.frames(6);
  const rest = (await ammo()).mag;
  await p.frames(12);
  check((await ammo()).mag === rest, 'lifting it stops');
  await p.press('zoom');
  await p.frames(6);
  check((await ammo()).zoom > 0, 'Zoom zooms');
  await p.press('zoom');
  await p.press('reload');
  for (let i = 0; i < 200 && (await ammo()).mag <= rest; i++) await p.frames(3);
  check((await ammo()).mag > rest, 'Reload reloads', `${(await ammo()).mag}`);
  await sizes(p, 'gun');
  await p.close();
}

/** What each button sends, as the sim's own bits (src/sim/commands.ts). The rest are the screen's own, or tested apart. */
const SENDS = {
  light: 'light', heavy: 'heavy', block: 'block', dodge: 'dodge', jump: 'jump', lock: 'lock', potion: 'potion', callMount: 'callMount',
  spell1: 'spell1', spell2: 'spell2', spell3: 'spell3', spell4: 'spell4', slide: 'slide', dash: 'dash', grapple: 'grapple', totem: 'interact', interact: 'interact',
  fire: 'light', zoom: 'aim', melee: 'melee', reload: 'reload', fireBoth: 'light aim', fireLeft: 'aim', fireRight: 'light', reloadLeft: 'reloadLeft', reloadRight: 'reloadRight',
};

async function every() {
  console.log('Every button, with everything unlocked');
  const p = await phone('');
  await toPlay(p);
  await p.page.evaluate(async () => {
    const { BTN } = await import('/src/sim/commands.ts');
    const { app } = window.__qa, c = app.commands, take = c.onTake;
    window.__sent = 0;
    window.__bits = (names) => names.split(' ').every((n) => (window.__sent & BTN[n]) !== 0);
    c.onTake = (cmd) => { window.__sent |= cmd.pressed; take?.(cmd); };
    const pr = app.sim.playerEntity(0).progress;
    pr.abilities = { slide: true, dash: true, doubleJump: true, grapple: true };
    Object.assign(pr.relics, { totem: 'totem_elders_hearth', owned: ['totem_elders_hearth'] });
    // Two guns are held when a second sidearm is on the bar too.
    Object.assign(pr.inventory, { gun_mg: 1, gun_handgun: 2 });
    pr.weapons = [pr.equipment.staff, 'gun_mg', 'gun_handgun', 'gun_handgun'];
  });
  await p.frames(10);
  const shown = () => p.page.evaluate(() => [...document.querySelectorAll('.hud.touch [data-touch]')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).pointerEvents !== 'none').map((e) => e.dataset.touch));
  const layout = () => p.page.evaluate(() => { const c = window.__qa.app.commands; return c.dualWield ? 'two guns' : c.gunLayout ? 'gun' : 'staff'; });
  for (const [slot, weapon] of [[2, 'gun'], [3, 'two guns'], [1, 'staff']]) {
    await p.press(`slot${slot}`);
    for (let i = 0; i < 100 && (await layout()) !== weapon; i++) await p.frames(3);
    check((await layout()) === weapon, `tapping weapon slot ${slot} takes the ${weapon} in hand`, await layout());
    await p.frames(20);
    // It may still be open from the weapon before.
    if (!(await p.at('dash'))) await p.press('more');
    await p.frames(4);
    check(!!(await p.at('dash')), `${weapon}: More opens`);
    await sizes(p, `${weapon}, More open`);
    if (!(await p.at('dash'))) await p.press('more');
    await p.frames(4);
    // The bull last: once it stands there, Interact is its prompt.
    if (weapon === 'two guns') check(!!(await p.at('fireLeft')) && !!(await p.at('fireRight')), 'two guns: each has its own Fire button');
    // Not whoever walks up meanwhile: their prompt opens a talk. The other parts tap those.
    const names = (await shown()).filter((n) => SENDS[n] && n !== 'interact').sort((a, b) => (a === 'callMount') - (b === 'callMount'));
    const silent = [];
    for (const n of names) {
      if (!(await p.at(n))) await p.press('more');
      await p.frames(2);
      await p.page.evaluate(() => { window.__sent = 0; });
      if (n === 'totem' && (await p.at('interact'))) continue;
      if (!(await p.at(n))) { silent.push(`${n} is gone`); continue; }
      await p.press(n);
      let ok = false;
      for (let i = 0; i < 20 && !ok; i++) { ok = await p.page.evaluate((b) => window.__bits(b), SENDS[n]); if (!ok) await p.frames(2); }
      if (!ok) silent.push(n);
    }
    check(names.length > 12 && !silent.length, `${weapon}: each of the ${names.length} buttons sends its action`, silent.join(', '));
  }
  // Something to throw into the water: no command of the sim's, so it is asked of the water itself.
  const hand = () => p.page.evaluate(() => { const t = window.__qa.app.stream?.waterEngine?.throwing; return t ? { out: t.thrown.count, kind: t.kind.id } : null; });
  const wet = await p.page.waitForFunction(() => window.__qa.app.stream?.waterEngine?.throwing, null, { timeout: 60000 }).then(() => true, () => false);
  check(wet, 'there is water to throw things into');
  await p.frames(4);
  if (!(await p.at('throw'))) await p.press('more');
  await p.frames(4);
  const had = await hand();
  await p.press('nextThrow');
  await p.frames(6);
  check((await hand()).kind !== had.kind, 'Next takes the next thing in hand', `${had.kind} → ${(await hand()).kind}`);
  const thumb = await p.button('throw'), yaw = (await p.state()).camYaw;
  await p.finger.down(6, thumb.x, thumb.y);
  await p.frames(20);
  for (let x = 0; x <= 60; x += 12) await p.finger.move(6, thumb.x - x, thumb.y);
  await p.frames(10);
  await p.shot('throw-aim');
  check((await hand()).out === had.out && Math.abs((await p.state()).camYaw - yaw) > 0.1, 'holding Throw aims, and dragging it turns');
  await p.finger.up(6);
  let gone = false;
  for (let i = 0; i < 60 && !gone; i++) { gone = (await hand()).out > had.out; if (!gone) await p.frames(2); }
  check(gone, 'letting go throws it');
  await p.shot('throw-gone');
  const out = (await hand()).out;
  await p.finger.down(6, thumb.x, thumb.y);
  await p.frames(20);
  await p.press('more', 8);
  await p.frames(40);
  check(!(await p.at('throw')) && (await hand()).out <= out, 'shutting More under the thumb calls the throw off');
  await p.finger.up(6);
  // The spell wheel: pick, put, done. What was picked to throw is still up over it: its slots must stay in reach.
  const loadout = () => p.page.evaluate(() => window.__qa.app.sim.playerEntity(0).progress.loadout.join());
  const was = await loadout();
  if (!(await p.at('wheel'))) await p.press('more');
  await p.frames(4);
  await p.press('wheel');
  await p.frames(6);
  await sizes(p, 'the spell wheel');
  const free = await p.page.evaluate(() => { const pr = window.__qa.app.sim.playerEntity(0).progress; return pr.attuned.indexOf(pr.loadout[1] ?? pr.attuned[0]) + 1; });
  await p.press(`wheelPick${free}`);
  await p.frames(4);
  await p.press('wheelPut4');
  await p.frames(12);
  check((await loadout()) !== was, 'the spell wheel moves a spell with two taps', `${was} → ${await loadout()}`);
  await p.press('wheel');
  await p.frames(6);
  check(!!(await p.at('light')), 'Done puts the buttons back');
  await p.close();
}

async function bull() {
  console.log('The well and the bull');
  const p = await phone('');
  await toPlay(p);
  // The wishing well has no prompt: Attack at the rim lowers the bucket, and again takes the stone (sim/systems/starwell.ts).
  const stones = () => p.page.evaluate(() => window.__qa.app.sim.playerEntity(0).progress.inventory.staff_starwell ?? 0);
  await p.page.evaluate(() => window.__qa.teleport(241.8, 93.6));
  await p.frames(40);
  await p.until((q) => !q.groundWait, 'the ground at the well', 1500);
  await p.press('light');
  /** Ticks since the bucket began to go down, or null while it hangs. */
  const lowering = () => p.page.evaluate(() => { const { sim } = window.__qa.app, t = sim.playerEntity(0).wellStart; return t === undefined ? null : sim.now - t; });
  check((await lowering()) !== null, 'Attack at the well lowers the bucket');
  for (let i = 0; i < 600 && ((await lowering()) ?? Infinity) < 9.5 * 60; i++) await p.frames(6);
  await p.press('light');
  await p.frames(6);
  check((await stones()) === 1, 'and Attack again takes the emerald');
  // The prompt itself is the button.
  await p.page.evaluate(() => window.__qa.teleport(272, 55.6));
  await p.frames(40);
  await p.until((q) => !q.groundWait && /Ride/.test(q.prompt ?? ''), 'the ride prompt', 1500);
  await p.shot('ride-prompt');
  await p.press('interact');
  await p.until((q) => q.player.riding === 'riding', 'the saddle');
  await p.frames(6);
  check(!!(await p.at('gallop')) && !!(await p.at('charge')) && !(await p.at('dodge')) && !(await p.at('callMount')), 'in the saddle the buttons are the bull\'s');
  await sizes(p, 'riding');
  await p.finger.down(1, 120, 280);
  await p.finger.move(1, 120, 228);
  await p.until((q) => q.player.speed > 8, 'a trot', 900);
  await p.press('gallop');
  const fast = await p.until((q) => q.player.speed > 14, 'a gallop', 900);
  check(fast.player.speed > 14, 'one tap on Gallop gallops', `${fast.player.speed.toFixed(1)} m/s`);
  // Three taps inside the page: on a slow software GPU three round trips are not three quick taps.
  for (let i = 0; i < 6; i++) {
    const j = await p.button('jump');
    for (let k = 0; k < 3; k++) { await p.finger.down(5, j.x, j.y); await p.frames(1); await p.finger.up(5); await p.frames(1); }
    await p.frames(12);
    if (await p.page.evaluate(() => !!window.__qa.app.sim.playerEntity(0).riding?.flight)) break;
  }
  check(await p.page.evaluate(() => !!window.__qa.app.sim.playerEntity(0).riding?.flight), 'three quick taps on Jump take off');
  await p.finger.up(1);
  await p.frames(6);
  await sizes(p, 'flying');
  await p.close();
}

/**
 * Every person and shrine in the eight districts, walked up to with the thumb and tapped. The props round
 * them move whenever a district is rearranged, so this finds a stall or a planter left in the way.
 */
async function towns() {
  console.log('The districts');
  const p = await phone('');
  await toPlay(p);
  await p.page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.god = true; });
  const { tiles } = JSON.parse(readFileSync(new URL('../../src/world/districtLight.json', import.meta.url), 'utf8'));
  for (const [district, x, z, size] of tiles) {
    await p.page.evaluate(([a, b]) => window.__qa.teleport(a, b), [x, z]);
    await p.frames(20);
    await p.until((q) => !q.groundWait && !q.expansion.pending && q.expansion.registered, `the ground in ${district}`, 3000);
    const places = await p.page.evaluate(async ([a, b, r]) => {
      const { WORLD_CONTENT } = await import('/src/content/world/worldContent.ts');
      return [...WORLD_CONTENT.npcs, ...WORLD_CONTENT.shrines]
        // The condor flies: it has no prompt, and answers a shot (sim/systems/condor.ts).
        .filter((e) => e.id !== 'condor' && Math.hypot(e.pos[0] - a, e.pos[2] - b) < r && window.__qa.app.sim.view().locate(e.id))
        .map((e) => ({ id: e.id, yaw: e.yaw ?? 0 }));
    }, [x, z, size * 0.6]);
    console.log(`  -- ${district}: ${places.map((e) => e.id).join(', ') || 'nobody to talk to'}`);
    for (const e of places) {
      const side = await walkUp(p, e);
      check(side !== null, `${district}: ${e.id} can be walked up to`, side ?? 'from no side');
      if (side === null) continue;
      check(!!(await p.at('interact')), `${district}: and ${e.id}'s prompt is there to tap`);
      await p.press('interact');
      const opened = await p.page.waitForFunction(() => document.querySelector('.screen.active'), null, { timeout: 15000 }).then(() => true, () => false);
      check(opened, `${district}: tapping it opens ${e.id}`, String((await p.state()).screen));
      await p.shot(`towns-${e.id}`);
      for (let i = 0; i < 12 && (await p.state()).screen; i++) {
        if (!(await p.tapBack())) await p.page.evaluate(() => [...document.querySelectorAll('.screen.active button')].filter((b) => b.getClientRects().length).at(-1)?.click());
        await p.frames(6);
      }
      check(!(await p.state()).screen, `${district}: and out again`, String((await p.state()).screen));
    }
  }
  await p.close();
}

/** Walk to someone from 4.5 m in front of them, or else from another side. The side it worked from, or null. */
async function walkUp(p, { id, yaw }) {
  for (const [side, turn] of [['the front', 0], ['the left', Math.PI / 2], ['the right', -Math.PI / 2], ['behind', Math.PI]]) {
    const to = await p.page.evaluate((i) => window.__qa.app.sim.view().locate(i), id);
    await p.page.evaluate(([a, b]) => window.__qa.teleport(a, b), [to.x + 4.5 * Math.sin(yaw + turn), to.z + 4.5 * Math.cos(yaw + turn)]);
    await p.frames(20);
    await p.until((q) => !q.groundWait, `the ground by ${id}`, 1500);
    await p.finger.down(1, 120, 280);
    let there = false;
    for (let i = 0; i < 60 && !there; i++) {
      const s = await p.state();
      there = s.interact?.id === id;
      const dx = to.x - s.player.pos.x, dz = to.z - s.player.pos.z, d = Math.hypot(dx, dz) || 1;
      const sin = Math.sin(s.camYaw), cos = Math.cos(s.camYaw);
      // The way there in the camera's space, as the sim turns it back into the world's (`wishDir`).
      const right = (sin * dz - cos * dx) / d, forward = (sin * dx + cos * dz) / d;
      if (!there) await p.finger.move(1, 120 + 46 * right, 280 - 46 * forward);
      await p.frames(4);
    }
    await p.finger.up(1);
    await p.frames(4);
    if (there && (await p.state()).interact?.id === id) return side;
  }
  return null;
}

async function menu() {
  console.log('The menu');
  const p = await phone('');
  await p.page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  // Up to five buttons leave room for the game's name on the smallest phone too, whatever the title says. With the browser's bars the words go first.
  for (const [what, save, words, items] of [
    ['the title with a save and a word about it', true, 'Your save is from a newer version of the game; loaded the backup.', false],
    ['the title without a save and a word about it', false, "Your hub save couldn't be read yet. If you start a new game, you'll be asked before it replaces a save your account already has.", false],
    ['the title of a new account', false, 'You are signed in. The game you played before stays on this device, not in your account.', true],
  ]) {
    await p.page.evaluate(([can, text, hubItems]) => {
      const { menus } = window.__qa.app;
      delete menus.setSave;
      delete menus.setHub;
      menus.setSave(can, text);
      menus.setHub({ status: 'connected', label: 'wandering-sproutling', error: '', owner: 'account', sync: 'synced', items: hubItems });
      // The page is still finding out who plays, and would put its own words here. The reload ends this.
      menus.setSave = menus.setHub = () => {};
    }, [save, words, items]);
    await titleWords(p, what, [[320, 480], [375, 667], [568, 320], [320, 568]]);
    await p.page.setViewportSize({ width: 320, height: 568 });
    await p.frames(4);
    check(await p.page.evaluate(() => { const r = document.querySelector('#screen-title .shrine-logo').getBoundingClientRect(); return r.height > 0 && r.top >= 0; }), `${what} at 320×568: the game's name is there`);
  }
  // Every button the title can have, and the longest it has to say. A visit that really ends needs a hub (tests/hub/accountVisit.test.ts).
  await p.page.evaluate(() => {
    const { menus } = window.__qa.app;
    delete menus.setSave;
    delete menus.setHub;
    menus.setSave(true);
    menus.setHub({
      status: 'connected', label: 'wandering-sproutling, Duelist', error: '', owner: 'account', sync: 'offline', signIn: 'Sign in', items: true,
      ended: 'Your hub session has ended. Your latest progress is on this browser and not in your account yet. Sign in again to keep earning rewards.',
      news: 'You are signed in. The game you played before stays on this device, not in your account.',
    });
    menus.setSave = menus.setHub = () => {};
  });
  await titleWords(p, 'the title after a session', [[320, 568], [375, 667], [568, 320], [667, 375], [740, 360], [844, 340]]);
  await menuTaps(p, 'the title after a session');
  await p.page.reload();
  await toPlay(p, undefined, (what) => menuTaps(p, what));
  // Every tab by tapping, and out again.
  await p.press('menu');
  await p.until((q) => q.menuTab === 'quests', 'the menu', 300);
  const tabs = await p.page.evaluate(() => [...document.querySelectorAll('.game-menu .tabs .tab')].map((t) => t.textContent.trim()));
  for (const t of tabs) {
    const box = await p.page.evaluate((name) => { const e = [...document.querySelectorAll('.game-menu .tabs .tab')].find((x) => x.textContent.trim() === name); e.scrollIntoView({ block: 'nearest', inline: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, t);
    await p.finger.tap(box.x, box.y);
    await p.frames(5);
    const active = await p.page.evaluate(() => document.querySelector('.game-menu .tabs .tab.active')?.textContent.trim());
    check(active === t, `the ${t} tab opens with a tap`, String(active));
    await menuTaps(p, `the ${t} tab`);
  }
  check(await p.tapBack(), 'the menu has a way out to tap');
  await p.frames(6);
  check((await p.state()).state === 'playing', 'and it goes back to the game');
  await p.press('pause');
  await p.frames(6);
  await menuTaps(p, 'pause');
  // With Hub items and Sign in it is longer than a phone on its side: each is reached, and a mark says that there is more.
  await p.page.evaluate(() => {
    const { menus } = window.__qa.app;
    menus.setHub({ status: 'offline', label: '', error: '', owner: 'device', sync: 'local', signIn: 'Sign in', items: true, nearby: true });
    menus.setHub = () => {};
  });
  await menuTaps(p, 'pause with every button');
  for (const [width, height] of [[568, 320], [844, 340]]) {
    await p.page.setViewportSize({ width, height });
    const marks = [];
    for (const end of [false, true]) {
      await p.page.evaluate((down) => { const list = document.querySelector('#screen-pause .book-index'); list.scrollTop = down ? list.scrollHeight : 0; }, end);
      await p.frames(6);
      marks.push(await p.page.evaluate(() => Number(getComputedStyle(document.querySelector('#screen-pause .book-index'), '::after').opacity)));
      await p.shot(`pause-with-every-button-${width}x${height}${end ? '-end' : ''}`);
    }
    check(marks[0] > 0.9 && marks[1] < 0.1, `pause at ${width}×${height}: the mark for more is there, and gone at the end`, marks.join(' → '));
  }
  await p.page.setViewportSize(LANDSCAPE);
  await p.page.evaluate(() => { delete window.__qa.app.menus.setHub; window.__qa.app.showHub(); });
  await p.frames(4);
  await p.tapText('Settings');
  await p.frames(6);
  check((await p.state()).screen === 'screen-settings', 'Settings opens with a tap', String((await p.state()).screen));
  for (const g of await p.page.evaluate(() => [...document.querySelectorAll('#screen-settings [data-group]')].map((b) => b.dataset.group))) {
    await p.tapText(g);
    await menuTaps(p, `the ${g} settings`);
  }
  await p.tapText('Controls');
  await p.frames(6);
  check((await p.state()).screen === 'screen-controls', 'Controls opens with a tap', String((await p.state()).screen));
  await menuTaps(p, 'the controls');
  await p.tapText('Back');
  await p.frames(6);
  await p.tapText('Back');
  await p.frames(6);
  await p.tapText('Resume');
  await p.frames(6);
  check((await p.state()).state === 'playing', 'and out of both by their way back');
  await qualitySteps(p);

  // Talk to the merchant with the left thumb still on the stick, as anyone who runs up to someone does.
  const near = await p.page.evaluate(() => window.__qa.app.sim.view().locate('merchant_village'));
  await p.page.evaluate(([x, z]) => window.__qa.teleport(x, z), [near.x, near.z - 1.6]);
  await p.frames(40);
  await p.until((q) => !q.groundWait && !!q.prompt, 'the merchant\'s prompt', 1500);
  await p.finger.down(1, 120, 280);
  await p.press('interact');
  await p.page.waitForFunction(() => document.querySelector('#screen-dialogue.active'), null, { timeout: 30000 });
  check(true, 'tapping the prompt talks');
  await p.frames(4);
  check(!(await p.at('light')) && !(await p.at('jump')) && !(await p.at('interact')), 'and the controls make way for the answers');
  await menuTaps(p, 'a talk');
  // While a line types out, a tap only finishes it.
  await p.until((q) => !q.typing, 'the end of the line', 1500);
  await p.tapText('Show me your wares.');
  await p.frames(6);
  check((await p.state()).screen === 'screen-shop', 'a second finger answers while the first is still on the stick', String((await p.state()).screen));
  await p.finger.up(1);
  await menuTaps(p, 'the shop');
  await p.tapBack();
  await p.frames(12);
  await p.page.evaluate(() => { window.__qa.app.sim.playerEntity(0).progress.atShrine = 'shrine_first_light'; });
  await p.page.waitForFunction(() => document.querySelector('#screen-shrine.active'), null, { timeout: 30000 });
  await menuTaps(p, 'the shrine');
  await p.tapBack();
  await p.frames(12);
  // The Brick Phone, with shrines to call.
  await p.page.evaluate(async () => {
    const pr = window.__qa.app.sim.playerEntity(0).progress;
    const { WORLD_CONTENT } = await import('/src/content/world/worldContent.ts');
    pr.discoveredShrines = [...new Set([...pr.discoveredShrines, ...WORLD_CONTENT.shrines.slice(0, 12).map((s) => s.id)])];
    pr.phone = true;
  });
  await p.page.waitForFunction(() => document.querySelector('#screen-phone.active'), null, { timeout: 30000 });
  await menuTaps(p, 'the Brick Phone');
  await p.tapText('Hang up');
  await p.frames(12);
  check((await p.state()).state === 'playing' && !(await p.state()).screen, 'Hang up goes back to the game', String((await p.state()).screen));
  // A second adventure over the one just played.
  await p.press('pause');
  await p.frames(6);
  await p.tapText('Quit to title');
  await p.page.waitForFunction(() => window.__qa.state().screen === 'screen-title', null, { timeout: 60000 });
  await p.frames(6);
  await menuTaps(p, 'the title with a save');
  // Hub items and a Sign in make seven buttons: in two columns on a small phone. Without a Sign in, the last one stands in for it.
  await p.page.evaluate(() => {
    const { menus } = window.__qa.app;
    // The longest words the title can have: the end of a hub session, a won item, and a cloud save that failed.
    menus.setSave(true, 'Your hub session has ended. Your latest progress is on this browser and not in your account yet. Sign in again to keep earning rewards. You earned Scrapjaw. Use it in HPOS10I, Sproto Arcade, Sproto Racer and the plaza.');
    menus.setHub({ status: 'connected', label: 'wandering-sproutling, Duelist', error: '', owner: 'account', sync: 'error', blocked: true, items: true, signIn: 'Sign in' });
    const list = document.querySelector('#screen-title .list');
    while (list.children.length < 7) list.append(list.lastElementChild.cloneNode(true));
  });
  await titleWords(p, 'the title with seven buttons', [[568, 320], [667, 375], [740, 360], [844, 340]]);
  await p.tapText('New game');
  await p.page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 30000 });
  await p.tapText('Begin');
  await p.page.waitForFunction(() => window.__qa.state().screen === 'screen-replace', null, { timeout: 30000 });
  await menuTaps(p, 'the replace question');
  await p.tapText('Keep existing save');
  await p.frames(6);
  check((await p.state()).screen === 'screen-classes', 'Keep existing save goes back', String((await p.state()).screen));
  await p.close();
}

/** The quality row steps through Low. Textures load small only once Settings closes on it, and whole as soon as it is left. */
async function qualitySteps(p) {
  const small = () => p.page.evaluate(() => window.__qa.app.assets.smallTextures);
  const visit = async (taps, what, during, after) => {
    await p.press('pause');
    await p.frames(6);
    await p.tapText('Settings');
    await p.tapText('Graphics');
    const seen = [];
    for (let i = 0; i < taps; i++) {
      await p.tapText('Graphics quality');
      seen.push(`${await p.page.evaluate(() => window.__qa.app.settings.quality)} ${await small()}`);
    }
    await p.tapText('Back');
    await p.tapText('Resume');
    await p.frames(6);
    check(seen.join(', ') === during && (await small()) === after, what, `${seen.join(', ')}, then ${await small()}`);
  };
  await visit(3, 'a phone loads whole textures as soon as it leaves Low for High', 'low true, medium false, high false', false);
  await visit(3, 'and Low on the way from High to Medium halves none', 'auto false, low false, medium false', false);
  await visit(2, 'and back on Automatic a phone loads small ones again', 'high false, auto false', true);
}

async function arena() {
  console.log('The 1v1 arena');
  const p = await phone('?pvp=1');
  await p.page.waitForFunction(() => document.querySelector('.arena-touch [data-touch="fire"]'), null, { timeout: 60000 });
  await p.frames(10);
  const hud = () => p.page.evaluate(() => document.body.innerText);
  const mag = async () => Number(/(\d+)\/\d+/.exec(await hud())?.[1]);
  const full = await mag();
  await p.finger.down(1, 120, 280);
  await p.finger.move(1, 120, 230);
  const f = await p.button('fire');
  await p.finger.down(2, f.x, f.y);
  for (let i = 0; i < 60 && (await mag()) >= full; i++) await p.frames(3);
  check((await mag()) < full, 'fires with one thumb while the other moves', `${full} → ${await mag()}`);
  await p.finger.cancel();
  await p.press('gun2');
  await p.frames(6);
  check(/\[2\]/.test(await hud()), 'the second gun by its button');
  await sizes(p, 'arena');
  // It loads the title afresh, so there are no frames to count after the tap.
  const exit = await p.button('exit');
  await p.finger.down(7, exit.x, exit.y);
  await p.page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title', null, { timeout: 180000 });
  check(true, 'Exit goes back to the title');
  await p.close();
}

try {
  for (const [name, run] of [['yard', yard], ['gun', gun], ['every', every], ['bull', bull], ['towns', towns], ['menu', menu], ['arena', arena]]) if (!only || only === name) await run();
  check(!errors.length, 'no console errors', errors.slice(0, 5).join(' | '));
} catch (err) {
  failures++;
  console.error(err);
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `${failures} failed` : 'All touch checks passed');
process.exit(failures ? 1 : 0);
