import { GUN_KEYS, KEYS } from '../../input/bindings';
import { TOUCH_KEYS, type Action } from '../../input/touch/TouchInput';
import type { Held } from '../../input/touch/TouchSurface';

/**
 * Which buttons the screen shows, and what each one holds: plain data, no page needed (TouchControls.ts
 * draws it, touchControls.css places each spot). A button holds the binding array that CommandBuilder
 * reads in the same layout, so a rebind never reaches it and nothing else has to know about touch.
 */

/** What App tells the controls each frame. */
export interface TouchFrame {
  /** Playing, with no menu, veil or death screen up, and the fingers are the device in use. */
  active: boolean;
  /** A gun is in hand; two guns are. */
  gun: boolean;
  dual: boolean;
  /** The gun's zoom is up. */
  zoomed: boolean;
  riding: boolean;
  flying: boolean;
  /** The bull's gallop (or boost) is on. */
  gallop: boolean;
  /** The interact button does something: someone or something in reach, or the saddle to get off. */
  interact: boolean;
  /** A target is locked. */
  locked: boolean;
  /** The bull can be called here; the tabbed menu exists here (not in the yard or the wave runner). */
  canRide: boolean;
  hasMenu: boolean;
  /** Tonics left. */
  tonics: number;
  /** The movement tech learned so far: the sim ignores the rest, so it gets no button. Absent: show all three. */
  tech?: Readonly<{ slide: boolean; dash: boolean; grapple: boolean }>;
  /** A totem is worn: Interact held with nothing in reach plants it. */
  totem?: boolean;
  /** There is water here to throw things into (src/world/water/Throwing.ts). */
  throws?: boolean;
  /** A spell is attuned: with none (all let go at a shrine) the wheel has nothing to open on. Absent: there is one. */
  spells?: boolean;
}

/** Both triggers at once: a thumb can't hold two buttons, and a pair is nearly always fired together. */
const BOTH_GUNS: readonly Action[] = [GUN_KEYS.fire, GUN_KEYS.aim];
/** The totem is planted by Interact, held. The prompt that waves holds Interact too (src/app/greeting.ts): the second one tells the two apart. */
const TOTEM: readonly Action[] = [KEYS.interact, TOUCH_KEYS.totem];

type Layer = 'staff' | 'gun';
interface ButtonDef {
  /** Under the icon, in a word (12px, so it must be short). */
  label: string;
  /** What it holds in each layout: null for one that only changes the screen. */
  held: (layer: Layer) => Held | null;
  /** Dragging it turns the camera too: anything held, so the same thumb can aim. */
  look?: true;
  /** The HUD's own part, made tappable: not drawn here. */
  hud?: true;
}
const both = (held: Held | null) => () => held;
const spell = (n: 1 | 2 | 3 | 4): ButtonDef => ({ label: `Spell ${n}`, held: (l) => (l === 'gun' ? GUN_KEYS : KEYS)[`spell${n}`], look: true, hud: true });
const weapon = (n: 1 | 2 | 3 | 4): ButtonDef => ({ label: `Weapon ${n}`, held: both(GUN_KEYS[`slot${n}`]), hud: true });

