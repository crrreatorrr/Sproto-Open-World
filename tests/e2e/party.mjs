/**
 * A party that travels, in the running game: tools/qa/party.html on the SDK's mock hub. At six screen
 * sizes, by touch, by pad and by keys: the line for whoever arrives with a party, the card over the game,
 * what it stands over, a finger or a button that was down before it came, a finger on it while another
 * steers, a thumb that lands on it to walk, a fight, "Stay here" and "Go", also after the trip was called off, and the same question in the pause menu. Measures that
 * everything to press is at least 44 px, is hit in its middle, and lies on nothing else of the HUD.
 *
 *   node tests/e2e/party.mjs [--shots dir] [--gpu] [--only 568x320]
 *
 * By hand, not in `test:e2e`. `--gpu` draws with this machine's own GPU (macOS).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { useFont, WIDE_FONT } from './hudLayout.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const shots = opt('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const EPOCH = readFileSync('src/save/dataEpoch.ts', 'utf8').match(/DATA_EPOCH = '([^']+)'/)[1];
/** The last one is a screen with a mouse. */
const SCREENS = [['568x320', true], ['320x568', true], ['390x844', true], ['844x390', true], ['1280x720', true], ['1280x720', false]].filter(([size]) => !opt('--only') || opt('--only') === size);
const LINE = 'Your party plays here too. Everyone has their own run.';

process.env.SOW_LOCAL_SAVE = '0';
const server = await createServer({ server: { port: 5252, strictPort: false, hmr: false }, logLevel: 'error' });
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

/** The title of a game on the page, with the hub there. */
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
  await page.goto(`${server.resolvedUrls.local[0]}tools/qa/party.html?localsave=0${query}`);
  await page.addStyleTag({ content: '#party { display: none !important; }' });
  await page.waitForFunction(() => window.__qa?.ready && window.__qa.state().screen === 'screen-title' && window.__party, null, { timeout: 120000 });
  const cdp = coarse ? await context.newCDPSession(page) : null;
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ radiusX: 8, radiusY: 8, force: 1, id: 1, ...p })) });
  const tap = async (p, ms = 70) => {
    await touch('touchStart', [p]);
    await page.waitForTimeout(ms);
    await touch('touchEnd', []);
    await frames(3);
  };
  const shot = (name) => (shots ? page.screenshot({ path: `${shots}/${size}${coarse ? '' : '-mouse'}-${name}.png` }) : null);
  return { page, frames, pad, errors, size, coarse, touch, tap, shot, close: () => context.close() };
}

/** From the title into the game, as a new Soldier. */
async function start({ page, frames, pad }) {
  await pad('down');
  await pad('a');
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-classes', null, { timeout: 60000 });
  await page.waitForTimeout(500);
  await pad('a');
  await pad('a');
  await page.waitForFunction(() => window.__qa.state().state === 'playing' && !window.__qa.app.groundWait, null, { timeout: 120000 });
  await frames(20);
}

