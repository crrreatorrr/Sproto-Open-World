import { describe, expect, it } from 'vitest';
import { GUN_KEYS, KEYS } from '../../src/input/bindings';
import { TOUCH_KEYS, type Action } from '../../src/input/touch/TouchInput';
import { BUTTONS, buttonsFor, heldBy, HUD_PARTS, inStickZone, moreButtons, type ButtonName, type TouchFrame } from '../../src/ui/touch/touchLayout';
import { TOUCH_HELP } from '../../src/ui/touch/touchHelp';
import { TOUCH_ICONS } from '../../src/ui/touch/touchIcons';
import { tipText, type TipId } from '../../src/ui/tutorial';

const foot: TouchFrame = {
  active: true, gun: false, dual: false, zoomed: false, riding: false, flying: false, gallop: false, interact: true, locked: false,
  canRide: true, hasMenu: true, tonics: 3, tech: { slide: true, dash: true, grapple: true }, totem: true, throws: true,
};
const MODES: Record<string, TouchFrame> = {};
for (const [weapon, w] of [['staff', {}], ['gun', { gun: true }], ['dual', { gun: true, dual: true }]] as const) {
  MODES[weapon] = { ...foot, ...w };
  MODES[`${weapon} riding`] = { ...foot, ...w, riding: true };
  MODES[`${weapon} flying`] = { ...foot, ...w, riding: true, flying: true, interact: false };
}
/**
 * Everything a finger can press in this mode, with More open: the layout's buttons and the HUD's own parts
 * (touch-controls-dom.test.ts finds each of those in the HUD as it is really built). The counter prompt is
 * left out, as it is there for a second at most.
 */
const names = (f: TouchFrame): ButtonName[] => [...new Set([
  ...buttonsFor(f, true).map((b) => b.name),
  ...HUD_PARTS.filter(([s]) => s !== '.counter-prompt' && (s !== '.interact-prompt' || f.interact)).flatMap(([, n]) => n),
])];
const held = (f: TouchFrame, inHand?: string): Action[] => names(f).flatMap((n) => {
  const h = heldBy(n, f.gun, inHand);
  return !h ? [] : Array.isArray(h[0]) ? [...(h as readonly Action[])] : [h as Action];
});

/** What CommandBuilder and App read in each mode, that the sim answers to there. */
const ALWAYS = [KEYS.jump, KEYS.potion, KEYS.lock, KEYS.questLog, KEYS.pause, KEYS.spellWheel, GUN_KEYS.slot1, GUN_KEYS.slot2, GUN_KEYS.slot3, GUN_KEYS.slot4];
const ON_FOOT = [KEYS.interact, KEYS.dodge, KEYS.callMount, GUN_KEYS.slide, GUN_KEYS.dash, GUN_KEYS.grapple];
const RIDING = [KEYS.interact, KEYS.dodge, KEYS.sprint];
const FLYING = [KEYS.sprint];
const STAFF = [KEYS.light, KEYS.heavy, KEYS.block, KEYS.spell1, KEYS.spell2, KEYS.spell3, KEYS.spell4];
const GUN = [GUN_KEYS.fire, GUN_KEYS.melee, GUN_KEYS.reload, GUN_KEYS.spell1, GUN_KEYS.spell2, GUN_KEYS.spell3, GUN_KEYS.spell4];
const DUAL = [...GUN, GUN_KEYS.aim, TOUCH_KEYS.reloadLeft, TOUCH_KEYS.reloadRight];

