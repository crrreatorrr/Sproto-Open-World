import type { Affinity } from '../content/enemies';
import { POWER } from '../content/packs/c3';
import { SPELL_BY_SLOT, SPELLS, type SpellId } from '../content/spells';
import { TICK_HZ } from '../content/tuning';
import { WAVES } from '../content/waves';
import { costText } from './rpgText';
import { padGlyph, type GamepadInput } from '../input/Gamepad';
import { GUN_KEYS, GUN_PAD, KEYS, PAD, THROW_PAD } from '../input/bindings';
import { keyLabel, promptLabel } from '../input/glyphs';
import { throwOnPad } from '../input/throwing';
import { ICONS, type IconId } from './icons';
import type { RevealKey } from './Reveals';
import { LucidityMeter } from './LucidityMeter';
import { Notices, type Toast } from './notices';

export interface HudVitals {
  hp: number;
  hpMax: number;
  stamina: number;
  staminaMax: number;
  mana: number;
  manaMax: number;
  /** The Jetpack charm's fuel, 0–1, while it is worn (the bar is hidden otherwise). */
  jetFuel?: number | null;
}

/** Something drawn at a projected screen point (px), hidden when off screen or behind the camera. */
export interface HudPoint {
  x: number;
  y: number;
  visible: boolean;
}

/** A status on the enemy under the bar: Chill shows its stacks, Frozen replaces Chill. */
export interface HudStatus {
  id: 'burn' | 'chill' | 'shock' | 'frozen';
  stacks: number;
}

export interface HudEnemy extends HudPoint {
  name: string;
  hp: number;
  hpMax: number;
  /** Revealed weaknesses and resistances of its type (plan §4.6). */
  affinities: { key: RevealKey; affinity: Affinity }[];
  statuses: HudStatus[];
}

/** The local player's spell state for the spell bar (plan §4.4). */
export interface HudSpells {
  mana: number;
  /** Ticks left per spell. */
  cooldowns: Partial<Record<SpellId, number>>;
  /** The spell being cast, if any. */
  casting: SpellId | null;
  /** A cast now would be woven (a melee hit landed within WOVEN.window ticks). */
  woven: boolean;
  /** Spells the player has learned (M3 progress); absent means all four (the yard and the sandbox). */
  learned?: readonly SpellId[];
  /** What each of the four slots holds (C1 loadout); absent means each spell in its home slot. */
  loadout?: readonly (SpellId | null)[];
  /** What the equipped staff multiplies spell costs by; absent means 1. */
  costMult?: number;
  /** The Surge meter (Sprout Surge is ready when it's full). */
  surge?: number;
}

/** The wave runner (`?sandbox=1`): `index` into WAVES (the next wave between waves), `nextIn` in ticks (0 while fighting). */
export interface HudWave {
  index: number;
  loop: number;
  enemiesLeft: number;
  nextIn: number;
}

/** The riposte or guard counter on offer: the button to press and how long is left (ticks). */
export interface HudCounter {
  key: string;
  text: string;
  ticks: number;
}

export interface HudCombat {
  /** A counter-attack is open right now. */
  counter: HudCounter | null;
  player: HudVitals | null;
  /** The locked target, else the enemy the player hit last. */
  enemy: HudEnemy | null;
  /** Lock-on reticle on the locked target's chest. */
  reticle: HudPoint | null;
  /** The dot at the centre of the screen: hidden while locked on or in a menu, lit on an enemy. */
  crosshair: 'off' | 'free' | 'enemy';
  spells: HudSpells | null;
  wave: HudWave | null;
  /** A resident's bark over its head (`ui_bark_bubble`): the line, at the projected point above it. */
  bark?: (HudPoint & { text: string }) | null;
}

interface SpellSlot {
  id: SpellId | null;
  root: HTMLElement;
  key: HTMLElement;
  cd: number;
  /** The cooldown the sweep is drawn against: the spell's own, or a longer swap-in wait. */
  cdFull: number;
  poor: boolean;
  casting: boolean;
  locked: boolean;
}

