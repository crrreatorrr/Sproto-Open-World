/**
 * The play HUD's layout, measured in the page (QA EDGE-11 and PLAY-10): every text's size as drawn, and
 * any two parts that overlap, are cut off or run off the window. `measureHud(page, w, h)` fills the
 * HUD through its own methods with everything it can show at once, at their longest, and reads the
 * boxes. smoke.mjs asserts it; run this file's functions from a probe to look closer.
 */

/** Text on screen is never drawn smaller than this (px). */
export const MIN_TEXT_PX = 12;
/** The desktop window sizes the HUD must fit (PLAY-10). */
export const HUD_SIZES = [[320, 480], [480, 320], [640, 360], [800, 450], [960, 540], [1280, 720], [1920, 1080]];

/**
 * A font as wide as any the HUD falls back to (Linux often has only DejaVu Sans, a Mac has Verdana, drawn
 * alike). The layout has to hold in it: a Mac's own font is among the narrowest.
 */
export const WIDE_FONT = "Verdana, 'DejaVu Sans'";

/** Draw all text in `font`, or (null) in the page's own again. False when the page's own is as wide already. */
export const useFont = (page, font) => page.evaluate((font) => {
  document.getElementById('hud-font-css')?.remove();
  if (!font) return true;
  const probe = document.createElement('span');
  probe.textContent = "Quest updated: The Collector's Last Map";
  probe.style.cssText = 'position: absolute; visibility: hidden; font-size: 100px; font-weight: 700; white-space: nowrap;';
  document.body.append(probe);
  const own = probe.offsetWidth;
  probe.style.fontFamily = font;
  const wide = probe.offsetWidth;
  probe.remove();
  if (wide <= own * 1.02) return false;
  const css = document.createElement('style');
  css.id = 'hud-font-css';
  css.textContent = `* { font-family: ${font} !important; }`;
  document.head.append(css);
  return true;
}, font);

/** Everything the page shows as text under `MIN_TEXT_PX`, drawn or not yet: "12.0px .class text". */
export const smallTexts = (page) => page.evaluate((min) => {
  const out = [];
  // What the element's transforms (its own and its parents') make of a font size.
  const scaleOf = (e) => {
    let s = 1;
    for (let n = e; n; n = n.parentElement) {
      const t = getComputedStyle(n).transform;
      if (t === 'none') continue;
      const m = new DOMMatrix(t);
      s *= Math.min(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    }
    return s;
  };
  const note = (e, size, text, pseudo = '') => {
    if (size < min - 0.05) out.push(`${size.toFixed(1)}px ${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().replace(/\s+/g, '.') : ''}${pseudo} "${text.trim().slice(0, 24)}"`);
  };
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('script, style, svg')) continue;
    const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ');
    if (text.trim()) note(e, parseFloat(getComputedStyle(e).fontSize) * scaleOf(e), text);
    for (const pseudo of ['::before', '::after']) {
      const c = getComputedStyle(e, pseudo);
      const s = /^"(.*)"$/.exec(c.content)?.[1] ?? '';
      if (s.trim()) note(e, parseFloat(c.fontSize) * scaleOf(e), s, pseudo);
    }
  }
  return [...new Set(out)];
}, MIN_TEXT_PX);

/**
 * Hold the HUD still with everything on it. The app's own per-frame updates are cut off (`unstage`
 * gives them back), so what shows is only what this feeds in, through the same methods.
 */