export const BUTTONS = {
  // The staff.
  light: { label: 'Attack', held: both(KEYS.light), look: true },
  heavy: { label: 'Heavy', held: both(KEYS.heavy), look: true },
  block: { label: 'Block', held: both(KEYS.block), look: true },
  // Guns.
  fire: { label: 'Fire', held: both(GUN_KEYS.fire), look: true },
  fireBoth: { label: 'Fire', held: both(BOTH_GUNS), look: true },
  fireLeft: { label: 'Left', held: both(GUN_KEYS.fire), look: true },
  fireRight: { label: 'Right', held: both(GUN_KEYS.aim), look: true },
  zoom: { label: 'Zoom', held: both(GUN_KEYS.aim), look: true },
  melee: { label: 'Melee', held: both(GUN_KEYS.melee), look: true },
  reload: { label: 'Reload', held: both(GUN_KEYS.reload) },
  reloadLeft: { label: 'Load L', held: both(TOUCH_KEYS.reloadLeft) },
  reloadRight: { label: 'Load R', held: both(TOUCH_KEYS.reloadRight) },
  // On foot, with either.
  dodge: { label: 'Dodge', held: both(KEYS.dodge) },
  jump: { label: 'Jump', held: both(KEYS.jump), look: true },
  lock: { label: 'Lock', held: both(KEYS.lock) },
  potion: { label: 'Tonic', held: both(KEYS.potion) },
  slide: { label: 'Slide', held: both(GUN_KEYS.slide) },
  dash: { label: 'Dash', held: both(GUN_KEYS.dash) },
  grapple: { label: 'Hook', held: both(GUN_KEYS.grapple), look: true },
  callMount: { label: 'Bull', held: both(KEYS.callMount) },
  totem: { label: 'Totem', held: both(TOTEM) },
  throw: { label: 'Throw', held: both(KEYS.throw), look: true },
  nextThrow: { label: 'Next', held: both(KEYS.nextThrow) },
  // The bull: a dodge in the saddle is its charge, and sprint is the gallop.
  charge: { label: 'Charge', held: both(KEYS.dodge) },
  gallop: { label: 'Gallop', held: both(KEYS.sprint) },
  boost: { label: 'Boost', held: both(KEYS.sprint) },
  land: { label: 'Drop', held: both(KEYS.jump), look: true },
  // The screen's own.
  wheel: { label: 'Spells', held: both(KEYS.spellWheel) },
  more: { label: 'More', held: both(null) },
  menu: { label: 'Menu', held: both(KEYS.questLog) },
  pause: { label: 'Pause', held: both(KEYS.pause), hud: true },
  interact: { label: 'Interact', held: both(KEYS.interact), hud: true },
  spell1: spell(1), spell2: spell(2), spell3: spell(3), spell4: spell(4),
  slot1: weapon(1), slot2: weapon(2), slot3: weapon(3), slot4: weapon(4),
} as const satisfies Record<string, ButtonDef>;
export type ButtonName = keyof typeof BUTTONS;

/** The HUD's own parts a finger can press, by selector: they already show the cooldown, the ammo, the name. */
export const HUD_PARTS: readonly [selector: string, names: readonly ButtonName[]][] = [
  ['.spell-bar .spell', ['spell1', 'spell2', 'spell3', 'spell4']],
  ['.wbh-slot', ['slot1', 'slot2', 'slot3', 'slot4']],
  ['.interact-prompt', ['interact']],
  ['.counter-prompt', ['heavy']],
  ['.shrine-touch-pause', ['pause']],
];

/**
 * Where a button can be (touchControls.css has the places): the main one under the right thumb, an inner
 * and an outer arc round it, the row at the top right, and the arc that More opens.
 */
export type Spot = 'main' | `in${1 | 2 | 3 | 4}` | `out${1 | 2 | 3 | 4 | 5 | 6 | 7}` | `top${1 | 2 | 3 | 4}` | `more${number}`;
type Layout = Partial<Record<Spot, ButtonName>>;
export type Weapon = 'staff' | 'gun' | 'dual';
export type Way = 'foot' | 'ride' | 'fly';

/** The same place does the same kind of thing in every mode: a thumb learns it once. */
const SHARED: Layout = { in1: 'dodge', in4: 'jump', out1: 'spell1', out2: 'spell2', out3: 'spell3', out4: 'spell4', out6: 'potion', out7: 'lock', top3: 'menu', top4: 'pause' };
const STAFF: Layout = { ...SHARED, main: 'light', in2: 'block', in3: 'heavy' };
const GUN: Layout = { ...SHARED, main: 'fire', in2: 'zoom', in3: 'melee', out5: 'reload' };
/** Two guns never zoom, so the reload has the zoom's place. One hand at a time is under More. */
const DUAL: Layout = { ...SHARED, main: 'fireBoth', in2: 'reload', in3: 'melee' };
const FOOT: Layout = { top1: 'callMount' };
/** In the saddle a guard moves out for the gallop, and no gun zooms. Getting off is the prompt itself. */
const RIDE: Layout = { in1: 'charge', in2: 'gallop' };
/** In the air a dodge is no charge (it moves nothing, but a blow still misses), and three quick jumps drop out of flight. */
const FLY: Layout = { in1: 'dodge', in2: 'boost', in4: 'land' };