const SLOTS = [1, 2, 3, 4] as const;
/** Face buttons that cast spells 1–4 while the spell modifier is held (input/CommandBuilder). */
const SPELL_FACE = ['x', 'y', 'b', 'a'] as const;

const icon = (id: IconId, cls: string, extra = '') => `<span class="ico ${cls}">${ICONS[id]}${extra}</span>`;

/** A spell slot's button glyph on the active device: keys 1–4, the modifier plus a face button (LT + X…), or on touch its number (the slot is the button). */
export function spellSlotGlyph(slot: number, device: GamepadInput['device'], style: GamepadInput['style'], gunLayout = false): string {
  if (device === 'touch') return String(SLOTS[slot]);
  const mod = gunLayout ? (GUN_PAD.spellModifier[0] ?? 'lb') : (PAD.spellModifier[0] ?? 'lt');
  const keys = gunLayout ? GUN_KEYS : KEYS;
  return device === 'gamepad' ? `${padGlyph(mod, style)}+${padGlyph(SPELL_FACE[slot], style)}` : keyLabel(keys[`spell${SLOTS[slot]}`][0] ?? '');
}

/** A spell with no icon of its own (Pacha's, until the art pass) borrows its element's. */
const ELEMENT_ICON: Partial<Record<NonNullable<(typeof SPELLS)[SpellId]['element']>, IconId>> = { fire: 'blast', ice: 'frostNova', lightning: 'chainZap', nature: 'vinePull' };
const spellIconId = (id: SpellId): IconId => (Object.hasOwn(ICONS, id) ? (id as IconId) : ELEMENT_ICON[SPELLS[id]?.element ?? 'arcane'] ?? 'arcane');

/** A spell's icon (or an empty slot's ring), for the HUD and the Powers tab. */
export const spellIcon = (id: SpellId | null, cls = 'spell-ico'): string => (id ? icon(spellIconId(id), cls) : `<span class="ico ${cls} empty"></span>`);

interface Bar {
  root: HTMLElement;
  fill: HTMLElement;
  /** Trails the fill down so a hit shows how much it took. */
  lag: HTMLElement;
  value: number;
  lagValue: number;
}

/** Classes that play a CSS animation once (banners, the boss card, flashes and pulses). */
const ONE_SHOT_CLASSES = ['go', 'bump', 'flash', 'flash-mana', 'flash-cd', 'pulse'];