const stage = (page, o) => page.evaluate((o) => {
  const app = window.__qa.app;
  if (!document.getElementById('hud-stage-css')) {
    // Every animation stands still 1 s in: a banner is up, a toast is readable, a pop has ended.
    const css = document.createElement('style');
    css.id = 'hud-stage-css';
    css.textContent = '*, *::before, *::after { animation-delay: -1s !important; animation-play-state: paused !important; transition: none !important; }';
    document.head.append(css);
  }
  const cut = (obj, ...names) => {
    for (const n of names) if (!Object.hasOwn(obj, n)) obj[n] = () => false;
  };
  cut(app.hud, 'update', 'combat', 'holdNotices', 'toast', 'waveBanner');
  cut(app.rpgHud, 'update', 'tick', 'feed', 'saved');
  cut(app.bossHud, 'update');
  cut(app.surgeMeter, 'update');
  cut(app.weaponBar, 'update', 'setVisible');
  cut(app.spellWheel, 'frame');
  cut(app.hud.lucidity, 'update');
  const real = (obj, name, ...args) => Object.getPrototypeOf(obj)[name].apply(obj, args);
  const device = o.gamepad ? 'gamepad' : 'kbm';
  const pad = { device, style: 'xbox', look: { x: 0, y: 0 }, isDown: () => false, wasPressed: () => false };
  const input = { pad, isDown: () => !!o.wheel, wasPressed: () => false };
  const on = (x) => (o.only ? o.only.includes(x) : !(o.without ?? []).includes(x));
  const loadout = ['bloom', 'moteFamiliar', 'snare', 'chainZap'].map((id, i) => (o.known.includes(id) ? id : o.known[i]));
  real(app.hud, 'clearToasts');
  real(app.rpgHud, 'clearFeed');
  document.querySelectorAll('.boss-intro, .rest-screen').forEach((e) => e.classList.remove('go'));
  app.hud.root.classList.add('active');
  app.rpgHud.enabled = !o.wave;
  real(app.hud, 'holdNotices', !!o.wheel);
  // One text at a time, as in play: the messages come in, then time moves on by `o.after` seconds.
  if (on('banner')) real(app.hud, 'waveBanner', 'Quest complete', "The Collector's Last Map");
  if (on('toast')) real(app.hud, 'toast', 'The stone is warm, as if a hand has just left it. You have not been here before. You are almost sure.');
  if (o.warning) real(app.hud, 'toast', "That attack can't be blocked. Dodge it with L Ctrl!", { now: true });
  if (o.intro) {
    real(app.bossHud, 'intro', 'Bitcoin Obama', 'Pump & Dump, with The Midget');
    app.hud.coverNotices?.(3.2, () => app.bossHud.endIntro());
  }
  if (o.rested) document.querySelector('.rest-screen').classList.add('go');
  if (on('feed')) for (const [t, k] of [['+120 XP', 'level'], ['Got Heartwood Staff', 'item'], ['+40 Sprouts', 'item'], ["Quest updated: The Collector's Last Map", 'quest'], ['Rested: health and tonics restored', 'info']]) real(app.rpgHud, 'feed', t, k);
  if (on('saved')) real(app.rpgHud, 'saved');
  real(app.hud, 'update', pad, !on('hint'), !!o.gun, false, true, !!o.refused);
  real(app.hud, 'combat', {
    counter: o.counter ? { key: o.gamepad ? 'RT' : 'RMB', text: 'Counter!', ticks: 30 } : null,
    player: { hp: 80, hpMax: 100, stamina: 50, staminaMax: 100, mana: 40, manaMax: 100, jetFuel: 0.6 },
    enemy: null, reticle: null, crosshair: 'free', bark: null,
    spells: { mana: 40, cooldowns: {}, casting: null, woven: false, loadout, learned: o.known.filter((s) => s !== loadout[3]) },
    wave: o.wave ? { index: 1, loop: 0, enemiesLeft: 6, nextIn: 0 } : null,
  }, o.after ?? 0);
  if (o.after) real(app.rpgHud, 'tick', 0);
  const step = 'Dig up two more Seal Shards, on the quarry\'s north slope and in Bellmere\'s west outskirts. Then search the hedge where the leaves grow wrong.';
  real(app.rpgHud, 'update', {
    level: 18, xp: 900, points: 2, sprouts: 1250, tonics: { charges: 3, max: 3 },
    tracker: on('tracker') ? { title: "The Collector's Last Map", step, lines: [{ text: 'Seal Shards 1/2', done: false }, { text: 'Search the hedge', done: false }], mark: null } : null,
    compass: { camYaw: 0.3, marker: { offset: 0.5, dist: 1240 }, ley: { offset: -1, dist: 40 } },
    prompt: on('interact') ? { key: o.gamepad ? 'X' : 'F', text: 'Talk to Elder Pepe' } : null,
    ride: o.ride ? { key: o.gamepad ? 'LS' : 'L Shift', text: 'Gallop' } : null,
  }, 0);
  real(app.bossHud, 'update', o.boss ? { name: 'Bitcoin Obama', title: 'Pump & Dump, with The Midget', hp: 700, hpMax: 1000 } : null, 0);
  real(app.surgeMeter, 'update', on('surge'), 1);
  real(app.hud.lucidity, 'update', o.dream ? 60 : null);
  real(app.weaponBar, 'setVisible', true);
  const slot = (name, kind, rarity) => ({ name, kind, rarity });
  real(app.weaponBar, 'update', {
    slots: [slot('Toy Shotgun', 'gun', 'common'), slot('Sprout Staff', 'staff', 'common'), slot("Fennel's Masterwork", 'staff', 'epic'), slot('', 'empty')],
    activeSlot: o.gun ? 0 : 1, device, padStyle: 'xbox', ammo: o.gun ? { mag: 36, magSize: 36, reserve: 240 } : null,
    reloading: !!o.reload, reloadProgress: 0.5, showCrosshair: !!o.gun, spread: 0, hitFlash: 0, critFlash: 0, scopeZoom: 0,
  });
  const wheel = { input, progress: { attuned: o.known.slice(0, 9), loadout }, gunLayout: false, mouse: { x: 0, y: 0 }, blocked: !o.wheel, costMult: 1, cooldowns: { [o.known[1]]: 600 } };
  real(app.spellWheel, 'frame', wheel);
  if (o.wheel && o.gamepad) {
    // Held open with the pad's button: its own hint and face buttons.
    app.spellWheel.by = 'pad';
    pad.isDown = () => true;
    real(app.spellWheel, 'frame', wheel);
  }
}, o);