describe('the touch buttons', () => {
  for (const [mode, f] of Object.entries(MODES)) {
    it(`${mode}: every action has a button that holds what the game reads there`, () => {
      const want = [...ALWAYS, ...(f.flying ? FLYING : f.riding ? RIDING : ON_FOOT), ...(!f.gun ? STAFF : f.dual ? DUAL : f.riding ? GUN : [...GUN, GUN_KEYS.aim])];
      const have = held(f);
      // By identity: a rebind changes what is in the array, and the per-hand reloads are both empty.
      for (const action of want) expect(have.some((a) => a === action), JSON.stringify(action)).toBe(true);
    });

    it(`${mode}: no spot has two buttons, and no button two spots`, () => {
      const all = buttonsFor(f, true);
      expect(new Set(all.map((b) => b.spot)).size).toBe(all.length);
      expect(new Set(all.map((b) => b.name)).size).toBe(all.length);
      // touchControls.css has nine places in the arc.
      for (const interact of [true, false]) expect(moreButtons({ ...f, interact }).length).toBeLessThanOrEqual(9);
    });
  }

  it('the Controls page names them as they are on the screen, and leaves out no weapon\'s own', () => {
    const words = TOUCH_HELP.flatMap(([, how]) => [...how.matchAll(/<([^>]+)>/g)].map((m) => m[1]));
    const labels = Object.values(BUTTONS).map((b) => b.label as string);
    for (const word of words) expect(labels, word).toContain(word);
    for (const name of ['light', 'heavy', 'block', 'fire', 'zoom', 'melee', 'reload', 'dodge', 'jump', 'lock', 'callMount', 'gallop', 'charge', 'more', 'menu'] as const) expect(words).toContain(BUTTONS[name].label);
  });

  it('every binding there is has a button in some mode, or a reason not to', () => {
    // The feedback window (N twice) and God Mode are not in these tables: both are the keyboard's only.
    const none = new Map<Action, string>([
      [KEYS.forward, 'the stick'], [KEYS.back, 'the stick'], [KEYS.left, 'the stick'], [KEYS.right, 'the stick'],
      [KEYS.inventory, "a shortcut to the menu's Gear tab: Menu, then a tap on it"],
      [GUN_KEYS.toggleView, 'nothing in the game reads it'],
    ]);
    // Sprint has the Gallop button; on foot it is the stick pushed past its rim. The weapon in hand's slot swaps.
    const have = new Set(Object.values(MODES).flatMap((f) => [...held(f, 'slot1'), ...held(f, 'slot2')]));
    for (const [table, keys] of [['KEYS', KEYS], ['GUN_KEYS', GUN_KEYS]] as const) {
      for (const [name, action] of Object.entries(keys)) expect(have.has(action), `${table}.${name}: ${none.get(action) ?? 'has no button'}`).toBe(!none.has(action));
    }
  });

  it("holds only the hand's own arrays: the gun's spells and trigger never reach the staff", () => {
    expect(heldBy('spell1', false)).toBe(KEYS.spell1);
    expect(heldBy('spell1', true)).toBe(GUN_KEYS.spell1);
    const staff = held(MODES.staff);
    for (const a of [GUN_KEYS.fire, GUN_KEYS.aim, GUN_KEYS.melee, GUN_KEYS.reload, GUN_KEYS.spell1]) expect(staff.some((h) => h === a)).toBe(false);
    const gun = held(MODES.gun);
    for (const a of [KEYS.light, KEYS.heavy, KEYS.block, KEYS.spell1]) expect(gun.some((h) => h === a)).toBe(false);
  });

  it('two guns: the big button fires both, and each has one of its own', () => {
    expect(heldBy('fireBoth', true)).toEqual([GUN_KEYS.fire, GUN_KEYS.aim]);
    // The same list each time: a held one that changed would let go (TouchSurface.refresh).
    expect(heldBy('fireBoth', true)).toBe(heldBy('fireBoth', true));
    expect(heldBy('fireLeft', true)).toBe(GUN_KEYS.fire);
    expect(heldBy('fireRight', true)).toBe(GUN_KEYS.aim);
  });

  it("the weapon in hand's own slot goes on to the next weapon", () => {
    expect(heldBy('slot2', true, 'slot2')).toBe(GUN_KEYS.swapWeapon);
    expect(heldBy('slot1', true, 'slot2')).toBe(GUN_KEYS.slot1);
    expect(heldBy('light', false, 'slot0')).toBe(KEYS.light);
  });

  it('what is of no use here has no button', () => {
    const yard = names({ ...foot, canRide: false, hasMenu: false, tech: undefined, totem: false, throws: false });
    for (const n of ['menu', 'potion', 'callMount', 'wheel', 'more', 'slide', 'dash', 'grapple'] as const) expect(yard).not.toContain(n);
    expect(yard).toEqual(expect.arrayContaining(['light', 'block', 'jump', 'pause', 'spell1']));
    const saddle = names(MODES['gun riding']);
    for (const n of ['zoom', 'slide', 'dash', 'grapple', 'callMount', 'dodge'] as const) expect(saddle).not.toContain(n);
    expect(buttonsFor({ ...foot, active: false }, true)).toEqual([]);
  });

  it('tech not learned yet has no button, and one rare button needs no More', () => {
    const fresh = { ...foot, tech: { slide: false, dash: false, grapple: false }, totem: false, throws: false };
    expect(moreButtons(fresh)).toEqual(['wheel']);
    expect(buttonsFor(fresh)).toContainEqual({ name: 'wheel', spot: 'top2' });
    expect(buttonsFor(fresh).some((b) => b.name === 'more')).toBe(false);
    const all = buttonsFor(foot);
    expect(all).toContainEqual({ name: 'more', spot: 'top2' });
    expect(all.some((b) => b.name === 'slide')).toBe(false);
  });

  it('with no spell attuned the wheel would shut at once, so it has no button', () => {
    expect(moreButtons({ ...foot, spells: false })).not.toContain('wheel');
    expect(moreButtons({ ...foot, spells: true })).toContain('wheel');
    expect(buttonsFor({ ...foot, tech: { slide: false, dash: false, grapple: false }, totem: false, throws: false, spells: false }).some((b) => b.spot === 'top2')).toBe(false);
  });

  it('a totem has a button only while nothing is in reach', () => {
    // Interact plants it. The other one tells this finger from one on the prompt.
    expect(heldBy('totem', false)).toEqual([KEYS.interact, TOUCH_KEYS.totem]);
    expect(heldBy('totem', true)).toBe(heldBy('totem', false));
    expect(moreButtons({ ...foot, interact: false })).toContain('totem');
    expect(moreButtons(foot)).not.toContain('totem');
  });

  it('throwing has its buttons where there is water, and not with a gun in each hand', () => {
    for (const [mode, f] of Object.entries(MODES)) {
      expect(moreButtons({ ...f, throws: false }), mode).not.toContain('throw');
      for (const t of ['throw', 'nextThrow'] as const) expect(moreButtons(f).includes(t), `${mode}: ${t}`).toBe(!f.dual);
    }
    expect(heldBy('throw', false)).toBe(KEYS.throw);
    expect(heldBy('nextThrow', true)).toBe(KEYS.nextThrow);
    // The thumb that holds it aims.
    expect(BUTTONS.throw.look).toBe(true);
  });

  it('the wheel leaves only its own button and the pause', () => {
    expect(buttonsFor(foot, true, true).map((b) => b.name)).toEqual(['wheel', 'pause']);
  });

  it("every button drawn has an icon and a short word, and the HUD's own parts have their own face", () => {
    for (const [name, b] of Object.entries(BUTTONS)) {
      if ('hud' in b) continue;
      expect(TOUCH_ICONS[name as ButtonName], name).toMatch(/^<svg/);
      expect(b.label.length, name).toBeLessThanOrEqual(7);
    }
  });

  it('the stick takes the left side only, under the vitals', () => {
    expect(inStickZone(120, 280, 844, 390)).toBe(true);
    expect(inStickZone(120, 60, 844, 390)).toBe(false);
    expect(inStickZone(500, 280, 844, 390)).toBe(false);
    expect(inStickZone(100, 700, 390, 844)).toBe(true);
    expect(inStickZone(100, 300, 390, 844)).toBe(false);
  });
});