/** Restart a CSS animation class. */
function restartClass(el: HTMLElement, cls: string): void {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function bar(cls: string, label?: string): Bar {
  const root = document.createElement('div');
  root.className = `bar ${cls}`;
  const lag = document.createElement('div');
  lag.className = 'lag';
  const fill = document.createElement('div');
  fill.className = 'fill';
  root.append(lag, fill);
  if (label) {
    const l = document.createElement('span');
    l.className = 'label';
    l.textContent = label;
    root.append(l);
  }
  return { root, fill, lag, value: -1, lagValue: 1 };
}

/**
 * The play HUD: vitals (top left), an enemy health bar and the lock-on reticle projected over the
 * world, and control prompts that follow the last device used (keyboard +
 * mouse or a pad, with the pad's own glyphs), plus a "click to look" hint when the mouse isn't
 * captured. M1b adds the spell bar (costs, cooldown sweeps, device glyphs), status and
 * weakness/resistance icons on the enemy bar, the wave runner's counter and banners, and toasts.
 * Writes to the DOM only when a value changes.
 */
export class Hud {
  readonly root: HTMLElement;
  private readonly prompts: HTMLElement;
  private readonly clickHint: HTMLElement;
  private readonly hp = bar('hp');
  private readonly stamina = bar('stamina');
  private readonly mana = bar('mana');
  /** Only while dreaming (`ui_lucidity_meter`). */
  readonly lucidity = new LucidityMeter();
  private readonly jet = bar('jet', 'JET');
  private readonly enemy: HTMLElement;
  private readonly enemyName: HTMLElement;
  private readonly enemyBar = bar('enemy-hp');
  private readonly enemyStatus: HTMLElement;
  private readonly enemyAffinity: HTMLElement;
  private readonly reticle: HTMLElement;
  private readonly crosshair: HTMLElement;
  private readonly barkEl: HTMLElement;
  private readonly spellBar: HTMLElement;
  private readonly slots: SpellSlot[];
  private readonly waveInfo: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly counterKey: HTMLElement;
  private readonly counterText: HTMLElement;
  private readonly counterTime: HTMLElement;
  /** The ticks the prompt on screen started with: its timer bar's full length. */
  private counterFull = 0;
  /** The banner and the toasts: what shows, what waits (held under a full menu, QA QST-07). */
  private readonly notices: Notices;
  private last = '';
  private lastEnemyName = '';
  private lastStatus = '';
  private lastAffinity = '';
  private lastGlyphs = '';
  /** A slot was refilled: its key glyph must be written again. */
  private slotsChanged = false;
  private lastWave = '';
  private woven = false;
  private readonly narrow = window.matchMedia('(max-width: 740px)');
  private costMult = 1;

  constructor(host: HTMLElement, pause: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    const vitals = document.createElement('div');
    vitals.className = 'vitals';
    vitals.append(this.hp.root, this.stamina.root, this.mana.root, this.jet.root);
    this.enemy = document.createElement('div');
    this.enemy.className = 'enemy-bar';
    this.enemyName = document.createElement('div');
    this.enemyName.className = 'name';
    // Statuses hang off the bar's right end and reveals sit under it, so neither shifts the bar.
    const barRow = document.createElement('div');
    barRow.className = 'bar-row';
    this.enemyStatus = document.createElement('div');
    this.enemyStatus.className = 'statuses';
    barRow.append(this.enemyBar.root, this.enemyStatus);
    this.enemyAffinity = document.createElement('div');
    this.enemyAffinity.className = 'affinities';
    this.enemy.append(this.enemyName, barRow, this.enemyAffinity);
    this.reticle = document.createElement('div');
    this.reticle.className = 'reticle';
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.barkEl = document.createElement('div');
    this.barkEl.className = 'bark-bubble';
    this.prompts = document.createElement('div');
    this.prompts.className = 'prompts';
    this.clickHint = document.createElement('div');
    this.clickHint.className = 'click-hint';
    this.clickHint.textContent = 'Click to look around';
    this.spellBar = document.createElement('div');
    this.spellBar.className = 'spell-bar';
    this.slots = SLOTS.map((n) => {
      const root = document.createElement('div');
      root.className = 'spell';
      this.spellBar.append(root);
      const sl: SpellSlot = { id: null, root, key: root, cd: -1, cdFull: 1, poor: false, casting: false, locked: false };
      this.fillSlot(sl, SPELL_BY_SLOT[n]);
      return sl;
    });
    this.waveInfo = document.createElement('div');
    this.waveInfo.className = 'wave-info';
    this.banner = document.createElement('div');
    this.banner.className = 'wave-banner';
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'toast';
    // Room for the banner and a toast at once; a smaller window shows one, then the other (QA PLAY-10).
    const roomy = window.matchMedia('(min-width: 1280px) and (min-height: 720px)');
    this.notices = new Notices({
      showToast: (t) => this.showToast(t),
      hideToast: () => this.toastEl.classList.remove('active'),
      showBanner: (title, sub) => {
        this.banner.innerHTML = `<div class="title">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`;
        restartClass(this.banner, 'go');
      },
      hideBanner: () => this.banner.classList.remove('go'),
    }, () => !roomy.matches);
    this.counterEl = document.createElement('div');
    this.counterEl.className = 'counter-prompt';
    this.counterKey = document.createElement('kbd');
    this.counterText = document.createElement('span');
    this.counterTime = document.createElement('div');
    this.counterTime.className = 'time';
    this.counterEl.append(this.counterKey, this.counterText, this.counterTime);
    this.root.append(vitals, this.lucidity.root, this.enemy, this.reticle, this.crosshair, this.barkEl, this.waveInfo, this.banner, this.toastEl, this.counterEl, this.spellBar, this.prompts, this.clickHint);
    const pauseButton = document.createElement('button');
    pauseButton.className = 'shrine-touch-pause';
    pauseButton.type = 'button';
    pauseButton.textContent = 'Ⅱ';
    pauseButton.setAttribute('aria-label', 'Pause game');
    pauseButton.addEventListener('click', pause);
    this.root.append(pauseButton);
    host.appendChild(this.root);
    // The HUD hides under every menu, and showing it again restarts any animation still on an element:
    // a one-shot's class goes as soon as it has played, so an old banner doesn't come back on resume.
    this.root.addEventListener('animationend', (e) => (e.target as HTMLElement).classList.remove(...ONE_SHOT_CLASSES));
  }

  set visible(v: boolean) {
    this.root.classList.toggle('active', v);
  }

  update(pad: GamepadInput, mouseLocked: boolean, gunLayout = false, dualWield = false, canRide = true, mouseRefused = false, canThrow = false): void {
    const d = pad.device, s = pad.style;
    const p = (keys: readonly string[], padB: readonly string[]) => promptLabel(d, s, keys, padB);
    const move = d === 'gamepad' ? 'Left stick' : `${p(KEYS.forward, [])}${p(KEYS.left, [])}${p(KEYS.back, [])}${p(KEYS.right, [])}`;
    // A gun in hand has its own layout: fire, zoom, reload and one melee button.
    // Two guns: a trigger each, and on a pad a bumper tap reloads each (the mouse reloads both with one key).
    const pad2 = d === 'gamepad';
    const fight: [string, string][] = gunLayout && dualWield
      ? [
          [p(GUN_KEYS.fire, GUN_PAD.aim), 'Left gun'],
          [p(GUN_KEYS.aim, GUN_PAD.fire), 'Right gun'],
          ...(pad2
            ? ([[`${p([], GUN_PAD.spellModifier)} / ${p([], GUN_PAD.melee)}`, 'Reload left / right'], [p([], GUN_PAD.reload), 'Reload both'], [p([], GUN_PAD.melee), 'Melee (hold)']] as [string, string][])
            : ([[p(GUN_KEYS.reload, []), 'Reload both'], [p(GUN_KEYS.melee, []), 'Melee (hold: heavy)']] as [string, string][])),
          [p(KEYS.dodge, PAD.dodge), 'Dodge'],
        ]
      : gunLayout
      ? [
          [p(GUN_KEYS.fire, GUN_PAD.fire), 'Fire'],
          [p(GUN_KEYS.aim, GUN_PAD.aim), 'Zoom'],
          [p(GUN_KEYS.reload, GUN_PAD.reload), 'Reload'],
          [p(GUN_KEYS.melee, GUN_PAD.melee), 'Melee (hold: heavy)'],
          [p(KEYS.dodge, PAD.dodge), 'Dodge'],
        ]
      : [
          [p(KEYS.light, PAD.light), 'Light'],
          [p(KEYS.heavy, PAD.heavy), 'Heavy (hold)'],
          [p(KEYS.dodge, PAD.dodge), 'Dodge'],
          [p(KEYS.block, PAD.block), 'Block'],
        ];
    const items: [key: string, does: string, style?: string][] = [
      [move, 'Move'],
      ...fight,
      [p(KEYS.lock, PAD.lock), 'Lock on'],
      [p(KEYS.sprint, PAD.sprint), 'Sprint'],
      [p(KEYS.jump, PAD.jump), 'Jump'],
      ...(canRide ? [[p(KEYS.callMount, PAD.callMount), 'Call bull'] as [string, string]] : []),
      ...(canThrow && (d === 'kbm' ? KEYS.throw.some(Boolean) : throwOnPad(gunLayout)) ? [[p(KEYS.throw, [THROW_PAD.throw]), 'Throw', ' throw'] as [string, string, string]] : []),
      [p(KEYS.pause, PAD.pause), 'Pause'],
    ];
    const html = items.map(([k, v, style = '']) => `<span class="prompt${style}"><kbd>${k}</kbd>${v}</span>`).join('');
    if (html !== this.last) {
      this.last = html;
      this.prompts.innerHTML = html;
    }
    this.clickHint.classList.toggle('active', d === 'kbm' && !mouseLocked);
    const hint = !mouseRefused ? 'Click to look around' : this.narrow.matches ? 'Move the mouse to look around' : "Your browser won't hold the mouse here: move it over the game to look around";
    if (this.clickHint.textContent !== hint) this.clickHint.textContent = hint;
    // Spell glyphs follow the device: keys 1–4, or the modifier plus a face button (LT + X…).
    const glyphs = this.slots.map((_, i) => spellSlotGlyph(i, d, s, gunLayout));
    const g = glyphs.join('|');
    if (g !== this.lastGlyphs || this.slotsChanged) {
      this.slotsChanged = false;
      this.lastGlyphs = g;
      this.slots.forEach((sl, i) => (sl.key.textContent = glyphs[i]));
      this.spellBar.classList.toggle('pad', d === 'gamepad');
    }
  }

  /** Bars, the enemy bar and the reticle, once per rendered frame while playing. */
  combat(c: HudCombat, dt: number): void {
    const v = c.player;
    if (v) {
      this.setBar(this.hp, v.hp / Math.max(1, v.hpMax), dt);
      this.setBar(this.stamina, v.stamina / Math.max(1, v.staminaMax), dt);
      this.setBar(this.mana, v.mana / Math.max(1, v.manaMax), dt);
      const worn = v.jetFuel !== undefined && v.jetFuel !== null;
      this.jet.root.classList.toggle('active', worn);
      if (worn) this.setBar(this.jet, v.jetFuel!, dt);
    }
    const e = c.enemy;
    const showEnemy = !!e && e.visible;
    this.enemy.classList.toggle('active', showEnemy);
    if (e && showEnemy) {
      if (e.name !== this.lastEnemyName) {
        this.lastEnemyName = e.name;
        this.enemyName.textContent = e.name;
        // A new enemy: no trailing chunk from the last one.
        this.enemyBar.lagValue = e.hp / Math.max(1, e.hpMax);
      }
      this.setBar(this.enemyBar, e.hp / Math.max(1, e.hpMax), dt);
      this.enemy.style.transform = `translate3d(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      this.enemyIcons(e);
    }
    if (c.spells) this.spellState(c.spells);
    this.spellBar.classList.toggle('active', !!c.spells);
    this.waveState(c.wave);
    this.counterState(c.counter);
    this.notices.tick(dt);
    this.crosshair.classList.toggle('active', c.crosshair !== 'off');
    this.crosshair.classList.toggle('on-enemy', c.crosshair === 'enemy');
    const r = c.reticle;
    const showReticle = !!r && r.visible;
    this.reticle.classList.toggle('active', showReticle);
    if (r && showReticle) this.reticle.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    const b = c.bark;
    const showBark = !!b && b.visible;
    this.barkEl.classList.toggle('active', showBark);
    if (b && showBark) {
      if (this.barkEl.textContent !== b.text) this.barkEl.textContent = b.text;
      this.barkEl.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  /** The prompt for a riposte or guard counter, with the button for the device in use and a timer bar. */
  private counterState(c: HudCounter | null): void {
    this.counterEl.classList.toggle('active', !!c);
    if (!c) {
      this.counterFull = 0;
      return;
    }
    if (this.counterKey.textContent !== c.key) this.counterKey.textContent = c.key;
    if (this.counterText.textContent !== c.text) {
      this.counterText.textContent = c.text;
      this.counterFull = 0;
    }
    this.counterFull = Math.max(this.counterFull, c.ticks);
    this.counterTime.style.transform = `scaleX(${(c.ticks / this.counterFull).toFixed(3)})`;
  }

  /** Dodge or attack pressed with no stamina: the bar flashes (plan §4.3). */
  flashStamina(): void {
    restartClass(this.stamina.root, 'flash');
  }

  /** A spell pressed with too little mana, or on cooldown: its slot flashes (and the mana bar for mana). */
  flashSpell(spell: SpellId, why: 'mana' | 'cooldown'): void {
    const sl = this.slots.find((x) => x.id === spell);
    if (sl) restartClass(sl.root, why === 'mana' ? 'flash-mana' : 'flash-cd');
    if (why === 'mana') restartClass(this.mana.root, 'flash');
  }

  /** A big centred card ("Wave 2", "Wave cleared") that pops in and fades by itself. */
  waveBanner(title: string, sub = ''): void {
    this.notices.banner(title, sub);
  }

  /**
   * A one-line explanation under the top of the screen, shown for a few seconds; they queue. `now`:
   * the answer to something just done, or a warning: shown at once, even while a full menu holds the
   * others. `fresh`: dropped if it would show later than this (s).
   */
  toast(text: string, extra?: Omit<Toast, 'text'>): void {
    this.notices.toast({ text, ...extra });
  }

  /**
   * A full menu (a shrine, a shop, the Brick Phone, the pause menu) is open, or not: while one is,
   * the banner and the toasts wait for it to close (QA QST-07).
   */
  holdNotices(on: boolean): void {
    this.notices.hold(on);
  }

  /** A boss's name is up for `sec`: in a small window the banner and the toasts wait for their place. `stop` takes it down. */
  coverNotices(sec: number, stop: () => void): void {
    this.notices.cover(sec, stop);
  }

  /** Drop the toast on screen and any queued: a session's toasts never carry into the next. */
  clearToasts(): void {
    this.notices.clear();
  }

  /** The toast on screen, if any (QA). */
  get toastText(): string | null {
    return this.notices.toastText;
  }

  private enemyIcons(e: HudEnemy): void {
    const sk = e.statuses.map((x) => `${x.id}${x.stacks}`).join(',');
    if (sk !== this.lastStatus) {
      this.lastStatus = sk;
      this.enemyStatus.innerHTML = e.statuses
        .map((x) => icon(x.id, `status ${x.id}`, x.id === 'chill' && x.stacks > 1 ? `<b>${x.stacks}</b>` : ''))
        .join('');
    }
    const ak = e.affinities.map((x) => `${x.key}${x.affinity}`).join(',');
    if (ak !== this.lastAffinity) {
      this.lastAffinity = ak;
      // Weak and resist read without colour too: a ▲ or ▼ beside the icon.
      this.enemyAffinity.innerHTML = e.affinities
        .map((x) => icon(x.key, `aff ${x.affinity}`, x.affinity === 'weak' ? '<i>▲</i>' : x.affinity === 'resist' ? '<i>▼</i>' : ''))
        .join('');
    }
  }

  /** Show a spell (or an empty slot) in a HUD slot: name, icon, cost, a fresh sweep. */
  private fillSlot(sl: SpellSlot, id: SpellId | null): void {
    sl.id = id;
    const def = id ? SPELLS[id] : null;
    sl.root.dataset.spell = id ?? '';
    sl.root.classList.toggle('empty', !id);
    sl.root.innerHTML = `<div class="sweep"></div>${spellIcon(id)}<div class="name">${def?.name ?? 'Empty'}</div><div class="cost">${def && !def.meter ? costText(def.cost * this.costMult) : ''}</div><kbd class="key"></kbd>`;
    sl.key = sl.root.querySelector('.key') as HTMLElement;
    sl.cd = -1;
    sl.cdFull = def?.cooldown ?? 1;
    sl.poor = sl.casting = sl.locked = false;
    sl.root.classList.remove('cooling', 'poor', 'casting', 'locked');
    this.slotsChanged = true;
  }

  /** What the HUD's four slots show, in order (QA). */
  get slotSpells(): (SpellId | null)[] {
    return this.slots.map((s) => s.id);
  }

  private spellState(sp: HudSpells): void {
    const costMult = sp.costMult ?? 1;
    if (costMult !== this.costMult) {
      this.costMult = costMult;
      for (const sl of this.slots) this.fillSlot(sl, sl.id);
    }
    this.slots.forEach((sl, i) => {
      const want = sp.loadout ? (sp.loadout[i] ?? null) : SPELL_BY_SLOT[SLOTS[i]];
      if (want !== sl.id) this.fillSlot(sl, want);
    });
    for (const sl of this.slots) {
      if (!sl.id) continue;
      const def = SPELLS[sl.id];
      // A swapped-in power can wait longer than its own cooldown: the sweep runs over the whole wait.
      const left = sp.cooldowns[sl.id] ?? 0;
      sl.cdFull = left > 0 ? Math.max(sl.cdFull, left) : def.cooldown;
      const cd = Math.round((left / Math.max(1, sl.cdFull)) * 100) / 100;
      if (cd !== sl.cd) {
        sl.cd = cd;
        sl.root.style.setProperty('--cd', String(cd));
        sl.root.classList.toggle('cooling', cd > 0);
      }
      const poor = def.meter ? (sp.surge ?? 0) < POWER.surge.max : sp.mana < def.cost * costMult;
      if (poor !== sl.poor) {
        sl.poor = poor;
        sl.root.classList.toggle('poor', poor);
      }
      const casting = sp.casting === sl.id;
      if (casting !== sl.casting) {
        sl.casting = casting;
        sl.root.classList.toggle('casting', casting);
      }
      // Not learned yet (quests teach them, plan §6.2): the slot shows, dimmed and padlocked.
      const locked = !!sp.learned && !sp.learned.includes(sl.id);
      if (locked !== sl.locked) {
        sl.locked = locked;
        sl.root.classList.toggle('locked', locked);
      }
    }
    if (sp.woven !== this.woven) {
      this.woven = sp.woven;
      this.spellBar.classList.toggle('woven', sp.woven);
    }
  }

  private waveState(w: HudWave | null): void {
    let text = '';
    if (w) {
      // Waves are numbered on through the loops (the sim's `wave` events count the same way);
      // between waves `index` already points at the next one.
      const n = w.index + 1 + w.loop * WAVES.length;
      text = w.nextIn > 0 ? `Wave ${n}<span>arrives in ${Math.ceil(w.nextIn / TICK_HZ)}</span>` : `Wave ${n}<span>${w.enemiesLeft} ${w.enemiesLeft === 1 ? 'enemy' : 'enemies'} left</span>`;
    }
    if (text !== this.lastWave) {
      this.lastWave = text;
      this.waveInfo.innerHTML = text;
      this.waveInfo.classList.toggle('active', !!text);
    }
  }

  private showToast(t: Toast): void {
    this.toastEl.classList.remove('rare', 'epic');
    if (t.rarity) this.toastEl.classList.add(t.rarity);
    if (t.iconUrl) {
      const img = document.createElement('img');
      img.className = 'relic-art';
      img.alt = '';
      img.width = 32;
      img.height = 32;
      img.decoding = 'async';
      img.src = t.iconUrl;
      this.toastEl.replaceChildren(img, document.createTextNode(t.text));
    } else if (t.icon) {
      this.toastEl.innerHTML = `<span class="relic-art">${t.icon}</span>${t.text}`;
    } else this.toastEl.textContent = t.text;
    restartClass(this.toastEl, 'active');
  }

  private setBar(b: Bar, frac: number, dt: number): void {
    const f = Math.min(1, Math.max(0, frac));
    if (Math.abs(f - b.value) > 1e-4) {
      b.value = f;
      b.fill.style.transform = `scaleX(${f.toFixed(4)})`;
    }
    // The lag chunk drains down to the fill (fast at first); it snaps up on a heal.
    const lag = f >= b.lagValue ? f : b.lagValue - Math.max(0.0015, (b.lagValue - f) * 4 * dt);
    if (Math.abs(lag - b.lagValue) > 1e-4) {
      b.lagValue = Math.max(f, lag);
      b.lag.style.transform = `scaleX(${b.lagValue.toFixed(4)})`;
    }
  }
}