/** Give the HUD back to the game. */
export const unstage = (page) => page.evaluate(() => {
  const app = window.__qa.app;
  document.getElementById('hud-stage-css')?.remove();
  for (const obj of [app.hud, app.rpgHud, app.bossHud, app.surgeMeter, app.weaponBar, app.spellWheel, app.hud.lucidity]) {
    for (const n of ['update', 'combat', 'holdNotices', 'toast', 'waveBanner', 'tick', 'feed', 'saved', 'setVisible', 'frame']) if (Object.hasOwn(obj, n)) delete obj[n];
  }
  document.querySelectorAll('.boss-intro, .rest-screen').forEach((e) => e.classList.remove('go'));
  app.hud.clearToasts();
  app.rpgHud.clearFeed();
});

/** The boxes on screen now: which overlap, run off the window or cut their text. */
const faults = (page) => page.evaluate(() => {
  const W = innerWidth, H = innerHeight;
  /** Every part of the HUD that must keep clear of the others. Things pinned to the world are not here. */
  const PARTS = ['.bar.hp', '.bar.stamina', '.bar.mana', '.bar.jet', '.rpg-level', '.rpg-counters', '.lucidity-meter', '.compass', '.tracker', '.saved', '.feed .line', '.wave-info',
    '.toast', '.wave-banner > *', '.boss-intro > *', '.rest-screen > *', '.click-hint', '.counter-prompt', '.interact-prompt', '.surge-meter', '.boss-bar', '.spell-bar .spell',
    '.wbh-reload', '.wbh-ammo', '.wbh-swap-hint', '.wbh-slot', '.prompts .prompt', '.wheel-item', '.wheel-hub', '.wheel-card', '.wheel-slot', '.wheel-hint'];
  const seen = (e) => {
    for (let n = e; n; n = n.parentElement) if (getComputedStyle(n).opacity === '0') return false;
    return getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0;
  };
  // A block's box is as wide as its parent: use what is in it.
  const box = (e) => {
    let r = e.getBoundingClientRect();
    if (e.matches('.wave-banner > *, .boss-intro > *, .rest-screen > *, .wheel-hint, .wheel-hub')) {
      const g = document.createRange();
      g.selectNodeContents(e);
      r = g.getBoundingClientRect();
    }
    return [r.left, r.top, r.right, r.bottom];
  };
  const parts = PARTS.flatMap((s) => [...document.querySelectorAll(s)].filter(seen).map((e, i, all) => ({ n: (s.split(' ')[0] === '.feed' || all.length > 1 ? `${s.split(' > ')[0]}#${i}` : s), e, r: box(e) }))).filter((p) => p.r[2] > p.r[0] && p.r[3] > p.r[1]);
  const over = [], off = [], cut = [];
  for (let i = 0; i < parts.length; i++) {
    const a = parts[i];
    if (a.r[0] < -0.5 || a.r[1] < -0.5 || a.r[2] > W + 0.5 || a.r[3] > H + 0.5) off.push(`${a.n} ${a.r.map(Math.round)}`);
    for (let j = i + 1; j < parts.length; j++) {
      const b = parts[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.r[2], b.r[2]) - Math.max(a.r[0], b.r[0]), y = Math.min(a.r[3], b.r[3]) - Math.max(a.r[1], b.r[1]);
      if (x > 1 && y > 1) over.push(`${a.n}/${b.n} ${Math.round(x)}x${Math.round(y)}`);
    }
  }
  // Inside a button: its name, key, icon and price keep clear of each other too.
  for (const t of document.querySelectorAll('.spell-bar .spell, .wbh-slot, .wheel-item')) {
    if (!seen(t)) continue;
    const kids = [...t.querySelectorAll('.spell-ico, .name, .cost, .key, .hint, .icon, .tag, .cd')].filter((e) => seen(e) && e.textContent.trim() + (e.querySelector('svg') ? 'x' : '')).map((e) => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
      const a = kids[i].r, b = kids[j].r, x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1.5) over.push(`in "${t.querySelector('.name').textContent}": ${kids[i].e.className}/${kids[j].e.className} ${Math.round(x)}x${Math.round(y)}`);
    }
  }
  for (const e of document.querySelectorAll('.hud .name, .hud .title, .hud .prompt, .hud .mark, .hud .tag, .hud .key, .hud .cost, .tracker, .toast, .feed .line, .interact-prompt, .wheel-item, .wheel-slot, .wheel-hint, .quest-marker span')) {
    if (!seen(e) || !e.textContent.trim()) continue;
    const c = getComputedStyle(e);
    if ((c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) || (c.overflowY !== 'visible' && e.scrollHeight > e.clientHeight + 1)) cut.push(`${e.className} "${e.textContent.trim().slice(0, 30)}"`);
    // Past the edge of a part that clips what is in it.
    const holder = e.closest('.spell, .wbh-slot, .compass');
    if (holder && holder !== e && getComputedStyle(holder).overflowX !== 'visible' && !e.matches('.mark')) {
      const g = document.createRange();
      g.selectNodeContents(e);
      const r = g.getBoundingClientRect(), h = holder.getBoundingClientRect();
      if (r.left < h.left - 0.5 || r.right > h.right + 0.5 || r.bottom > h.bottom + 0.5) cut.push(`${e.className} "${e.textContent.trim().slice(0, 30)}" past its box`);
    }
  }
  return { over, off, cut: [...new Set(cut)], boxes: Object.fromEntries(parts.map((p) => [p.n, p.r.map(Math.round)])) };
});