const travel = (page, game) => page.evaluate((id) => window.__party.party.travel(id), game);
const seat = (page) => page.evaluate(() => window.__party.party.seat());
const left = (page) => page.evaluate(() => window.__party.left());
const screenOf = (page) => page.evaluate(() => window.__qa.state().screen);
const cardUp = (page, up = true, timeout = 15000) => page.waitForFunction((want) => !!document.querySelector('.party-card.active') === want, up, { timeout }).then(() => true, () => false);
const middle = (page, text, within = '.party-card.active') => page.evaluate(([t, w]) => {
  const e = [...document.querySelectorAll(`${w} button`)].find((b) => b.textContent === t && b.getClientRects().length);
  if (!e) return null;
  e.scrollIntoView({ block: 'nearest' });
  const r = e.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, [text, within]);

/** What the card lies on or runs off, and which of its buttons cannot be pressed as they should. */
const cardFaults = () => {
  const out = [], card = document.querySelector('.party-card.active');
  if (!card) return ['no card'];
  const seen = (e) => {
    for (let n = e; n; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return false;
    return getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0;
  };
  if (!seen(card)) return ['the card is hidden'];
  const c = card.getBoundingClientRect();
  if (c.left < 0 || c.top < 0 || c.right > innerWidth || c.bottom > innerHeight) out.push(`runs off: ${[c.left, c.top, c.right, c.bottom].map(Math.round)}`);
  const PARTS = ['.bar.hp', '.bar.stamina', '.bar.mana', '.rpg-level', '.rpg-counters', '.compass', '.tracker:not(.party-card)', '.saved', '.feed .line', '.toast', '.wave-banner > *', '.click-hint', '.counter-prompt', '.interact-prompt',
    '.surge-meter', '.boss-bar', '.spell-bar .spell', '.wbh-reload', '.wbh-ammo', '.wbh-slot', '.prompts .prompt', '[data-touch]'];
  for (const e of document.querySelectorAll(PARTS.join())) {
    if (!seen(e) || card.contains(e) || e.contains(card)) continue;
    const r = e.getBoundingClientRect(), x = Math.min(c.right, r.right) - Math.max(c.left, r.left), y = Math.min(c.bottom, r.bottom) - Math.max(c.top, r.top);
    if (r.width && r.height && x > 1 && y > 1) out.push(`lies on ${e.className || e.dataset.touch} ${Math.round(x)}x${Math.round(y)}`);
  }
  for (const b of card.querySelectorAll('button')) {
    if (!b.getClientRects().length) continue;
    const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (r.width < 43.5 || r.height < 43.5) out.push(`${b.textContent} is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    if (hit !== b) out.push(`${b.textContent} is under ${hit?.className}`);
    if (b.scrollWidth > b.clientWidth + 1) out.push(`${b.textContent} is cut`);
  }
  for (const e of card.querySelectorAll('.title, .step')) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push(`"${e.textContent}" is cut`);
  if (card.contains(document.activeElement)) out.push('it has the focus');
  return out;
};
const measureCard = (page) => page.evaluate(cardFaults);
/** The same in another font as wide as any, and beside the longest prompt. */
const measureCrowded = async (page) => {
  await useFont(page, WIDE_FONT);
  const out = await page.evaluate((src) => {
    const css = document.createElement('style'), prompt = document.querySelector('.interact-prompt'), was = [prompt.className, prompt.innerHTML];
    css.textContent = '.interact-prompt { opacity: 1 !important; transition: none !important; }';
    document.head.append(css);
    prompt.classList.add('active');
    prompt.textContent = "Search the hedge where the leaves grow wrong";
    const faults = new Function(`return (${src})()`)();
    [prompt.className, prompt.innerHTML] = was;
    css.remove();
    return faults;
  }, cardFaults.toString());
  await useFont(page, null);
  return out;
};
const measureScreen = (page) => page.evaluate(() => {
  const out = [];
  for (const e of document.querySelectorAll('.screen.active [data-nav], .screen.active .touch-back')) {
    if (!e.getClientRects().length) continue;
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (r.height < 43.5 || r.width < 43.5) out.push(`${e.textContent} is ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    if (r.left < 0 || r.right > innerWidth || r.top < -0.5 || r.bottom > innerHeight + 0.5) out.push(`${e.textContent} runs off the screen`);
    if (!(e === hit || e.contains(hit))) out.push(`${e.textContent} is under ${hit?.className}`);
  }
  return out;
});
const good = async (page, what, measure) => {
  const faults = await measure(page);
  check(faults.length === 0, `${what}: sizes, places and what is under it`, faults.join('; '));
};

/** By finger, on the card itself. */
async function byTouch(g) {
  const { page, frames, touch, tap, shot } = g;
  const [w, h] = g.size.split('x').map(Number);
  await tap({ x: w * 0.6, y: h * 0.45 });
  await page.waitForFunction(() => window.__qa.state().device === 'touch');
  await shot('0-before');

  // A finger that turns the camera lies where the buttons come up.
  await travel(page, 'nobu');
  await cardUp(page);
  const go = await middle(page, 'Go'), stay = await middle(page, 'Stay here');
  check(!!go && !!stay, 'the card comes with its two buttons');
  await good(page, 'the card', measureCard);
  await good(page, 'the card in a wide font, beside a prompt', measureCrowded);
  await shot('1-card');
  await page.evaluate(() => window.__party.cancel());
  await cardUp(page, false);
  for (const [name, p] of [['Go', go], ['Stay here', stay]]) {
    await touch('touchStart', [p]);
    await travel(page, 'nobu');
    const up = await cardUp(page);
    await page.waitForTimeout(700);
    await touch('touchEnd', []);
    await frames(4);
    check(up && (await seat(page)) === 'held' && (await left(page)) === null && (await cardUp(page, true, 500)), `a finger that was down where "${name}" comes up presses nothing`);
    await page.evaluate(() => window.__party.cancel());
    await cardUp(page, false);
  }

  // A fight: the card waits, and comes when it is over.
  const fight = (on) => page.evaluate((yes) => {
    const { sim } = window.__qa.app;
    clearInterval(window.__fight);
    if (yes) window.__fight = setInterval(() => (sim.playerEntity(0).combat.targetedAt = sim.now), 50);
    else sim.playerEntity(0).combat.targetedAt = -1e9;
  }, on);
  await fight(true);
  await page.waitForTimeout(300);
  await travel(page, 'nobu');
  await page.waitForTimeout(3500);
  check(!(await page.evaluate(() => !!document.querySelector('.party-card.active'))) && (await page.evaluate(() => window.__party.feature().trip)), 'in a fight it waits');
  await fight(false);
  check(await cardUp(page), 'and comes when it is over');

  // With messages at the side and in the middle.
  await page.evaluate(() => { for (const [t, k] of [['+120 XP', 'level'], ['Got Heartwood Staff', 'item'], ['+40 Sprouts', 'item'], ["Quest updated: The Collector's Last Map", 'quest']]) window.__qa.app.rpgHud.feed(t, k); });
  await frames(5);
  await good(page, 'the card beside the messages', measureCard);
  await shot('2-feed');
  await page.evaluate(() => window.__qa.app.hud.toast('The stone is warm, as if a hand has just left it. You have not been here before. You are almost sure.', { now: true }));
  await page.waitForTimeout(500);
  const covered = await page.evaluate(() => getComputedStyle(document.querySelector('.party-card')).visibility === 'hidden');
  if (!covered) await good(page, 'the card under a message', measureCard);
  await shot('3-toast');
  await page.waitForFunction(() => !window.__qa.app.hud.toastText && getComputedStyle(document.querySelector('.party-card')).visibility !== 'hidden', null, { timeout: 30000 });
  // The row under More, on the screens that have it: the card is beside it, or away.
  const more = await page.evaluate(() => {
    const e = [...document.querySelectorAll('[data-touch="more"]')].find((b) => b.getClientRects().length), b = e?.getBoundingClientRect();
    return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  });
  if (more) {
    await tap(more);
    await page.waitForTimeout(300);
    await shot('3b-more');
    const faults = await measureCard(page);
    check(faults.length === 0 || faults[0] === 'the card is hidden', 'the row under More is clear of the card', faults.join('; '));
    await tap(more);
  }
  await page.waitForTimeout(700);

  // The thumb walks, and another finger answers.
  const thumb = { id: 1, x: w * 0.2, y: h * 0.85 }, yaw = await page.evaluate(() => window.__qa.app.rig.yaw);
  await touch('touchStart', [thumb]);
  await touch('touchMove', [{ ...thumb, y: thumb.y - 40 }]);
  await page.waitForTimeout(400);
  const speed = await page.evaluate(() => window.__qa.state().player.speed);
  const at = { id: 2, ...(await middle(page, 'Stay here')) };
  await touch('touchStart', [{ ...thumb, y: thumb.y - 40 }, at]);
  await page.waitForTimeout(80);
  // `touchEnd` names the fingers that lift.
  await touch('touchEnd', [at]);
  await frames(4);
  check(speed > 0.5 && !(await page.evaluate(() => !!document.querySelector('.party-card.active'))), 'with the thumb on the stick a second finger presses "Stay here"', `speed ${speed}`);
  await touch('touchEnd', [thumb]);
  await page.waitForTimeout(300);
  check((await seat(page)) === 'declined' && (await page.evaluate(() => window.__qa.app.rig.yaw)) === yaw, 'the place is given back, and the camera has not turned', String(await seat(page)));
  check(await page.evaluate(() => { const t = document.querySelector('.tracker:not(.party-card)'); return !t.classList.contains('active') || t.getClientRects().length > 0; }), 'the quest tracker is back');

  // Held sideways, the card lies on the upper part of the stick's ground: a thumb that lands there still walks.
  await travel(page, 'hpos10i');
  await cardUp(page);
  await page.waitForTimeout(600);
  if (w > h && h < 500) {
    for (const on of ['Go', 'Stay here']) {
      const from = await middle(page, on);
      await touch('touchStart', [from]);
      for (let i = 1; i <= 8; i++) {
        await touch('touchMove', [{ ...from, y: from.y - 5 * i }]);
        await frames(1);
      }
      await page.waitForTimeout(400);
      const walks = await page.evaluate(() => window.__qa.state().player.speed);
      if (on === 'Go') await shot('3c-walks');
      await touch('touchEnd', [from]);
      await page.waitForTimeout(500);
      const stands = await page.evaluate(() => window.__qa.state().player.speed);
      check(walks > 0.5 && stands < 0.5, `a thumb that lands on "${on}" and pushes up walks, until it lifts`, `speed ${walks}, then ${stands}`);
      check((await seat(page)) === 'held' && (await left(page)) === null && (await cardUp(page, true, 500)), 'and answers nothing');
    }
  }

  // Called off, and this page has not heard of it yet.
  await page.evaluate(() => window.__party.feature().trips.social.stop());
  await page.evaluate(() => window.__party.cancel());
  await tap(await middle(page, 'Go'));
  await page.waitForFunction(() => window.__qa.app.hud.toastText === 'This trip is over.', null, { timeout: 5000 }).catch(() => {});
  check((await left(page)) === null && (await page.evaluate(() => window.__qa.app.hud.toastText)) === 'This trip is over.' && (await page.evaluate(() => window.__qa.state().state)) === 'playing', '"Go" to a trip that was called off leaves for nowhere, and says so');
  await shot('3d-called-off');
  await page.evaluate(() => window.__party.feature().trips.social.start());
  await page.waitForFunction(() => !window.__qa.app.hud.toastText, null, { timeout: 30000 });

  await travel(page, 'hpos10i');
  await cardUp(page);
  await tap(await middle(page, 'Go'), 40);
  check((await left(page)) === null, 'a tap in the first half second does nothing');
  await page.waitForTimeout(600);
  await tap(await middle(page, 'Go'));
  await page.waitForFunction(() => window.__party.left() !== null, null, { timeout: 5000 }).catch(() => {});
  check((await left(page)) !== null && (await seat(page)) === 'held', '"Go" leaves for the plaza, with the place kept', String(await left(page)));
}

/** With a controller or the keys: the card names the way, and the pause menu has the question. */
async function byButtons(g, device) {
  const { page, frames, pad, shot } = g;
  const key = async (name) => {
    await page.keyboard.press(name, { delay: 40 });
    await frames(2);
  };
  const act = device === 'gamepad' ? { ok: () => pad('a', 30), back: () => pad('b'), down: () => pad('down', 40), pause: () => pad('start') } : { ok: () => key('Enter'), back: () => key('Escape'), down: () => key('ArrowDown'), pause: () => key('Escape') };
  const focused = () => page.evaluate(() => window.__qa.state().focused);
  const to = async (want) => {
    for (let i = 0; i < 20 && (await focused()) !== want; i++) await act.down();
    if ((await focused()) !== want) throw new Error(`no way to "${want}" by ${device}: on "${await focused()}"`);
  };
  if (device === 'gamepad') await pad('l3');
  else await key('KeyQ');
  await page.waitForFunction((d) => window.__qa.state().device === d, device === 'gamepad' ? 'gamepad' : 'kbm', { timeout: 5000 });
  await page.waitForTimeout(300);
  await travel(page, 'nobu');
  check(await cardUp(page), `${device}: the card comes`);
  const says = await page.evaluate(() => document.querySelector('.party-card').innerText);
  check(/then “Party trip”/.test(says) && !/Stay here/.test(says), 'it names the way to the question, and has no buttons of its own', says.replace(/\n/g, ' | '));
  await good(page, 'the card', measureCard);
  await good(page, 'the card in a wide font, beside a prompt', measureCrowded);
  await shot(`4-card-${device}`);
  await act.ok();
  check((await seat(page)) === 'held' && (await left(page)) === null && (await screenOf(page)) === null, 'a button of the game answers nothing');
  await act.pause();
  await page.waitForFunction(() => window.__qa.state().screen === 'screen-pause', null, { timeout: 5000 });
  await page.waitForTimeout(600);
  await good(page, 'the pause menu', measureScreen);
  await shot(`5-pause-${device}`);
  await to('Party trip');
  await act.ok();
  check((await screenOf(page)) === 'screen-party' && (await focused()) === 'Stay here', 'the question is open, on "Stay here"', String(await focused()));
  await act.ok();
  check((await screenOf(page)) === 'screen-party' && (await seat(page)) === 'held', 'a second press that comes too soon answers nothing');
  await page.waitForTimeout(600);
  await good(page, 'the question', measureScreen);
  await shot(`6-question-${device}`);
  await act.ok();
  await page.waitForTimeout(300);
  check((await screenOf(page)) === 'screen-pause' && (await seat(page)) === 'declined', '"Stay here" gives the place back', `${await screenOf(page)}, ${await seat(page)}`);
  await page.waitForTimeout(600);
  await act.back();
  await page.waitForFunction(() => window.__qa.state().state === 'playing', null, { timeout: 5000 });
  if (device === 'gamepad') return;

  await travel(page, 'hpos10i');
  await cardUp(page);
  await act.pause();
  await page.waitForTimeout(700);
  await to('Party trip');
  await act.ok();
  await page.evaluate(() => window.__party.cancel());
  await page.waitForFunction(() => /This trip is over/.test(document.querySelector('#screen-party').textContent), null, { timeout: 5000 }).catch(() => {});
  check(/This trip is over/.test(await page.evaluate(() => document.querySelector('#screen-party').textContent)), 'a trip that is called off is said on the screen');
  await shot('7-over');
  await act.back();
  await travel(page, 'nobu');
  await page.waitForTimeout(2500);
  await to('Party trip');
  await act.ok();
  await page.waitForTimeout(700);
  await to('Go');
  await act.ok();
  await page.waitForFunction(() => window.__party.left() !== null, null, { timeout: 5000 }).catch(() => {});
  check((await left(page)) !== null && (await seat(page)) === 'held', '"Go" leaves for the plaza, with the place kept', String(await left(page)));
}

/** Whoever comes with the party, and goes on before the line can be read. */
async function arrives(g) {
  const { page, shot } = g;
  await page.waitForFunction((line) => document.querySelector('#screen-title').textContent.includes(line), LINE, { timeout: 10000 }).catch(() => {});
  check(await page.evaluate((line) => document.querySelector('#screen-title').textContent.includes(line), LINE), 'the title says that the party plays here too');
  await good(page, 'the title', measureScreen);
  await shot('8-title');
  // It has its five seconds there.
  await page.waitForTimeout(5200);
  await page.evaluate((line) => {
    window.__told = [];
    const look = () => {
      const t = window.__qa.app.hud.toastText;
      if (t && window.__told.at(-1) !== t && !window.__qa.app.groundWait) window.__told.push(t);
      requestAnimationFrame(look);
    };
    look();
    window.__line = line;
  }, LINE);
  // On every other screen they press Play before that.
  const quick = ['320x568', '1280x720'].includes(g.size);
  if (quick) await page.evaluate(() => (window.__party.feature().stood = -60000));
  await start(g);
  const stood = await page.evaluate(() => window.__party.feature().news === '');
  await page.waitForFunction(() => window.__told.includes(window.__line) || window.__party.feature().news === '', null, { timeout: 40000 }).catch(() => {});
  await page.waitForTimeout(400);
  await shot('9-line');
  const told = await page.evaluate(() => window.__told);
  check(quick ? told.includes(LINE) : stood && !told.includes(LINE), quick ? 'whoever goes on at once reads it in play, after the loading' : 'read there, it is not said again', told.join(' | '));
  check((await seat(page)) === 'entered' && (await page.evaluate(() => window.__party.party.calls('party.stay'))) === 0, 'the place with the party is kept', String(await seat(page)));
  check(!(await page.evaluate(() => !!document.querySelector('.party-card.active'))), 'and nothing is asked');
}

try {
  for (const [size, coarse] of SCREENS) {
    console.log(`${size}${coarse ? '' : ' with a mouse'}`);
    for (const [name, query, tour] of [['arrives', '&came=1', arrives], ['plays', '', async (g) => {
      await start(g);
      await byButtons(g, 'gamepad');
      if (coarse) await byTouch(g);
      else await byButtons(g, 'keyboard');
    }]]) {
      const g = await open(size, coarse, query);
      try {
        await tour(g);
        check(g.errors.length === 0, 'no error in the console', g.errors.join(' | '));
      } catch (err) {
        failures++;
        console.log(`  FAIL ${err instanceof Error ? err.stack : err}`);
        await g.shot(`failed-${name}`);
      }
      await g.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(failures ? `${failures} failed` : 'all ok');
process.exit(failures ? 1 : 0);
