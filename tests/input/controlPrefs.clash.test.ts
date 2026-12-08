import { afterEach, describe, expect, it } from 'vitest';
import { GUN_KEYS, GUN_PAD, PAD } from '../../src/input/bindings';
import { CommandBuilder } from '../../src/input/CommandBuilder';
import {
  BINDABLE_PAD, GUN_KEY_ACTIONS, GUN_PAD_ACTIONS, KEY_ACTIONS, KEY_SLOTS, PAD_ACTIONS,
  applyControlPrefs, bindGunKey, bindGunPad, bindKey, bindPad, bindingClash, defaultControlPrefs, loadControlPrefs, sanitizeControlPrefs, saveControlPrefs,
  type ControlPrefs,
} from '../../src/input/controlPrefs';
import type { Input } from '../../src/input/Input';
import { BTN } from '../../src/sim/commands';

/**
 * One key or pad button, one action (QA OW-008): whatever the player rebinds, a single press never
 * sends two actions, with a staff or a gun in hand, with or without the spell modifier held. The
 * check drives the real CommandBuilder, so it holds whatever the builder reads in each layout.
 */

/** With a staff in hand the builder also sends these, but the sim does nothing with them there. */
const STAFF_NO_OPS = BTN.reload | BTN.toggleView;

function fakeInput() {
  const down = new Set<string>();
  const pressed = new Set<string>();
  const padDown = new Set<string>();
  const padPressed = new Set<string>();
  const pad = {
    move: { x: 0, y: 0 },
    look: { x: 0, y: 0 },
    isDown: (bs: readonly string[]) => bs.some((b) => padDown.has(b)),
    wasPressed: (bs: readonly string[]) => bs.some((b) => padPressed.has(b)),
    update: () => {},
  };
  const input = {
    pad,
    isDown: (c: readonly string[]) => c.some((k) => down.has(k)),
    wasPressed: (c: readonly string[]) => c.some((k) => pressed.has(k)),
  } as unknown as Input;
  return { input, down, pressed, padDown, padPressed };
}

const bitNames = (bits: number) => Object.entries(BTN).filter(([, v]) => bits & v).map(([k]) => k);

/** Every press under `p` that sends more than one action: a description of each. */
function doubles(p: ControlPrefs): string[] {
  applyControlPrefs(p);
  const out: string[] = [];
  const codes = new Set<string>([
    ...Object.values(p.keys).flat(), ...Object.values(p.gunKeys).flat(), ...GUN_KEYS.toggleView,
  ].filter(Boolean));
  for (const gun of [false, true]) {
    const layout = gun ? 'gun' : 'staff';
    const ignore = gun ? 0 : STAFF_NO_OPS;
    for (const c of codes) {
      const f = fakeInput();
      const b = new CommandBuilder(f.input);
      b.gunLayout = gun;
      f.down.add(c);
      f.pressed.add(c);
      b.frame();
      const cmd = b.take(0);
      const bits = cmd.pressed & ~ignore;
      const n = bitNames(bits).length + (cmd.weaponSlot !== undefined ? 1 : 0);
      if (n > 1) out.push(`${layout}: ${c} sends ${bitNames(bits).join(' + ')}${cmd.weaponSlot !== undefined ? ` + slot ${cmd.weaponSlot + 1}` : ''}`);
    }
    const modifier = gun ? GUN_PAD.spellModifier : PAD.spellModifier;
    for (const held of [false, true]) {
      for (const c of BINDABLE_PAD) {
        if (held && modifier.includes(c)) continue;
        const f = fakeInput();
        const b = new CommandBuilder(f.input);
        b.gunLayout = gun;
        if (held) modifier.forEach((m) => f.padDown.add(m));
        f.padDown.add(c);
        f.padPressed.add(c);
        b.frame();
        const bits = b.take(0).pressed & ~ignore;
        if (bitNames(bits).length > 1) out.push(`${layout}${held ? ' + modifier' : ''}: ${c} sends ${bitNames(bits).join(' + ')}`);
      }
    }
  }
  return out;
}

function memoryStorage() {
  const store = new Map<string, string>();
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
}