/** Everything at once, in the ways it can come at once. `after`: seconds on, when the next message has its turn. */
export const HUD_SCENES = {
  play: { only: ['hint', 'tracker', 'interact'] },
  gun: { gun: true, reload: true },
  gunNext: { gun: true, after: 2.3 },
  ammo: { gun: true, ride: true, without: ['banner'] },
  boss: { boss: true, gun: true },
  bossNext: { boss: true, gun: true, after: 2.3 },
  bossIntro: { boss: true, intro: true, without: ['banner'] },
  dream: { dream: true, boss: true, counter: true },
  counter: { counter: true, ride: true },
  refused: { refused: true, without: ['banner'] },
  rested: { rested: true, without: ['banner'] },
  waves: { wave: true, boss: false, without: ['feed', 'saved', 'tracker', 'interact'] },
  wheel: { wheel: true, boss: true },
  wheelWarning: { wheel: true, boss: true, gun: true, warning: true },
  warning: { warning: true },
  pad: { gamepad: true, gun: true, ride: true, without: ['hint'] },
  padBoss: { gamepad: true, boss: true, counter: true, without: ['hint'] },
  padWheel: { gamepad: true, wheel: true },
};

/** Measure the HUD at one window size in every scene. `see(scene)` may take a picture of each. */
export async function measureHud(page, w, h, { scenes = Object.keys(HUD_SCENES), see = null } = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const known = await page.evaluate(async () => Object.keys((await import('/src/content/spells.ts')).SPELLS));
  const out = { small: new Set(), over: [], off: [], cut: [] };
  for (const name of scenes) {
    await stage(page, { ...HUD_SCENES[name], known });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    for (const t of await smallTexts(page)) if (!/^\S+ \S*(screen|menu)/.test(t)) out.small.add(t);
    const f = await faults(page);
    for (const k of ['over', 'off', 'cut']) out[k].push(...f[k].map((x) => `${name}: ${x}`));
    if (see) await see(name, f);
  }
  out.small = [...out.small];
  return out;
}