describe('hints for a thumb', () => {
  const IDS: TipId[] = ['lockOn', 'unblockable', 'resisted', 'weak', 'noMana', 'blocked', 'parried', 'newSpell'];

  it('name the buttons as the screen does, and no key', () => {
    expect(tipText('lockOn', 'touch')).toContain(`Tap ${BUTTONS.lock.label}`);
    expect(tipText('unblockable', 'touch')).toContain(`Tap ${BUTTONS.dodge.label}`);
    expect(tipText('blocked', 'touch')).toContain(`Tap ${BUTTONS.block.label}`);
    expect(tipText('blocked', 'touch')).toContain(`Tap ${BUTTONS.heavy.label}`);
    expect(tipText('parried', 'touch')).toContain(`tap ${BUTTONS.heavy.label}`);
    expect(tipText('newSpell', 'touch')).toContain(BUTTONS.light.label);
    expect(tipText('newSpell', 'touch', 'xbox', true)).toContain(BUTTONS.fire.label);
    expect(tipText('noMana', 'touch', 'xbox', true)).toContain(BUTTONS.melee.label);
    for (const gun of [false, true]) for (const id of IDS) expect(tipText(id, 'touch', 'xbox', gun)).not.toMatch(/\bPress\b|RMB|LMB|Digit|Key[A-Z]|—/);
  });

  it('what names no button reads the same on every device', () => {
    for (const id of ['resisted', 'weak'] as const) expect(tipText(id, 'touch')).toBe(tipText(id, 'kbm'));
    expect(tipText('noMana', 'touch')).toBe(tipText('noMana', 'kbm'));
  });
});