describe('one input, one action (OW-008)', () => {
  afterEach(() => applyControlPrefs(defaultControlPrefs()));

  it('the shipped layout sends one action per press', () => {
    expect(doubles(defaultControlPrefs())).toEqual([]);
    expect(bindingClash(defaultControlPrefs())).toBeNull();
  });

  it('refuses the rebinds QA found doing two things at once', () => {
    const d = defaultControlPrefs;
    const cases: [string, { ok: boolean; reason?: string }][] = [
      ['staff Block -> G (Grapple)', bindKey(d(), 'block', 0, 'KeyG')],
      ['gun Dash -> Q (Block)', bindGunKey(d(), 'dash', 0, 'KeyQ')],
      ['gun Slide -> right mouse (Heavy attack)', bindGunKey(d(), 'slide', 0, 'Mouse2')],
      ['staff Light -> the Slide key', bindKey(d(), 'light', 1, d().gunKeys.slide[0])],
      ['pad gun Next weapon -> RB (Light attack)', bindGunPad(d(), 'swapWeapon', 'rb')],
      ['pad staff Lock on -> Y (Spell 2 under the modifier)', bindPad(d(), 'lock', 'y')],
      ['pad staff Light -> X (Spell 1 under the modifier)', bindPad(d(), 'light', 'x')],
    ];
    for (const [what, r] of cases) {
      expect(r.ok, what).toBe(false);
      expect(r.reason, what).toMatch(/would be both .+ and .+ with a (staff|gun) in hand/);
    }
  });

  it('still allows what never collides: a staff-only key under a gun-only action', () => {
    // Heavy attack's right mouse is the gun's zoom: the two layouts never read them together.
    expect(bindGunKey(defaultControlPrefs(), 'melee', 0, 'Mouse2').ok).toBe(true);
    expect(bindKey(defaultControlPrefs(), 'block', 1, 'KeyR').ok).toBe(true);
    expect(bindPad(defaultControlPrefs(), 'jump', 'y').ok).toBe(true);
  });

  it('no single rebind from the shipped layout can make a press send two actions', () => {
    const d = defaultControlPrefs();
    const keyCodes = [...new Set([...Object.values(d.keys).flat(), ...Object.values(d.gunKeys).flat(), 'KeyB', 'KeyK', 'Digit5', 'ControlLeft', 'AltLeft'].filter(Boolean))];
    const accepted: [string, ControlPrefs][] = [];
    for (const code of keyCodes) {
      for (let slot = 0; slot < KEY_SLOTS; slot++) {
        for (const a of KEY_ACTIONS) {
          const r = bindKey(d, a, slot, code);
          if (r.ok) accepted.push([`key ${a}[${slot}] = ${code}`, r.prefs]);
        }
        for (const a of GUN_KEY_ACTIONS) {
          const r = bindGunKey(d, a, slot, code);
          if (r.ok) accepted.push([`gun key ${a}[${slot}] = ${code}`, r.prefs]);
        }
      }
    }
    for (const b of BINDABLE_PAD) {
      for (const a of PAD_ACTIONS) {
        const r = bindPad(d, a, b);
        if (r.ok) accepted.push([`pad ${a} = ${b}`, r.prefs]);
      }
      for (const a of GUN_PAD_ACTIONS) {
        const r = bindGunPad(d, a, b);
        if (r.ok) accepted.push([`gun pad ${a} = ${b}`, r.prefs]);
      }
    }
    expect(accepted.length).toBeGreaterThan(300);
    const bad: string[] = [];
    for (const [what, p] of accepted) {
      const two = doubles(p);
      if (two.length) bad.push(`${what}: ${two[0]}`);
      // An accepted layout survives a save and a reload unchanged.
      const storage = memoryStorage();
      saveControlPrefs(p, storage);
      if (JSON.stringify(loadControlPrefs(storage)) !== JSON.stringify(p)) bad.push(`${what}: changed by a reload`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('repairs a clash saved by an older build: the staff layout keeps its key', () => {
    const d = defaultControlPrefs();
    const saved = { v: 1, ...d, keys: { ...d.keys, block: ['KeyG', ''] } };
    const p = sanitizeControlPrefs(JSON.parse(JSON.stringify(saved)));
    expect(p.keys.block[0]).toBe('KeyG');
    expect(p.gunKeys.grapple).not.toContain('KeyG');
    expect(bindingClash(p)).toBeNull();
    expect(doubles(p)).toEqual([]);
  });

  it('repairs a pad clash saved by an older build: the face buttons stay spells', () => {
    const d = defaultControlPrefs();
    const saved = { v: 1, ...d, pad: { ...d.pad, lock: ['y'], interact: ['r3'] }, gunPad: { ...d.gunPad, swapWeapon: ['rb'], melee: ['right'] } };
    const p = sanitizeControlPrefs(JSON.parse(JSON.stringify(saved)));
    expect(p.pad.lock).not.toContain('y');
    expect(p.pad.interact).toEqual(['r3']);
    expect(p.gunPad.melee).toEqual(['right']);
    expect(p.gunPad.swapWeapon).not.toContain('rb');
    expect(bindingClash(p)).toBeNull();
    expect(doubles(p)).toEqual([]);
  });
});