export const LAYOUTS: Record<Weapon, Record<Way, Layout>> = {
  staff: { foot: { ...STAFF, ...FOOT }, ride: { ...STAFF, ...RIDE, out5: 'block' }, fly: { ...STAFF, ...FLY, out5: 'block' } },
  gun: { foot: { ...GUN, ...FOOT }, ride: { ...GUN, ...RIDE }, fly: { ...GUN, ...FLY } },
  dual: { foot: { ...DUAL, ...FOOT }, ride: { ...DUAL, ...RIDE, out5: 'reload' }, fly: { ...DUAL, ...FLY, out5: 'reload' } },
};

export interface Placed {
  name: ButtonName;
  spot: Spot;
}

export const weaponOf = (f: Pick<TouchFrame, 'gun' | 'dual'>): Weapon => (!f.gun ? 'staff' : f.dual ? 'dual' : 'gun');
export const wayOf = (f: Pick<TouchFrame, 'riding' | 'flying'>): Way => (!f.riding ? 'foot' : f.flying ? 'fly' : 'ride');

/**
 * What a button holds right now (TouchSurface asks when a finger lands, and again when the buttons change).
 * `inHand`: the slot of the weapon in hand, whose own button goes on to the next weapon.
 */
export function heldBy(name: string, gun: boolean, inHand = ''): Held | null {
  if (name === inHand) return GUN_KEYS.swapWeapon;
  return Object.hasOwn(BUTTONS, name) ? BUTTONS[name as ButtonName].held(gun ? 'gun' : 'staff') : null;
}

/** The rarer actions, the ones a thumb wants soonest first: under More, or in its place when there is only one. */
export function moreButtons(f: TouchFrame): ButtonName[] {
  const out: ButtonName[] = [];
  const foot = !f.riding;
  if (foot && f.hasMenu) for (const t of ['dash', 'slide', 'grapple'] as const) if (f.tech?.[t] ?? true) out.push(t);
  if (f.gun && f.dual) out.push('fireLeft', 'fireRight', 'reloadLeft', 'reloadRight');
  // Two guns fill the arc, and both hands: put one away to throw.
  if (f.throws && !f.dual) out.push('throw', 'nextThrow');
  if (foot && f.totem && !f.interact) out.push('totem');
  if (f.hasMenu && (f.spells ?? true)) out.push('wheel');
  return out;
}

/** Every button on the screen now. `more`: its arc is open. `wheel`: the spell wheel is, which has the screen to itself. */
export function buttonsFor(f: TouchFrame, more = false, wheel = false): Placed[] {
  if (!f.active) return [];
  if (wheel) return [{ name: 'wheel', spot: 'top2' }, { name: 'pause', spot: 'top4' }];
  const layout = LAYOUTS[weaponOf(f)][wayOf(f)];
  const out: Placed[] = [];
  for (const [spot, name] of Object.entries(layout) as [Spot, ButtonName][]) {
    if (name === 'callMount' && !f.canRide) continue;
    // No bag, no tonics and no tabs in the yard and the wave runner.
    if ((name === 'menu' || name === 'potion') && !f.hasMenu) continue;
    out.push({ name, spot });
  }
  const rare = moreButtons(f);
  if (rare.length === 1) out.push({ name: rare[0], spot: 'top2' });
  else if (rare.length) {
    out.push({ name: 'more', spot: 'top2' });
    if (more) rare.forEach((name, i) => out.push({ name, spot: `more${i + 1}` }));
  }
  return out;
}

/** Whether a finger landing here takes the stick: the left side, under the vitals and the tracker. */
export function inStickZone(x: number, y: number, width: number, height: number): boolean {
  return x < width * 0.4 && y > height * (height > width ? 0.5 : 0.3);
}
